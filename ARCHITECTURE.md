# Architecture Overview — BigData Frontier Forge

本站采用**双仓隔离 + 确定性门禁 + 零后端静态站 + 客户端 Web Crypto 加密**架构：

1. **结构化数据层（`data/*.json`）**
   - 行业题库（`questions.json`）、调优与模板库（`prompts.json`）、避坑指南（`pitfalls.json`）、交互架构图解（`diagrams.json`）、大数据实战学院课程（`lessons.json`）与周期趋势周报（`digests.json`）均通过严格 Schema 校验与原文溯源锚点验证后构建导出。
2. **分层加密保护（`data/vault.enc.json` + `vault.js`）**
   - `L0 / L1` 资产以明文 JSON 分发；`L2 / L3` 详情在构建导出阶段剥离明文并通过 PBKDF2-HMAC-SHA256 + AES-256-CTR + HMAC-SHA256 封装进 `vault.enc.json`，由浏览器原生 `window.crypto.subtle` 在本地内存完成解码，密钥仅存本地浏览器且绝不上传任何服务器。
3. **零依赖前端（原生 HTML / CSS / ES6）**
   - 无需 Node 构建链，支持深/浅双色主题、专题/难度/国内厂商多维筛选、本地学习进度与收藏持久化、交互式 SVG 架构图与纯本地大数据模拟面试室。
