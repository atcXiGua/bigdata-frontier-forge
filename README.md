<div align="center">

<img src="./assets/logo.png" alt="BigData Frontier Forge Logo" width="96" height="96" />

# BigData Frontier Forge

**大数据工程知识熔炉 · 聚焦国内一线大厂真实落地案例**

离线数仓 · Flink 实时 · 湖仓一体 · OLAP 加速 · 平台架构与降本 · 数据治理 · 模拟面试

[![Live Site](https://img.shields.io/badge/Live_Site-在线刷题与实战-0ea5e9?style=for-the-badge)](https://atcxigua.github.io/bigdata-frontier-forge/)
[![Projects](https://img.shields.io/badge/War_Room-6_大厂落地项目-10b981?style=for-the-badge)](#核心板块)
[![Assets](https://img.shields.io/badge/Structured_Assets-138_条结构化资产-6366f1?style=for-the-badge)](#核心板块)
[![Sister Project](https://img.shields.io/badge/Sister_Site-AI_熔炉-4f46e5?style=for-the-badge)](https://github.com/atcXiGua/ai-frontier-forge)
[![Code License: MIT](https://img.shields.io/badge/Code-MIT-10b981?style=for-the-badge)](./LICENSE)
[![Data License: CC BY-NC 4.0](https://img.shields.io/badge/Data-CC_BY--NC_4.0-f59e0b?style=for-the-badge)](./LICENSE-DATA)

[立即在线体验](https://atcxigua.github.io/bigdata-frontier-forge/) · [核心板块](#核心板块) · [界面预览](#界面与功能预览) · [内容分级](#内容开放分级说明) · [AI 姊妹站](#frontier-forge-知识熔炉系列) · [本地预览](#本地预览) · [开源许可](#开源许可)

</div>

<table align="center">
  <tr>
    <td align="center" width="50%">
      <a href="https://atcxigua.github.io/bigdata-frontier-forge/">
        <img src="./assets/promo-bigdata-cover.png" alt="BigData Frontier Forge 大数据工程开源实战站" width="100%" />
      </a>
      <br />
      <sub><b>大数据工程实战站全景</b> · 6 大专题 138 条资产 + 22 节实战学院 + 6 大项目库</sub>
    </td>
    <td align="center" width="50%">
      <a href="https://github.com/atcXiGua/ai-frontier-forge">
        <img src="./assets/promo-series-cover.png" alt="AI 应用 × 大数据同源双站系列" width="100%" />
      </a>
      <br />
      <sub><b>AI 应用 × 大数据同源双站</b> · 共享零构建引擎与零编造溯源门禁</sub>
    </td>
  </tr>
</table>

---

## 核心板块

1. **六大实战专题（国内大厂案例驱动）**
   - **离线数仓建模与调优**：Kimball 维度建模、ODS/DWD/DWS/ADS 分层规范、Spark SQL 倾斜与小文件治理、Celeborn 存算分离 Shuffle。
   - **Flink 实时计算与流批一体**：RocksDB 状态管理、Checkpoint/反压排查、双流/维表 Join、CDC 实时入湖与端到端 Exactly-Once。
   - **湖仓一体架构**：Apache Paimon / Iceberg / Hudi 表格式选型、LSM Compaction、Deletion Vector、流批一体实时入湖。
   - **OLAP 引擎与查询加速**：Apache Doris / StarRocks / ClickHouse 分桶裁剪、物化视图透明改写、倒排索引与高并发点查优化。
   - **大数据平台架构与成本**：存算分离（OSS/S3 + 缓存加速）、K8s 混部与弹性潮汐、多机房联邦高可用、冷热分层与 FinOps 降本增效。
   - **数据治理与资产安全**：OneData 指标体系与口径对齐、全链路字段级血缘、DQC 数据质量稽核与分级脱敏合规。
2. **六大核心工作台能力**
   - **落地项目实战库（STAR-A 架构复盘）**：完整还原覆盖全部 6 大专题的国内一线大厂标杆项目（离线数仓、大促 18 万 QPS Flink 实时风控、25 万 QPS 流批一体湖仓、千万 DAU 实时 OLAP、千节点 FinOps 与集团级数据治理），附量化收益、ADR 取舍、故障实录、简历 STAR 亮点与 4 连面试深挖，并支持一键将项目真实负载载入计算器推演。
   - **大数据工程计算器实验室（纯前端实时推演）**：内置 Spark Executor 与倾斜调优计算器、Flink RocksDB 状态与 DAG 反压遥测模拟器、Doris/Paimon 黄金分桶与 FinOps 降本测算器、OLAP/湖仓技术栈选型矩阵，一键导出可上线配置与 DDL。
   - **行业题库 & 间隔重复中枢**：还原国内一线大厂真实业务量级与追问路径，覆盖 `L0` 通识到 `L3` 架构深水，配套六维能力雷达与每日复习队列。
   - **交互式调优与模板库**：内置实时填参工作台，填写变量即可即时生成并复制 Spark/Flink 生产参数、数仓拉链表 SQL、湖仓 DDL 与线上应急排查 Runbook。
   - **线上避坑指南 & 6 大专题动态图解**：真实 P0/P1 故障复盘与覆盖全部 6 大专题的数据流动画架构图解。
   - **大数据实战学院（S0→S4 · 22 节阶梯课程）**：从零基础 OLTP/OLAP、Shuffle 直觉与 15 分钟本地 DuckDB/Spark 环境搭建起步，经高频 20% SQL、Kafka/Flink 实时、CDC/Paimon/Doris 湖仓加速到平台治理、STAR-A 面试冲刺与 2026 前沿追踪，含 13 节公开免费入门与动手实验课。
3. **内置多维客观模拟面试官（纯前端零后端）**
   - 按原理、架构、权衡、量化、应变 5 个固定维度评估，免 API Key 支持客观信号预检与五维评分雷达演示，也支持 BYOK 直连大模型多轮追问与 Markdown/PDF 导出。
4. **诚实溯源双门禁（实测可达 + 无原文如实披露）**
   - 全部外部官方工程博客与 Apache/厂商文档出处均经真实 HTTP 探测核验并保留关键原文摘录；无单一公开外部原文的综合整理内容统一通过站内协议如实告知，绝不编造链接。

---

## 界面与功能预览

### 1. 桌面端全景工作台与六维能力雷达
汇集 51 道场景真题、26 套交互调优模板与 27 条生产避坑指南，搭配六维大数据能力掌握度雷达与每日间隔重复复习队列。

![BigData Frontier Forge 桌面端全景工作台](./assets/desktop-overview.png)

### 2. 落地项目实战库（STAR-A 架构演进对比）
完整拆解业务量级指标、量化收益看板、改造前后架构对比（`Before → After`）、关键技术选型取舍与线上故障复盘，并支持一键载入工程计算器推演。

![大数据落地项目实战库桌面端预览](./assets/desktop-projects.png)

### 3. 移动端亮色阅读与核心实验室实拍（2×2 竖屏矩阵）
桌面与手机双端自适应（支持亮色 / 深色双主题），随时随地翻阅项目复盘、推演 Spark/Flink 生产参数或对照五维雷达自测：

<table align="center">
  <tr>
    <td align="center" width="50%">
      <img src="./assets/mobile-overview.png" alt="移动端首页与六维能力雷达" width="100%" />
      <br />
      <sub><b>移动端全景首页</b> · 6 大专题与六维能力雷达</sub>
    </td>
    <td align="center" width="50%">
      <img src="./assets/mobile-projects.png" alt="移动端落地项目实战库" width="100%" />
      <br />
      <sub><b>落地项目实战库</b> · 量化收益与 Before → After 对比</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./assets/mobile-calculator.png" alt="移动端 Flink 反压与 RocksDB 计算器" width="100%" />
      <br />
      <sub><b>工程计算器实验室</b> · Flink 反压遥测与 RocksDB 推演</sub>
    </td>
    <td align="center" width="50%">
      <img src="./assets/mobile-interview.png" alt="移动端免 Key 五维模拟面试雷达" width="100%" />
      <br />
      <sub><b>多维模拟面试官</b> · 免 Key 五维能力终评雷达</sub>
    </td>
  </tr>
</table>

---

## 内容开放分级说明

- **L0 零基础通识 / L1 入门基础**：完全免费公开，可直接在线阅读、刷题、演练与复制调优模板。
- **L2 工程进阶 / L3 架构深水**：目录与大纲公开可见，详情内容采用浏览器端 Web Crypto 本地加密保护；持有解锁密钥即可在站内一键解码浏览。

---

## Frontier Forge 知识熔炉系列

两套站点由同一套零构建静态知识引擎与浏览器端加密分级体系驱动，共享统一交互体验与一手原文溯源标准，覆盖不同核心工程赛道：

| 赛道站点 | 核心定位 | 核心内容与特色能力 | 公开仓库 / 在线站 |
| :--- | :--- | :--- | :--- |
| **BigData Frontier Forge**（当前） | 国内一线大厂大数据工程研发 × 平台与数据治理架构 | 4 大标杆落地项目实战库 · 工程计算器实验室 · 12 节实战学院 · 108 条结构化资产 · 6 大专题动态图解 · 多维评分模拟面试官 | [GitHub](https://github.com/atcXiGua/bigdata-frontier-forge) · [在线访问](https://atcxigua.github.io/bigdata-frontier-forge/) |
| **AI Frontier Forge** | AI 应用 / Agent 工程落地 × 解决方案咨询双修 | 5 阶段 23 课成长学院 · 297 条结构化资产 · 掌握度雷达与关联图谱 · 零后端模拟面试官 | [GitHub](https://github.com/atcXiGua/ai-frontier-forge) · [在线访问](https://atcxigua.github.io/ai-frontier-forge/) |

> 更多垂直工程赛道持续孵化中，欢迎在对应仓库 Star 关注后续更新。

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
