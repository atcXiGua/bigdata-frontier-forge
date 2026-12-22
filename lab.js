(() => {
  // Interactive BigData Engineering Lab UI Controller (delegates math & matrix data to ForgeLabModels)
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");
  const esc = (s) => (window.ForgeCore ? window.ForgeCore.escapeHtml(s) : String(s ?? ""));
  const hl = (code, lang) => (window.ForgeCore ? window.ForgeCore.highlightCode(code, lang) : esc(code));
  const M = () => window.ForgeLabModels;

  let labState = null;
  let activePresetBanner = "";
  let deps = { onOpenAsset: null, onCopy: null };

  const BUILTIN_PRESETS = [
    {
      id: "preset-spark-promo",
      label: "电商 12 亿行大促倾斜 (Spark)",
      tool: "spark",
      params: { nodes: 32, coresPerNode: 32, ramPerNodeGB: 128, shuffleDataGB: 640, skewPct: 24, rssEnabled: "celeborn" },
    },
    {
      id: "preset-flink-promo",
      label: "本地生活 25 万 QPS 实时湖仓 (Flink)",
      tool: "flink",
      params: { peakQpsK: 250, parallelism: 128, eventBytes: 360, uniqueKeysM: 60, cpIntervalSec: 60, diskTier: "nvme", lookupMode: "async_lru" },
    },
    {
      id: "preset-doris-growth",
      label: "千万 DAU 增长分析分桶 (Doris)",
      tool: "lakehouse",
      params: { dailyRowsM: 260, rowWidthB: 440, retainDays: 730, codec: "zstd", cdcQpsK: 35, targetEngine: "doris" },
    },
    {
      id: "preset-finops-pb",
      label: "千节点 PB 级湖仓降本 (Paimon)",
      tool: "lakehouse",
      params: { dailyRowsM: 600, rowWidthB: 640, retainDays: 365, codec: "zstd", cdcQpsK: 20, targetEngine: "paimon" },
    },
  ];

  function ensureState() {
    if (!labState) labState = M().createDefaultState();
    return labState;
  }

  function init(options = {}) {
    deps = { ...deps, ...options };
    ensureState();
  }

  function setTool(toolKey) {
    if (["spark", "flink", "lakehouse", "matrix"].includes(toolKey)) {
      ensureState().tool = toolKey;
    }
  }

  function applyPreset(preset, bannerTitle = "") {
    if (!preset || !preset.tool) return;
    const st = ensureState();
    setTool(preset.tool);
    if (preset.params && st[preset.tool]) {
      Object.assign(st[preset.tool], preset.params);
    }
    activePresetBanner = bannerTitle || preset.label || "";
  }

  function renderSparkTool() {
    const s = ensureState().spark;
    const r = M().computeSpark(s);
    const pExec = Math.round((r.execStorageGB / r.containerRamGB) * 100);
    const pUser = Math.round((r.userMemGB / r.containerRamGB) * 100);
    const pOver = Math.max(8, 100 - pExec - pUser);

    return `
      <div class="lab-workspace">
        <section class="lab-card">
          <h3 class="lab-card-title"><span>${fi("sliders")} 集群与作业负载参数</span><span class="badge">Spark 3.x</span></h3>
          <div class="lab-field-grid">
            <div class="lab-field">
              <label>节点数量 (Nodes) <span class="lab-field-val">${s.nodes} 台</span></label>
              <input type="range" min="4" max="128" step="2" value="${s.nodes}" data-lab-bind="spark.nodes" />
            </div>
            <div class="lab-field">
              <label>单机核数 (Cores) <span class="lab-field-val">${s.coresPerNode} C</span></label>
              <input type="range" min="8" max="96" step="4" value="${s.coresPerNode}" data-lab-bind="spark.coresPerNode" />
            </div>
            <div class="lab-field">
              <label>单机内存 (RAM) <span class="lab-field-val">${s.ramPerNodeGB} GB</span></label>
              <input type="range" min="32" max="512" step="16" value="${s.ramPerNodeGB}" data-lab-bind="spark.ramPerNodeGB" />
            </div>
            <div class="lab-field">
              <label>Shuffle 数据量 <span class="lab-field-val">${s.shuffleDataGB} GB</span></label>
              <input type="range" min="20" max="2000" step="20" value="${s.shuffleDataGB}" data-lab-bind="spark.shuffleDataGB" />
            </div>
            <div class="lab-field">
              <label>最大热点倾斜占比 <span class="lab-field-val">${s.skewPct}%</span></label>
              <input type="range" min="1" max="45" step="1" value="${s.skewPct}" data-lab-bind="spark.skewPct" />
            </div>
            <div class="lab-field">
              <label>Shuffle 引擎架构</label>
              <select data-lab-bind="spark.rssEnabled">
                <option value="celeborn" ${s.rssEnabled === "celeborn" ? "selected" : ""}>Apache Celeborn (RSS 推荐)</option>
                <option value="ess" ${s.rssEnabled === "ess" ? "selected" : ""}>传统本地盘 ESS</option>
              </select>
            </div>
          </div>
          <div class="lab-diag-list" id="labDiagList">
            ${r.diags.map((d) => `<div class="lab-diag ${d.level}">${esc(d.text)}</div>`).join("")}
          </div>
        </section>

        <section class="lab-card" id="labResultPane">
          <h3 class="lab-card-title"><span>${fi("cpu")} 实时推荐配置与内存剖析</span><button type="button" class="btn btn-primary btn-xs" data-lab-copy="spark">${fi("copy")} 复制提交命令</button></h3>
          <div class="lab-kpi-grid">
            <div class="lab-kpi ok"><div class="lab-kpi-label">推荐 Executor 数</div><div class="lab-kpi-val">${r.totalExec} × ${r.execCores}C</div></div>
            <div class="lab-kpi ${r.heapGB > 48 ? "warn" : "ok"}"><div class="lab-kpi-label">单容器内存配比</div><div class="lab-kpi-val">${r.heapGB}G + ${r.overheadGB}G</div></div>
            <div class="lab-kpi ${r.maxSkewPartGB >= r.heapGB * 0.55 ? "danger" : "ok"}"><div class="lab-kpi-label">Shuffle 分区 / 热点</div><div class="lab-kpi-val">${r.recPartitions} / ${r.maxSkewPartGB}G</div></div>
          </div>
          <div>
            <div class="lab-kpi-label" style="margin-bottom:6px;">单 Executor 容器内存结构（总计 ${r.containerRamGB} GB）</div>
            <div class="lab-bar-stack">
              <div class="lab-bar-seg" style="width:${pExec}%;background:var(--accent);" title="Execution & Storage"></div>
              <div class="lab-bar-seg" style="width:${pUser}%;background:var(--green);" title="User Memory"></div>
              <div class="lab-bar-seg" style="width:${pOver}%;background:var(--amber);" title="Off-Heap Overhead"></div>
            </div>
            <div class="lab-bar-legend" style="margin-top:7px;">
              <span><i class="lab-dot" style="background:var(--accent)"></i>Execution/Storage ${r.execStorageGB}GB</span>
              <span><i class="lab-dot" style="background:var(--green)"></i>User Heap ${r.userMemGB}GB</span>
              <span><i class="lab-dot" style="background:var(--amber)"></i>Overhead ${r.overheadGB}GB</span>
            </div>
          </div>
          <div class="rich-code-wrap" style="margin:0;">
            <div class="rich-code-head"><span>SPARK-SUBMIT PRODUCTION TEMPLATE</span><span>均分 ~${r.avgPartMB}MB/分区</span></div>
            <pre class="rich-code-pre"><code>${hl(r.configText, "bash")}</code></pre>
          </div>
        </section>
      </div>`;
  }

  function renderFlinkTool() {
    const f = ensureState().flink;
    const r = M().computeFlink(f);
    return `
      <div class="lab-workspace">
        <section class="lab-card">
          <h3 class="lab-card-title"><span>${fi("bolt")} 实时流量、状态与存储参数</span><span class="badge">Flink 1.18+</span></h3>
          <div class="lab-field-grid">
            <div class="lab-field">
              <label>峰值吞吐 QPS <span class="lab-field-val">${f.peakQpsK}k /s</span></label>
              <input type="range" min="10" max="500" step="10" value="${f.peakQpsK}" data-lab-bind="flink.peakQpsK" />
            </div>
            <div class="lab-field">
              <label>作业并发度 <span class="lab-field-val">${f.parallelism}</span></label>
              <input type="range" min="4" max="256" step="4" value="${f.parallelism}" data-lab-bind="flink.parallelism" />
            </div>
            <div class="lab-field">
              <label>TTL 内活跃 Key 数 <span class="lab-field-val">${f.uniqueKeysM}M</span></label>
              <input type="range" min="1" max="200" step="2" value="${f.uniqueKeysM}" data-lab-bind="flink.uniqueKeysM" />
            </div>
            <div class="lab-field">
              <label>Checkpoint 周期 <span class="lab-field-val">${f.cpIntervalSec} s</span></label>
              <input type="range" min="15" max="300" step="15" value="${f.cpIntervalSec}" data-lab-bind="flink.cpIntervalSec" />
            </div>
            <div class="lab-field">
              <label>TaskManager 本地盘类型</label>
              <select data-lab-bind="flink.diskTier">
                <option value="nvme" ${f.diskTier === "nvme" ? "selected" : ""}>本地 NVMe SSD（生产首选）</option>
                <option value="ssd" ${f.diskTier === "ssd" ? "selected" : ""}>云盘 ESSD / 普通 SSD</option>
                <option value="hdd" ${f.diskTier === "hdd" ? "selected" : ""}>传统机械硬盘 HDD</option>
              </select>
            </div>
            <div class="lab-field">
              <label>外部维表关联策略</label>
              <select data-lab-bind="flink.lookupMode">
                <option value="async_lru" ${f.lookupMode === "async_lru" ? "selected" : ""}>Async I/O + Partial LRU 缓存</option>
                <option value="broadcast" ${f.lookupMode === "broadcast" ? "selected" : ""}>小维表全量缓存 / Broadcast</option>
                <option value="sync_db" ${f.lookupMode === "sync_db" ? "selected" : ""}>同步直查外部 MySQL（反例）</option>
              </select>
            </div>
          </div>
          <div class="lab-diag-list" id="labDiagList">
            ${r.diags.map((d) => `<div class="lab-diag ${d.level}">${esc(d.text)}</div>`).join("")}
          </div>
        </section>

        <section class="lab-card" id="labResultPane">
          <h3 class="lab-card-title"><span>${fi("radar")} DAG 算子反压遥测模拟</span><button type="button" class="btn btn-primary btn-xs" data-lab-copy="flink">${fi("copy")} 复制 Flink 配置</button></h3>
          <div class="lab-kpi-grid">
            <div class="lab-kpi"><div class="lab-kpi-label">RocksDB 总状态估算</div><div class="lab-kpi-val">${r.totalStateGB} GB</div></div>
            <div class="lab-kpi ${r.cpRatio >= 0.65 ? "danger" : r.cpRatio >= 0.35 ? "warn" : "ok"}"><div class="lab-kpi-label">预估增量 CP 耗时</div><div class="lab-kpi-val">${r.cpEstSec} s</div></div>
            <div class="lab-kpi ${r.bottleneck.busy >= 85 ? "danger" : "ok"}"><div class="lab-kpi-label">瓶颈算子定位</div><div class="lab-kpi-val" style="font-size:13px;">${esc(r.bottleneck.name.replace(/^\d+\.\s*/, ""))} (${r.bottleneck.busy}%)</div></div>
          </div>
          <div class="flink-dag-grid">
            ${r.ops
              .map((op) => {
                const busyColor = op.busy >= 82 ? "var(--red)" : op.busy >= 60 ? "var(--amber)" : "var(--green)";
                const bpColor = op.bp >= 50 ? "var(--amber)" : "var(--accent)";
                return `
                  <div class="flink-op-node ${op.busy >= 82 ? "is-hot" : op.bp >= 45 ? "is-bp" : ""}">
                    <div class="flink-op-name">${esc(op.name)}</div>
                    <div class="flink-meter-row"><span>Busy</span><span>${op.busy}%</span></div>
                    <div class="flink-meter"><div class="flink-meter-fill" style="width:${op.busy}%;background:${busyColor};"></div></div>
                    <div class="flink-meter-row"><span>Backpressured</span><span>${op.bp}%</span></div>
                    <div class="flink-meter"><div class="flink-meter-fill" style="width:${op.bp}%;background:${bpColor};"></div></div>
                  </div>`;
              })
              .join("")}
          </div>
          <div class="rich-code-wrap" style="margin:0;">
            <div class="rich-code-head"><span>FLINK-CONF.YAML + SQL BASELINE</span><span>单 Slot 状态 ~${r.statePerSlotGB}GB</span></div>
            <pre class="rich-code-pre"><code>${hl(r.configText, "yaml")}</code></pre>
          </div>
        </section>
      </div>`;
  }

  function renderLakehouseTool() {
    const l = ensureState().lakehouse;
    const r = M().computeLakehouse(l);
    return `
      <div class="lab-workspace">
        <section class="lab-card">
          <h3 class="lab-card-title"><span>${fi("database")} 表规模与 FinOps 成本参数</span><span class="badge">Lakehouse / OLAP</span></h3>
          <div class="lab-field-grid">
            <div class="lab-field">
              <label>日增行数 <span class="lab-field-val">${l.dailyRowsM}M 行/天</span></label>
              <input type="range" min="5" max="1000" step="5" value="${l.dailyRowsM}" data-lab-bind="lakehouse.dailyRowsM" />
            </div>
            <div class="lab-field">
              <label>平均单行宽 <span class="lab-field-val">${l.rowWidthB} B</span></label>
              <input type="range" min="120" max="2048" step="40" value="${l.rowWidthB}" data-lab-bind="lakehouse.rowWidthB" />
            </div>
            <div class="lab-field">
              <label>历史保留天数 <span class="lab-field-val">${l.retainDays} 天</span></label>
              <input type="range" min="30" max="1095" step="30" value="${l.retainDays}" data-lab-bind="lakehouse.retainDays" />
            </div>
            <div class="lab-field">
              <label>实时 CDC 写入峰值 <span class="lab-field-val">${l.cdcQpsK}k QPS</span></label>
              <input type="range" min="1" max="150" step="2" value="${l.cdcQpsK}" data-lab-bind="lakehouse.cdcQpsK" />
            </div>
            <div class="lab-field">
              <label>列存压缩算法</label>
              <select data-lab-bind="lakehouse.codec">
                <option value="zstd" ${l.codec === "zstd" ? "selected" : ""}>ZSTD（省 30%+ 空间，推荐）</option>
                <option value="snappy" ${l.codec === "snappy" ? "selected" : ""}>Snappy（极速解压）</option>
              </select>
            </div>
            <div class="lab-field">
              <label>目标生成 DDL 引擎</label>
              <select data-lab-bind="lakehouse.targetEngine">
                <option value="doris" ${l.targetEngine === "doris" ? "selected" : ""}>Apache Doris / StarRocks</option>
                <option value="paimon" ${l.targetEngine === "paimon" ? "selected" : ""}>Apache Paimon 湖仓</option>
              </select>
            </div>
          </div>
          <div class="lab-diag-list" id="labDiagList">
            ${r.diags.map((d) => `<div class="lab-diag ${d.level}">${esc(d.text)}</div>`).join("")}
          </div>
        </section>

        <section class="lab-card" id="labResultPane">
          <h3 class="lab-card-title"><span>${fi("trend")} 分桶建议 & FinOps 降本测算</span><button type="button" class="btn btn-primary btn-xs" data-lab-copy="lakehouse">${fi("copy")} 复制建表 DDL</button></h3>
          <div class="lab-kpi-grid">
            <div class="lab-kpi ok"><div class="lab-kpi-label">推荐分桶 / 单桶</div><div class="lab-kpi-val">${r.recBuckets} / ${r.tabletSizeGB}G</div></div>
            <div class="lab-kpi"><div class="lab-kpi-label">日压缩 / 总存储</div><div class="lab-kpi-val">${r.compDailyGB}G / ${r.totalCompTB}T</div></div>
            <div class="lab-kpi ok"><div class="lab-kpi-label">迁湖仓预计降本</div><div class="lab-kpi-val">-${r.savePct}%</div></div>
          </div>
          <div class="finops-bars">
            <div class="finops-row">
              <div class="finops-row-top"><span>传统 HDFS 3 副本 + Snappy（物理 ${r.hdfs3xTB} TB）</span><strong class="tabular-num">基准 100%</strong></div>
              <div class="finops-track"><div class="finops-fill" style="width:${r.costHdfs3x}%;background:var(--red);"></div></div>
            </div>
            <div class="finops-row">
              <div class="finops-row-top"><span>HDFS EC 纠删码 (1.5x) + ZSTD（物理 ${r.hdfsEcTB} TB）</span><strong class="tabular-num">约 ${r.costHdfsEc}%</strong></div>
              <div class="finops-track"><div class="finops-fill" style="width:${r.costHdfsEc}%;background:var(--amber);"></div></div>
            </div>
            <div class="finops-row">
              <div class="finops-row-top"><span>存算分离 OSS/S3 + 湖仓 ZSTD（物理 ${r.ossLakeTB} TB）</span><strong class="tabular-num" style="color:var(--green);">约 ${r.costOssLake}%（降本 ${r.savePct}%）</strong></div>
              <div class="finops-track"><div class="finops-fill" style="width:${r.costOssLake}%;background:var(--green);"></div></div>
            </div>
          </div>
          <div class="rich-code-wrap" style="margin:0;">
            <div class="rich-code-head"><span>AUTO-GENERATED PRODUCTION DDL</span><span>原始日增 ~${r.rawDailyGB}GB</span></div>
            <pre class="rich-code-pre"><code>${hl(r.ddlText, "sql")}</code></pre>
          </div>
        </section>
      </div>`;
  }

  function renderMatrixTool() {
    const st = ensureState();
    const cat = M().MATRIX_DATA[st.matrix.category] || M().MATRIX_DATA.olap;
    const activeSet = new Set(st.matrix.constraints);
    const validActive = cat.constraints.filter((c) => activeSet.has(c.id)).map((c) => c.id);
    const activeKeys = validActive.length ? validActive : [cat.constraints[0].id];

    const ranked = cat.candidates
      .map((cand) => ({
        ...cand,
        finalScore: Math.round(activeKeys.reduce((acc, k) => acc + (cand.scores[k] || 70), 0) / activeKeys.length),
      }))
      .sort((a, b) => b.finalScore - a.finalScore);

    return `
      <div class="lab-workspace">
        <section class="lab-card">
          <h3 class="lab-card-title"><span>${fi("target")} 勾选你的核心生产约束</span></h3>
          <div class="lab-tabs">
            <button type="button" class="lab-tab-btn ${st.matrix.category === "olap" ? "active" : ""}" data-matrix-cat="olap">OLAP 分析引擎选型</button>
            <button type="button" class="lab-tab-btn ${st.matrix.category === "lakehouse" ? "active" : ""}" data-matrix-cat="lakehouse">湖仓表格式选型</button>
          </div>
          <p class="cc-panel-sub">多选业务最看重的 2~4 个生产特征，右侧实时加权计算推荐指数并直达对应深度解析。</p>
          <div class="matrix-chips">
            ${cat.constraints
              .map((c) => `<button type="button" class="matrix-chip ${activeKeys.includes(c.id) ? "active" : ""}" data-matrix-toggle="${esc(c.id)}">${activeKeys.includes(c.id) ? `${fi("check")} ` : "+ "}${esc(c.label)}</button>`)
              .join("")}
          </div>
          <div class="lab-diag ok">架构选型铁律：没有「银弹引擎」。中小团队应围绕主力计算框架收敛到 1 套湖仓格式 + 1 套 OLAP 引擎，控制运维心智成本。</div>
        </section>

        <section class="lab-card">
          <h3 class="lab-card-title"><span>${fi("trophy")} ${esc(cat.label)} · 实时加权排行</span><span class="badge">已选 ${activeKeys.length} 项约束</span></h3>
          <div class="matrix-rank-list">
            ${ranked
              .map(
                (item, idx) => `
              <div class="matrix-rank-card ${idx === 0 ? "is-top" : ""}">
                <div class="matrix-rank-head">
                  <div><strong>#${idx + 1} ${esc(item.name)}</strong><span class="badge" style="margin-left:6px;">${esc(item.tag)}</span></div>
                  <span class="matrix-score-pill">${item.finalScore} 分</span>
                </div>
                <div class="finops-track"><div class="finops-fill" style="width:${item.finalScore}%;background:${idx === 0 ? "var(--accent-strong)" : "var(--green)"};"></div></div>
                <div class="lab-shortcut-desc">${esc(item.summary)}</div>
                <div><button type="button" class="btn btn-ghost btn-xs" data-lab-open-kind="${esc(item.relatedKind)}" data-lab-open-id="${esc(item.relatedId)}">${fi("external")} 查看配套大厂深度解析 →</button></div>
              </div>`
              )
              .join("")}
          </div>
        </section>
      </div>`;
  }

  function renderLabView() {
    const t = ensureState().tool;
    const body =
      t === "spark" ? renderSparkTool() : t === "flink" ? renderFlinkTool() : t === "lakehouse" ? renderLakehouseTool() : renderMatrixTool();

    const presetBarHtml = `
      <div class="lab-preset-bar">
        <span class="stat-sub">${fi("layers")} 一键载入真实大厂项目场景预设：</span>
        ${BUILTIN_PRESETS.map((pr) => `<button type="button" class="btn btn-ghost btn-xs" data-lab-preset-id="${esc(pr.id)}">${esc(pr.label)}</button>`).join("")}
        ${activePresetBanner ? `<span class="badge badge-green">当前已载入：${esc(activePresetBanner.slice(0, 32))}</span>` : ""}
      </div>`;

    return `
      <div class="lab-shell">
        <section class="lab-hero">
          <div>
            <h2>${fi("lab")} 大数据工程计算器与诊断实验室</h2>
            <p>实时推演 Spark 内存与倾斜边界、模拟 Flink 反压与 RocksDB Checkpoint 耗时、测算 Doris/Paimon 分桶与 FinOps 降本收益，一键导出生产配置与 DDL。</p>
          </div>
          <div class="lab-tabs">
            <button type="button" class="lab-tab-btn ${t === "spark" ? "active" : ""}" data-lab-tool="spark">${fi("cpu")} Spark 调优计算器</button>
            <button type="button" class="lab-tab-btn ${t === "flink" ? "active" : ""}" data-lab-tool="flink">${fi("bolt")} Flink 反压模拟器</button>
            <button type="button" class="lab-tab-btn ${t === "lakehouse" ? "active" : ""}" data-lab-tool="lakehouse">${fi("database")} 湖仓分桶与 FinOps</button>
            <button type="button" class="lab-tab-btn ${t === "matrix" ? "active" : ""}" data-lab-tool="matrix">${fi("target")} 架构选型矩阵</button>
          </div>
        </section>
        ${presetBarHtml}
        ${body}
      </div>`;
  }

  function handleInteraction(target, eventType, rerender) {
    const st = ensureState();
    const presetBtn = target.closest?.("[data-lab-preset-id]");
    if (presetBtn && eventType === "click") {
      const found = BUILTIN_PRESETS.find((x) => x.id === presetBtn.dataset.labPresetId);
      if (found) {
        applyPreset(found, found.label);
        rerender();
        window.ForgeCore?.showToast?.(`已载入场景预设：${found.label}`);
      }
      return true;
    }

    const toolBtn = target.closest?.("[data-lab-tool]");
    if (toolBtn && eventType === "click") {
      setTool(toolBtn.dataset.labTool);
      rerender();
      return true;
    }

    const catBtn = target.closest?.("[data-matrix-cat]");
    if (catBtn && eventType === "click") {
      st.matrix.category = catBtn.dataset.matrixCat;
      const def = M().MATRIX_DATA[st.matrix.category];
      st.matrix.constraints = def ? def.constraints.slice(0, 3).map((x) => x.id) : [];
      rerender();
      return true;
    }

    const toggleBtn = target.closest?.("[data-matrix-toggle]");
    if (toggleBtn && eventType === "click") {
      const id = toggleBtn.dataset.matrixToggle;
      const set = new Set(st.matrix.constraints);
      if (set.has(id)) {
        if (set.size > 1) set.delete(id);
      } else {
        set.add(id);
      }
      st.matrix.constraints = Array.from(set);
      rerender();
      return true;
    }

    const copyBtn = target.closest?.("[data-lab-copy]");
    if (copyBtn && eventType === "click") {
      const kind = copyBtn.dataset.labCopy;
      const text =
        kind === "spark"
          ? M().computeSpark(st.spark).configText
          : kind === "flink"
            ? M().computeFlink(st.flink).configText
            : M().computeLakehouse(st.lakehouse).ddlText;
      if (deps.onCopy) deps.onCopy(text, "已复制生成的生产配置/DDL");
      else window.ForgeCore?.copyTextToClipboard(text, "已复制生成的生产配置/DDL");
      return true;
    }

    const openBtn = target.closest?.("[data-lab-open-id]");
    if (openBtn && eventType === "click") {
      deps.onOpenAsset?.(openBtn.dataset.labOpenKind, openBtn.dataset.labOpenId);
      return true;
    }

    const bindPath = target?.dataset?.labBind;
    if (bindPath && (eventType === "input" || eventType === "change")) {
      const [group, key] = bindPath.split(".");
      if (st[group] && key in st[group]) {
        const cur = st[group][key];
        st[group][key] = typeof cur === "number" ? Number(target.value) : target.value;

        if (eventType === "input" && target.type === "range") {
          const valSpan = target.closest(".lab-field")?.querySelector(".lab-field-val");
          const tmp = document.createElement("div");
          tmp.innerHTML = renderLabView();
          const nextInput = tmp.querySelector(`[data-lab-bind="${bindPath}"]`);
          const nextValSpan = nextInput?.closest(".lab-field")?.querySelector(".lab-field-val");
          if (valSpan && nextValSpan) valSpan.textContent = nextValSpan.textContent;
          const curDiag = document.getElementById("labDiagList");
          const nextDiag = tmp.querySelector("#labDiagList");
          if (curDiag && nextDiag) curDiag.innerHTML = nextDiag.innerHTML;
          const curPane = document.getElementById("labResultPane");
          const nextPane = tmp.querySelector("#labResultPane");
          if (curPane && nextPane) curPane.innerHTML = nextPane.innerHTML;
          return true;
        }
        rerender();
        return true;
      }
    }
    return false;
  }

  window.ForgeLab = { init, setTool, applyPreset, renderLabView, handleInteraction };
})();
