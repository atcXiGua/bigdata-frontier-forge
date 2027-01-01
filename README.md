<div align="center">

<img src="./assets/logo.png" alt="BigData Frontier Forge Logo" width="88" height="88" />

# BigData Frontier Forge

**面向一线大数据研发与数据平台工程师的开源知识库与工程实战参考台**

离线数仓 · Flink 实时 · 湖仓一体 · OLAP 引擎 · 平台架构与降本 · 数据治理 · 模拟面试

[![Live Site](https://img.shields.io/badge/Live_Site-在线工作台-A84424?style=for-the-badge)](https://atcxigua.github.io/bigdata-frontier-forge/)
[![Bookshelf](https://img.shields.io/badge/Knowledge_Bookshelf-7_册_36_章-3B6E52?style=for-the-badge)](#核心板块)
[![Practices](https://img.shields.io/badge/Engineering_Practices-59_篇一手实战-A84424?style=for-the-badge)](#核心板块)
[![Levels](https://img.shields.io/badge/Difficulty-L0_to_L3_全覆盖-6E5E53?style=for-the-badge)](#工程实战全景)
[![Sister Project](https://img.shields.io/badge/Sister_Site-AI_熔炉-241C18?style=for-the-badge)](https://github.com/atcXiGua/ai-frontier-forge)
[![Code License: MIT](https://img.shields.io/badge/Code-MIT-3B6E52?style=for-the-badge)](./LICENSE)
[![Data License: CC BY-NC 4.0](https://img.shields.io/badge/Data-CC_BY--NC_4.0-A66A1A?style=for-the-badge)](./LICENSE-DATA)

[立即在线访问](https://atcxigua.github.io/bigdata-frontier-forge/) · [核心板块](#核心板块) · [工程实战全景](#工程实战全景) · [知识书架目录](#知识书架目录) · [AI 姊妹站](#frontier-forge-知识熔炉系列) · [本地预览](#本地预览) · [开源许可](#开源许可)

</div>

<p align="center">
  <a href="https://atcxigua.github.io/bigdata-frontier-forge/">
    <img src="./assets/desktop-overview.png" alt="BigData Frontier Forge 暖纸书房桌面端界面预览" width="100%" />
  </a>
</p>

---

## 核心板块

全站采用 **5 个正交一级入口**（`首页 | 知识书架 | 工程实战 | 工具与速查 | 模拟面试`）与「暖纸书房（亮色默认）× 深夜暖书房（暗色）」双主题护眼排版，全量免费免锁开放：

1. **知识书架（7 册 · 36 章 · 140 节 · L1 书架 → L2 单书精读）**
   - 坚持「一理论、一组件一本书」，只沉淀准确、详实的基础概念、建模规范与组件官方底层原理，**零业务项目反链**。
   - L1 支持跨书关键词快搜；点进单本书后进入 L2 双栏阅读器（左侧仅显示当前书章节目录与二级小节锚点，右侧纯净精读原理图解与机制对照表）。
2. **工程实战（4 大平行领域 · 59 篇一手原文实践 · `L0~L3` 全梯度）**
   - 覆盖 **离线数仓（12 篇）/ 实时数仓（14 篇）/ 湖仓一体（17 篇）/ 平台与数据治理（16 篇）** + 端到端综合项目（7 篇）。
   - 全部 59 篇实战均基于国内外一线大厂（美团、腾讯、微信、字节、滴滴、快手、小米、B 站、知乎、网易、京东、Tesla、Anthropic、HubSpot 等）与 Apache 官方一手技术原文编写，每篇均带**真实原文出处链接、自然线性 4 节（背景与痛点 → 多方案对比表 → 拓扑/可切换生产细节与折叠 SQL/DDL → 实测落地效果表与适用边界）以及单向直查书架芯片**。
   - 左侧吸顶案例目录支持 **`L0 → L3` 渐进排序、按难度一键筛选与关键词瞬时过滤**；页面内所有对比表、诊断表、拓扑图与折叠代码块均消除横向拖拽，**直接点击即可弹开居中大框全景阅读**（`Esc` 或点遮罩关闭）。
3. **工具与速查 + 多维模拟面试工作台**
   - **工具与速查**：内置 Spark / Flink / Doris 黄金分桶与 FinOps / 引擎选型矩阵 4 大工程计算器，及 120 道真题、56 套调优模板、71 条生产避坑与 9 张交互图解速查。
   - **模拟面试工作台**：支持 BYOK 接入自定义大模型 Key 进行 1~3 轮架构深挖追问与 5 维客观评分报告，亦支持免 Key 本地五维自评与历史档案管理。

---

## 工程实战全景（59 篇 · 100% 原文可溯源）

| 实战领域 | 总篇数 | L0 入门起步 | L1 常规生产 | L2 中大型进阶 | L3 超大规模架构 | 代表落地案例 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **离线数仓** | **12** | 1 | 2 | 6 | 3 | Spark/Hive 建表入门、Parquet/AQE 调优、美团体系化建模与酒旅三代数仓、Uniffle Remote Shuffle、HDFS Federation、SQL 倾斜/小文件/分区剪裁治理 |
| **实时数仓** | **14** | 1 | 2 | 2 | 9 | Flink SQL 端到端入门、State TTL / Broadcast State、美团外卖实时数仓与特征平台、Silpo 实时定价（10m→75s）、滴滴实时风控、快手/B 站万亿级平台、Flink 2.0 ForSt / 2.1 Multi-Join / Unaligned CK / Autoscaler |
| **湖仓一体** | **17** | 1 | 2 | 4 | 10 | Doris Unique MoW、Iceberg 隐藏分区、StarRocks Bitmap 画像、知乎/网易/字节/保险 DMP、Doris×Fluss Arrow 零拷贝、Doris 替代 ES 日志、滴滴降本 80%、快手 Paimon 向量检索、微信/腾讯游戏 Iceberg、淘宝 Paimon 兼容层、Tesla/Vimeo/ClickHouse PB 级索引分片 |
| **平台与数据治理** | **16** | 1 | 2 | 7 | 6 | OpenLineage 血缘接入、Iceberg 原生 WAP、Kyuubi SQL 网关、美团业务/酒旅数据治理与 AIDE/Ontology、ClickHouse `chmig` 低停机迁移、StarRocks/京东/小米/HubSpot OLAP 运维与容灾、DataWorks 健康分、Apache InLong 对账、Anthropic AI 可观测平台 |
| **合计** | **59** | **4** | **8** | **19** | **28** | 全梯度覆盖，每篇均附真实出处链接、生产级 SQL/DDL/配置与单向查书跳转 |

---

## 知识书架目录（7 册 · 36 章 · 140 节）

| 分类 | 独立手册 | 章节数 | 核心机制覆盖 |
| :--- | :--- | :---: | :--- |
| **理论与方法论** | 数仓建模规范与工具箱 | 6 章 | 行列存/ZoneMap、四层分层红线、Kimball 三类事实表、SCD 拉链表、OneData 指标体系、总线矩阵与正逆向评审 |
| **理论与方法论** | 数据治理与数据中台体系 | 7 章 | 双轨字段血缘、DQC 与 WAP 零脏数发布、安全脱敏与 FinOps、Data Contract、五维资产健康分、SOP 自动化引擎、业务本体 Ontology 语义层 |
| **核心计算引擎** | Apache Spark 核心原理 | 5 章 | DAG/Shuffle、Join 策略/AQE 与跨引擎倾斜谱系、Executor 内存与小文件闭环、Catalyst/CBO、Remote Shuffle（Celeborn/Uniffle） |
| **核心计算引擎** | Apache Flink 核心原理 | 5 章 | EventTime/Watermark 三道防线、RocksDB/ForSt 存算分离/Unaligned CK/Autoscaler、CDC Changelog 幂等、窗口与 Multi-Join、Lambda/Kappa/2PC |
| **湖仓与 OLAP** | Apache Paimon 与湖仓表格式 | 4 章 | Paimon/Iceberg/Hudi 选型、LSM/Partial Update/DV 与 Iceberg 兼容层、Iceberg 元数据树/隐藏分区/WAP 与计划裁剪、Fluss 流湖一体与 Arrow 零拷贝 |
| **湖仓与 OLAP** | Apache Doris / StarRocks 引擎原理 | 5 章 | MPP/三模型/持久化主键索引/Colocate、前缀/倒排/Bitmap 索引、湖仓联邦/异步 MV 与 ClickHouse 索引分片对比、倒排分词/Variant 日志原理、LSM Compaction 治理 |
| **平台底座** | 分布式存储、消息与调度底座 | 4 章 | 存算分离/HDFS Federation/堆外缓存与内存同步、Kafka/Kyuubi 与全链路 Audit 对账、调度 DAG 补数与隔离、在线迁移协议与 OLAP 黄金监控指标 |

---

## 内容开放说明

- **全站 100% 免费免锁开放（无密钥门槛）**：7 册 36 章知识书架、59 篇一手原文工程实战（`L0~L3`）、7 个端到端综合项目、4 合 1 工程计算器及全部题库/调优模板/生产避坑/动态图解均全量明文公开，免登录开箱直读。

---

## Frontier Forge 知识熔炉系列

两套站点基于同源零构建静态引擎与统一「暖纸书房」设计体系构建，共享诚实原文溯源门禁与双端交互规范：

| 赛道站点 | 核心定位 | 核心内容与特色能力 | 公开仓库 / 在线站 |
| :--- | :--- | :--- | :--- |
| **BigData Frontier Forge**（当前） | 国内一线大厂大数据工程研发 × 平台与数据治理架构 | 7 册 36 章独立知识书架 · 59 篇 `L0~L3` 一手原文工程实战 · 7 综合项目 · 4 合 1 工程计算器 · 题库/模板/避坑速查 · 多维模拟面试官 | [GitHub](https://github.com/atcXiGua/bigdata-frontier-forge) · [在线访问](https://atcxigua.github.io/bigdata-frontier-forge/) |
| **AI Frontier Forge** | AI 应用 / Agent 工程落地 × 解决方案咨询双修 | 38 课全免锁成长学院 · Stanford CS329Z 全 19 讲 · 435 条全开放资产 · 场景图谱 · 零依赖本地 MCP Server · 双栏模拟面试台 | [GitHub](https://github.com/atcXiGua/ai-frontier-forge) · [在线访问](https://atcxigua.github.io/ai-frontier-forge/) |

---

## 本地预览

本仓库为纯静态站点产物（零构建依赖），下载后在根目录启动任意静态 HTTP 服务即可访问：

```bash
python -m http.server 8797 --bind 127.0.0.1
```

然后浏览器打开 `http://127.0.0.1:8797/`。

---

## 开源许可

- 代码与前端静态站点框架采用 [MIT License](./LICENSE)。
- 知识库结构化数据采用 [CC BY-NC 4.0](./LICENSE-DATA)。
