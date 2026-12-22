(() => {
  // Pure deterministic BigData calculation engines & Architecture Decision Matrix data (zero DOM coupling)

  function createDefaultState() {
    return {
      tool: "spark",
      spark: {
        nodes: 16,
        coresPerNode: 32,
        ramPerNodeGB: 128,
        shuffleDataGB: 240,
        skewPct: 18,
        rssEnabled: "celeborn",
      },
      flink: {
        peakQpsK: 150,
        parallelism: 64,
        eventBytes: 320,
        uniqueKeysM: 35,
        cpIntervalSec: 60,
        diskTier: "nvme",
        lookupMode: "async_lru",
      },
      lakehouse: {
        dailyRowsM: 120,
        rowWidthB: 480,
        retainDays: 180,
        codec: "zstd",
        cdcQpsK: 25,
        targetEngine: "doris",
      },
      matrix: {
        category: "olap",
        constraints: ["cdc_upsert", "multi_join", "high_qps"],
      },
    };
  }

  function computeSpark(s) {
    const usableCoresPerNode = Math.max(2, s.coresPerNode - 2);
    const usableRamPerNode = Math.max(8, Math.floor(s.ramPerNodeGB * 0.88));
    const execCores = usableCoresPerNode >= 15 ? 5 : usableCoresPerNode >= 8 ? 4 : 2;
    const execPerNode = Math.max(1, Math.floor(usableCoresPerNode / execCores));
    const totalExec = Math.max(1, execPerNode * s.nodes - 1);
    const containerRamGB = Math.max(4, Math.floor(usableRamPerNode / execPerNode));
    const overheadGB = Math.max(1, Math.round(containerRamGB * 0.14));
    const heapGB = Math.max(2, containerRamGB - overheadGB);
    const execStorageGB = +(heapGB * 0.54).toFixed(1);
    const userMemGB = +(heapGB * 0.36).toFixed(1);

    const targetPartMB = 160;
    const rawParts = Math.ceil((s.shuffleDataGB * 1024) / targetPartMB);
    const minPar = totalExec * execCores * 2;
    const recPartitions = Math.max(200, Math.ceil(Math.max(rawParts, minPar) / 50) * 50);
    const maxSkewPartGB = +(s.shuffleDataGB * (s.skewPct / 100)).toFixed(1);
    const avgPartMB = Math.round((s.shuffleDataGB * 1024) / recPartitions);

    const diags = [];
    if (heapGB > 48) {
      diags.push({ level: "warn", text: `单 Executor 堆内存 ${heapGB}GB 偏大，Full GC 停顿风险较高，建议拆小单容器核数将堆内存控制在 16~36GB。` });
    } else {
      diags.push({ level: "ok", text: `单 Executor 配置 ${execCores} Cores / ${heapGB}GB Heap + ${overheadGB}GB Overhead，处于 HDFS 吞吐与 G1GC 黄金区间。` });
    }
    if (maxSkewPartGB >= heapGB * 0.55) {
      diags.push({ level: "danger", text: `热点 Key 单分区预计高达 ${maxSkewPartGB}GB（超过单 Executor 堆内存 55%），极易触发磁盘 Spill 与 OOM！务必开启 AQE skewJoin 并对空值/大商户做热点拆分或两阶段加盐。` });
    } else if (s.skewPct >= 10) {
      diags.push({ level: "warn", text: `存在中度倾斜（热点单分区 ~${maxSkewPartGB}GB），建议保持 AQE skewJoin 开启并设 skewedPartitionFactor=5。` });
    } else {
      diags.push({ level: "ok", text: `数据分布较均匀（热点分区 ~${maxSkewPartGB}GB），常规 AQE 自动分区合并即可稳定产出。` });
    }
    if (s.rssEnabled === "ess" && s.shuffleDataGB >= 500) {
      diags.push({ level: "warn", text: `Shuffle 总量达 ${s.shuffleDataGB}GB，传统本地 ESS 易触发随机小读 IO 打满与 FetchFailed，强烈建议切换 Apache Celeborn RSS。` });
    } else if (s.rssEnabled === "celeborn") {
      diags.push({ level: "ok", text: `已启用 Apache Celeborn Push-Based RSS，计算节点无状态可放心使用 K8s Spot 弹性伸缩。` });
    }

    const rssSnippet =
      s.rssEnabled === "celeborn"
        ? `  --conf spark.shuffle.manager=org.apache.spark.shuffle.celeborn.SparkShuffleManager \\\n  --conf spark.celeborn.client.push.replicate.enabled=true \\\n  --conf spark.dynamicAllocation.shuffleTracking.enabled=false \\`
        : `  --conf spark.shuffle.service.enabled=true \\`;

    const configText = `# 自动生成的 Spark 3.x 生产提交参数（总槽位 ${totalExec * execCores} vCore）
spark-submit \\
  --num-executors ${totalExec} \\
  --executor-cores ${execCores} \\
  --executor-memory ${heapGB}g \\
  --conf spark.executor.memoryOverhead=${overheadGB}g \\
  --conf spark.sql.adaptive.enabled=true \\
  --conf spark.sql.adaptive.coalescePartitions.enabled=true \\
  --conf spark.sql.adaptive.advisoryPartitionSizeInBytes=${targetPartMB}m \\
  --conf spark.sql.adaptive.skewJoin.enabled=true \\
  --conf spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes=256m \\
  --conf spark.sql.shuffle.partitions=${recPartitions} \\
  --conf spark.sql.parquet.compression.codec=zstd \\
${rssSnippet}
  --class com.company.dw.OrderDailyJob app.jar`;

    return {
      totalExec,
      execCores,
      heapGB,
      overheadGB,
      containerRamGB,
      execStorageGB,
      userMemGB,
      recPartitions,
      avgPartMB,
      maxSkewPartGB,
      diags,
      configText,
    };
  }

  function computeFlink(f) {
    const totalStateGB = +((f.uniqueKeysM * 1e6 * (f.eventBytes + 56) * 1.35) / (1024 ** 3)).toFixed(1);
    const statePerSlotGB = +(totalStateGB / Math.max(1, f.parallelism)).toFixed(2);
    const throughputMBs = +((f.peakQpsK * 1000 * f.eventBytes) / (1024 ** 2)).toFixed(1);
    const diskSpeedMBs = f.diskTier === "nvme" ? 1800 : f.diskTier === "ssd" ? 450 : 95;
    const incCpMB = Math.round(throughputMBs * f.cpIntervalSec * 0.32 + totalStateGB * 12);
    const cpEstSec = +(incCpMB / Math.min(diskSpeedMBs, 600) + (f.lookupMode === "sync_db" ? 28 : 2.5)).toFixed(1);
    const cpRatio = cpEstSec / f.cpIntervalSec;

    const lookupBusy =
      f.lookupMode === "sync_db"
        ? Math.min(99, Math.round(68 + f.peakQpsK * 0.22))
        : f.lookupMode === "async_lru"
          ? Math.min(85, Math.round(24 + f.peakQpsK * 0.14))
          : Math.min(48, Math.round(12 + f.peakQpsK * 0.08));
    const aggBusy = Math.min(
      98,
      Math.round(20 + statePerSlotGB * 14 + (f.diskTier === "hdd" ? 38 : f.diskTier === "ssd" ? 12 : 4))
    );
    const sinkBusy = Math.min(92, Math.round(18 + throughputMBs * 0.45));
    const srcBusy = Math.min(75, Math.round(14 + f.peakQpsK * 0.12));

    const ops = [
      { name: "1. Kafka Source", busy: srcBusy, bp: Math.max(0, Math.min(98, Math.max(aggBusy, lookupBusy) - 22)) },
      { name: "2. KeyBy / RocksDB", busy: aggBusy, bp: Math.max(0, Math.min(98, lookupBusy - 25)) },
      { name: "3. Lookup 维表关联", busy: lookupBusy, bp: Math.max(0, Math.min(90, sinkBusy - 35)) },
      { name: "4. 幂等 / 2PC Sink", busy: sinkBusy, bp: 0 },
    ];

    const bottleneck = ops.reduce((best, cur) => (cur.busy > best.busy ? cur : best), ops[0]);
    const enableUnaligned = cpRatio >= 0.45 || bottleneck.busy >= 85;

    const diags = [];
    if (f.lookupMode === "sync_db") {
      diags.push({ level: "danger", text: `同步直查外部维表导致「Lookup 算子」Busy 高达 ${lookupBusy}% 并向上游传导全链路反压！请立即改用 Async I/O + Partial LRU 本地缓存。` });
    } else {
      diags.push({ level: "ok", text: `维表关联采用 ${f.lookupMode === "async_lru" ? "Async + LRU 缓存" : "广播流全量内存"}，有效消除同步 RPC 阻塞。` });
    }
    if (f.diskTier === "hdd" && totalStateGB >= 30) {
      diags.push({ level: "danger", text: `RocksDB 总状态 ${totalStateGB}GB 运行在机械 HDD 上，随机读写放大与 Compaction 会迅速拖垮吞吐，请升级本地 NVMe SSD。` });
    }
    if (cpRatio >= 0.65) {
      diags.push({ level: "danger", text: `预估单次增量 Checkpoint 耗时 ${cpEstSec}s 已逼近周期 ${f.cpIntervalSec}s（占比 ${Math.round(cpRatio * 100)}%），建议拉大周期至 ${Math.max(120, Math.ceil(cpEstSec * 2.5))}s 并开启 aligned-checkpoint-timeout 自动降级 Unaligned。` });
    } else if (cpRatio >= 0.35) {
      diags.push({ level: "warn", text: `Checkpoint 耗时 ${cpEstSec}s 处于警戒区，建议配置 min-pause >= 30s 防止大促流量抖动叠加。` });
    } else {
      diags.push({ level: "ok", text: `Checkpoint 健康安全（预估 ${cpEstSec}s / 周期 ${f.cpIntervalSec}s），单 Slot RocksDB 占用约 ${statePerSlotGB}GB。` });
    }

    const configText = `# Flink 生产级状态与反压调优配置（峰值 ${f.peakQpsK}k QPS · 并发 ${f.parallelism}）
state.backend.type: rocksdb
state.backend.incremental: true
state.backend.rocksdb.memory.managed: true
execution.checkpointing.interval: ${Math.max(f.cpIntervalSec, Math.ceil(cpEstSec * 2.2))}s
execution.checkpointing.timeout: ${Math.max(300, Math.ceil(cpEstSec * 5))}s
execution.checkpointing.min-pause: ${Math.max(30, Math.round(f.cpIntervalSec * 0.4))}s
execution.checkpointing.unaligned.enabled: ${enableUnaligned}
execution.checkpointing.aligned-checkpoint-timeout: 30s
# Flink SQL 防状态爆炸与防空闲分区停滞
SET 'table.exec.source.idle-timeout' = '30 s';
SET 'table.exec.state.ttl' = '24 h';
SET 'table.exec.mini-batch.enabled' = 'true';
SET 'table.exec.mini-batch.allow-latency' = '5 s';
SET 'table.optimizer.agg-phase-strategy' = 'TWO_PHASE';`;

    return { totalStateGB, statePerSlotGB, throughputMBs, cpEstSec, cpRatio, ops, bottleneck, diags, configText };
  }

  function computeLakehouse(l) {
    const rawDailyGB = +((l.dailyRowsM * 1e6 * l.rowWidthB) / (1024 ** 3)).toFixed(1);
    const ratio = l.codec === "zstd" ? 0.21 : 0.32;
    const compDailyGB = +(rawDailyGB * ratio).toFixed(1);
    const totalCompTB = +((compDailyGB * l.retainDays) / 1024).toFixed(2);

    const rawBuckets = Math.max(4, Math.ceil(compDailyGB / 2.5));
    const recBuckets = rawBuckets <= 16 ? Math.ceil(rawBuckets / 2) * 2 : Math.ceil(rawBuckets / 8) * 8;
    const tabletSizeGB = +(compDailyGB / recBuckets).toFixed(2);

    const hdfs3xTB = +((rawDailyGB * 0.32 * 3 * l.retainDays) / 1024).toFixed(2);
    const hdfsEcTB = +((rawDailyGB * 0.21 * 1.5 * l.retainDays) / 1024).toFixed(2);
    const ossLakeTB = +((rawDailyGB * 0.21 * 1.0 * l.retainDays) / 1024).toFixed(2);
    const costHdfs3x = 100;
    const costHdfsEc = Math.round((hdfsEcTB / Math.max(0.01, hdfs3xTB)) * 100);
    const costOssLake = Math.max(14, Math.round((ossLakeTB / Math.max(0.01, hdfs3xTB)) * 48));
    const savePct = 100 - costOssLake;

    const needDedicatedCompact = l.cdcQpsK >= 10;
    const diags = [];
    if (tabletSizeGB >= 1 && tabletSizeGB <= 10) {
      diags.push({ level: "ok", text: `推荐日分区设为 ${recBuckets} 分桶，单 Tablet 压缩体积 ${tabletSizeGB}GB，精准落入 Doris/StarRocks 1~10GB 黄金区间。` });
    } else if (tabletSizeGB < 1) {
      diags.push({ level: "warn", text: `单日数据量偏小（单桶 ${tabletSizeGB}GB），可改为按月分区或将分桶数缩减至 4~8 避免小 Tablet 元数据开销。` });
    } else {
      diags.push({ level: "warn", text: `单桶体积偏大（${tabletSizeGB}GB），建议增加分桶数以提升扫描并发。` });
    }
    if (needDedicatedCompact) {
      diags.push({ level: "warn", text: `实时 CDC 写入峰值达 ${l.cdcQpsK}k QPS，Paimon 必须开启 write-only=true 独立异步 Compaction + Deletion Vector 避免拖垮写入 Checkpoint。` });
    } else {
      diags.push({ level: "ok", text: `当前写入 QPS (${l.cdcQpsK}k) 适中，Paimon 可先开启 deletion-vectors.enabled=true 并监控 level0FileCount。` });
    }

    const ddlText =
      l.targetEngine === "doris"
        ? `-- Apache Doris / StarRocks 生产建表 DDL（单日压缩 ~${compDailyGB}GB · 保留 ${l.retainDays} 天）
CREATE TABLE dwd_trade.dwd_order_detail_d (
    dt DATE NOT NULL,
    city_id INT NOT NULL,
    order_id BIGINT NOT NULL,
    pay_amount DECIMAL(18, 2),
    update_time DATETIME
)
UNIQUE KEY(dt, city_id, order_id)
PARTITION BY RANGE(dt) ()
DISTRIBUTED BY HASH(order_id) BUCKETS ${recBuckets}
PROPERTIES (
    "enable_unique_key_merge_on_write" = "true",
    "compression" = "${l.codec.toUpperCase()}",
    "dynamic_partition.enable" = "true",
    "dynamic_partition.time_unit" = "DAY",
    "dynamic_partition.start" = "-${l.retainDays}",
    "dynamic_partition.end" = "3",
    "dynamic_partition.buckets" = "${recBuckets}"
);`
        : `-- Apache Paimon 流批一体主键表 DDL（推荐 ${recBuckets} Bucket · ${l.codec.toUpperCase()}）
CREATE TABLE paimon_dwd.dwd_order_detail_d (
    order_id BIGINT,
    city_id INT,
    pay_amount DECIMAL(18, 2),
    dt STRING,
    PRIMARY KEY (dt, order_id) NOT ENFORCED
) PARTITIONED BY (dt)
WITH (
    'bucket' = '${recBuckets}',
    'bucket-key' = 'order_id',
    'deletion-vectors.enabled' = 'true',
    'changelog-producer' = 'lookup',
    'file.format' = 'parquet',
    'file.compression' = '${l.codec}',
    'write-only' = '${needDedicatedCompact ? "true" : "false"}',
    'snapshot.time-retained' = '24 h'
);`;

    return {
      rawDailyGB,
      compDailyGB,
      totalCompTB,
      recBuckets,
      tabletSizeGB,
      hdfs3xTB,
      hdfsEcTB,
      ossLakeTB,
      costHdfs3x,
      costHdfsEc,
      costOssLake,
      savePct,
      diags,
      ddlText,
    };
  }

  const MATRIX_DATA = {
    olap: {
      label: "OLAP 实时分析引擎选型",
      constraints: [
        { id: "cdc_upsert", label: "高频 CDC 实时 Upsert" },
        { id: "multi_join", label: "多表复杂星型/雪花 Join" },
        { id: "high_qps", label: "千级 QPS 高并发点查" },
        { id: "lake_fed", label: "湖仓联邦直查 Paimon/Iceberg" },
        { id: "log_append", label: "超大单表纯追加日志/极致存储比" },
        { id: "easy_ops", label: "中小团队极简运维弹性扩缩" },
      ],
      candidates: [
        {
          name: "Apache Doris",
          tag: "国内全能实时数仓首选",
          scores: { cdc_upsert: 95, multi_join: 92, high_qps: 94, lake_fed: 95, log_append: 84, easy_ops: 95 },
          summary: "Unique MoW 主键实时更新、倒排索引、湖仓联邦 Multi-Catalog 与极简 FE/BE 架构高度均衡，国内社区活跃度最高。",
          relatedKind: "questions",
          relatedId: "q-bd-olap-doris-basics-l1",
        },
        {
          name: "StarRocks",
          tag: "极致多表 Join 与存算分离",
          scores: { cdc_upsert: 93, multi_join: 96, high_qps: 90, lake_fed: 95, log_append: 78, easy_ops: 90 },
          summary: "全链路 CBO 与多表 Join 性能极强，存算分离共享数据架构与异步物化视图改写成熟，适合大中厂复杂 BI 与联邦分析。",
          relatedKind: "questions",
          relatedId: "q-bd-olap-bucket-mv-l2",
        },
        {
          name: "ClickHouse / ByteHouse",
          tag: "超大单表日志扫描王者",
          scores: { cdc_upsert: 62, multi_join: 60, high_qps: 76, lake_fed: 72, log_append: 98, easy_ops: 70 },
          summary: "单表大宽表极限压缩与吞吐无敌，适合监控日志、埋点宽表与纯追加高吞吐写入；弱项在于分布式多表 Join 与高频实时更新。",
          relatedKind: "pitfalls",
          relatedId: "pit-bd-doris-too-many-versions-l2",
        },
        {
          name: "阿里云 Hologres",
          tag: "云原生 HSAP 实时服务一体",
          scores: { cdc_upsert: 94, multi_join: 88, high_qps: 96, lake_fed: 88, log_append: 76, easy_ops: 94 },
          summary: "兼容 PostgreSQL 生态，与 Flink / MaxCompute 深度原生打通，超高并发 KV 点查 + 实时分析一体，适合阿里云重度用户。",
          relatedKind: "questions",
          relatedId: "q-bd-olap-bitmap-uv-l3",
        },
      ],
    },
    lakehouse: {
      label: "湖仓一体表格式选型",
      constraints: [
        { id: "flink_stream", label: "Flink 核心实时流批一体" },
        { id: "cdc_upsert", label: "高频主键 Upsert / 部分列更新" },
        { id: "multi_engine", label: "Spark / Trino / Doris 多引擎开放共享" },
        { id: "schema_part", label: "隐藏分区与无痛分区/Schema 演进" },
        { id: "changelog_sub", label: "替代中间层 Kafka 流式消费 Changelog" },
        { id: "spark_legacy", label: "存量重 Spark 增量入湖改造" },
      ],
      candidates: [
        {
          name: "Apache Paimon",
          tag: "国内 Flink 流批一体绝对主力",
          scores: { flink_stream: 98, cdc_upsert: 97, multi_engine: 85, schema_part: 86, changelog_sub: 98, spark_legacy: 78 },
          summary: "LSM-Tree + Deletion Vector + Lookup Changelog 深度契合国内 Flink 实时数仓生态，支持部分列更新与读写分离独立 Compaction。",
          relatedKind: "questions",
          relatedId: "q-bd-lakehouse-compaction-l3",
        },
        {
          name: "Apache Iceberg",
          tag: "开放多引擎数据湖事实标准",
          scores: { flink_stream: 82, cdc_upsert: 82, multi_engine: 98, schema_part: 98, changelog_sub: 78, spark_legacy: 90 },
          summary: "三层快照元数据树极其优雅，支持 Hidden Partitioning、Partition Evolution 与 WAP 分支发布，国际化与多引擎分析兼容最佳。",
          relatedKind: "questions",
          relatedId: "q-bd-iceberg-schema-timetravel-l2",
        },
        {
          name: "Apache Hudi",
          tag: "Spark 增量记录级更新先驱",
          scores: { flink_stream: 84, cdc_upsert: 90, multi_engine: 82, schema_part: 80, changelog_sub: 82, spark_legacy: 95 },
          summary: "CoW/MoR 双模型与丰富记录索引（Bloom/Bucket）成熟，适合存量深度依赖 Spark + EMR 增量同步与更新的企业架构。",
          relatedKind: "questions",
          relatedId: "q-bd-lakehouse-formats-l0",
        },
      ],
    },
  };

  window.ForgeLabModels = {
    createDefaultState,
    computeSpark,
    computeFlink,
    computeLakehouse,
    MATRIX_DATA,
  };
})();
