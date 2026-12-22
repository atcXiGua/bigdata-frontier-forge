(() => {
  // Contextual BigData Architect AI Tutor ("哪里不会点哪里" + 提炼沉淀闭环)
  // Reuses existing BYOK config (bigdata_frontier_forge_interview_config_v1) & ForgeInterview.callChatCompletions.
  const CONFIG_KEY = "bigdata_frontier_forge_interview_config_v1";

  const tState = {
    open: false,
    ctx: null, // { kind, contextKey, title, subtitle, contextText, quickPrompts, scenarioId, pathId, stepIdx, onNoteSaved }
    messages: [], // { role: "user"|"assistant", content: string }
    lastError: null, // { message: string, retryText: string } | null
    loading: false,
    draft: "",
    reqSeq: 0,
  };

  let rootEl = null;
  let onLockSync = null;

  const getCore = () => window.ForgeCore;
  const getChatCaller = () => window.ForgeInterview?.callChatCompletions || window.ForgeInterviewAI?.callChatCompletions;

  function loadApiConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) return { preset: "deepseek", baseUrl: "", apiKey: "", model: "" };
      const p = JSON.parse(raw);
      return {
        preset: p?.preset || "deepseek",
        baseUrl: String(p?.baseUrl || "").trim(),
        apiKey: String(p?.apiKey || "").trim(),
        model: String(p?.model || "").trim(),
      };
    } catch {
      return { preset: "deepseek", baseUrl: "", apiKey: "", model: "" };
    }
  }

  function isApiReady(cfg) {
    return Boolean(cfg.apiKey && cfg.baseUrl && cfg.model && getChatCaller());
  }

  function buildTutorInstruction(ctx) {
    return [
      "你是一位重生产落地的资深大数据架构师（精通 Flink 实时计算、Spark/Iceberg 湖仓一体、StarRocks/Doris 高并发 OLAP 与数据治理）与 1 对 1 实战导师。你的使命是帮学习者把大数据分布式机制消化成“上集群就能跑通、出故障就能定位”的生产实战能力。",
      "",
      "## 回答必须严格遵守 4 条教学准则",
      "1. **准确第一、先讲工程直觉**：遇到复杂分布式概念（如 Watermark、RocksDB 状态、Shuffle 倾斜、Snapshot 隔离、前缀稀疏索引、RoaringBitmap），先用精准不失真的生活类比讲清直觉，严禁概念偷换或空泛套话。",
      "2. **按提问意图精准响应**：",
      "   - 当学习者问**实操落地 / SQL 怎么写 / 线上怎么排障**时：直给分步排查命令（第 1 步 / 第 2 步 / 第 3 步）、核心配置参数边界（明确默认值与线上经验阈值）、可运行 SQL/代码片段与确定性对账验收指标；",
      "   - 当学习者要求**出题考考我 / 自测检验**时：**只出一道贴合当前大数据场景的小故障排查题与观察指标提示，严禁提前剧透标准答案**，等学习者作答后再逐点点评揭晓；",
      "   - 当学习者问**方案选型 / 大厂面试怎么讲**时：给清底层机制差异、吞吐/延迟/一致性/成本权衡（Trade-offs）与 STAR-A 高分表达框架。",
      "3. **谈坑必给工程闭环**：只要指出数据倾斜、OOM、反压、小文件或丢数重算风险，必须同步配对给出具体工程解法与防复发门禁。",
      "4. **排版清爽好扫读**：使用简短小标题、要点列表和代码块，每段不超过 3 行，拒绝密密麻麻的长篇水文。",
      "",
      "## 当前学习者停留的大数据场景上下文",
      ctx?.contextText || "（通用大数据工程研发与平台治理实战问答）",
    ].join("\n");
  }

  function buildCopyablePrompt(ctx, question) {
    const q = String(question || "").trim() || "请结合当前大数据生产场景，先用精准类比帮我讲透底层机制，再按分步排查命令、核心参数边界、可运行 SQL/代码与对账验收指标给我一套最小闭环方案。";
    return `${buildTutorInstruction(ctx)}\n\n## 我的问题\n${q}`;
  }

  function renderMdSimple(text) {
    if (window.ForgeScenariosView?.renderMdBlocks) {
      return window.ForgeScenariosView.renderMdBlocks(text);
    }
    const { renderInlineMarkdown } = getCore();
    return String(text || "")
      .split(/\n+/)
      .filter((s) => s.trim())
      .map((s) => `<p class="sc-para">${renderInlineMarkdown(s)}</p>`)
      .join("");
  }

  function renderCodeAndMd(raw) {
    const { escapeHtml } = getCore();
    const norm = String(raw || "").replace(/\r\n/g, "\n");
    const fenceRe = /^```[^\n]*\n([\s\S]*?)^```[ \t]*$/gm;
    let html = "";
    let lastIdx = 0;
    let match;
    while ((match = fenceRe.exec(norm)) !== null) {
      const prose = norm.slice(lastIdx, match.index);
      if (prose.trim()) html += `<div class="sc-md-wrap">${renderMdSimple(prose)}</div>`;
      html += `<pre class="sc-code-pre"><code>${escapeHtml(match[1].replace(/\n$/, ""))}</code></pre>`;
      lastIdx = fenceRe.lastIndex;
    }
    const tail = norm.slice(lastIdx);
    if (tail.trim()) html += `<div class="sc-md-wrap">${renderMdSimple(tail)}</div>`;
    return html || `<p class="sc-para">${escapeHtml(norm)}</p>`;
  }

  function ensureRoot() {
    if (rootEl && document.body.contains(rootEl)) return rootEl;
    rootEl = document.createElement("div");
    rootEl.id = "tutorModalRoot";
    rootEl.addEventListener("click", handleRootClick);
    rootEl.addEventListener("input", (e) => {
      if (e.target.id === "tutorInput") tState.draft = e.target.value;
    });
    rootEl.addEventListener("keydown", (e) => {
      if (e.target.id === "tutorInput" && e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendQuestion(tState.draft);
      }
    });
    document.body.appendChild(rootEl);
    return rootEl;
  }

  function getQuickPrompts(ctx) {
    if (Array.isArray(ctx?.quickPrompts) && ctx.quickPrompts.length) return ctx.quickPrompts;
    if (ctx?.kind === "term") {
      return [
        "用更贴近生产生活的例子再给我讲一遍",
        "它在当前 Flink / 湖仓 / OLAP 场景里具体怎么配？",
        "如果配错或漏配会引发什么线上事故，怎么排障？",
        "给一段 10 行以内的核心 SQL 或参数片段帮我消化",
      ];
    }
    if (ctx?.kind === "step") {
      return [
        "这一步线上排查命令与实操第一步、第二步怎么走？",
        "逐行拆解这一步的 SQL / 核心配置参数安全边界",
        "这一步高并发或脏数据下最容易踩什么坑，怎么兜底？",
        "给我出一道贴合本步的小故障排查题考考我（先别剧透答案）",
      ];
    }
    return [
      "帮我拆解这个场景的核心瓶颈定位命令与关键监控指标",
      "手把手带我走一遍最小可落地的 SQL / 参数调优与对账验收",
      "这套方案在吞吐、延迟与存储成本上的权衡大厂面试怎么讲？",
      "给我出一道小故障排查题考考我真懂没懂（先别剧透答案）",
    ];
  }

  function render() {
    const host = ensureRoot();
    if (!tState.open || !tState.ctx) {
      host.innerHTML = "";
      return;
    }
    const { escapeHtml, fi } = getCore();
    const cfg = loadApiConfig();
    const ready = isApiReady(cfg);
    const quicks = getQuickPrompts(tState.ctx);
    const askedSet = new Set(tState.messages.filter((m) => m.role === "user").map((m) => m.content));
    const remainingQuicks = quicks.filter((q) => !askedSet.has(q));

    const statusBanner = ready
      ? `<div class="tutor-status-bar is-ready">
           <span>${fi("checkCircle", "fi-ok")} 已连接模型：<code>${escapeHtml(cfg.model)}</code>（复用站内面试官 API 配置）</span>
           <div class="tutor-status-actions">
             <button type="button" class="btn btn-ghost btn-xs" data-tutor-action="copy-prompt">${fi("copy")} 复制导师提示词</button>
             <button type="button" class="btn btn-ghost btn-xs" data-tutor-action="open-settings">${fi("wrench")} 切换模型</button>
           </div>
         </div>`
      : `<div class="tutor-status-bar is-unconfigured">
           <span>${fi("info")} 尚未配置 API Key（与站内 AI 模拟面试官全局共用一次配置）。配好即可站内直聊，或复制封装提示词去外部 AI 提问。</span>
           <div class="tutor-status-actions">
             <button type="button" class="btn btn-primary btn-xs" data-tutor-action="open-settings">${fi("key")} 配置 API Key</button>
             <button type="button" class="btn btn-ghost btn-xs" data-tutor-action="copy-prompt">${fi("copy")} 复制封装提示词</button>
           </div>
         </div>`;

    const canPrecipitate = Boolean(tState.ctx?.scenarioId && window.ForgeScenariosLab?.openFromTutor);
    const msgsHtml = tState.messages.length || tState.lastError || tState.loading
      ? tState.messages
          .map((m, idx) =>
            m.role === "user"
              ? `<div class="tutor-msg is-user"><div class="tutor-bubble">${escapeHtml(m.content)}</div></div>`
              : `<div class="tutor-msg is-ai"><div class="tutor-avatar">${fi("ai")}</div><div class="tutor-bubble">${renderCodeAndMd(m.content)}${canPrecipitate ? `<div class="tutor-bubble-foot"><button type="button" class="btn btn-ghost btn-xs" data-tutor-distill="${idx}">${fi("prompts")} 提炼沉淀到本步锦囊</button></div>` : ""}</div></div>`
          )
          .join("")
      : `<div class="tutor-welcome">
           <div class="tutor-welcome-title">${fi("bulb")} 资深大数据架构师 1v1 陪练 · 已自动挂载当前场景上下文</div>
           <p class="stat-sub" style="margin:4px 0 10px;">点选下方实战问题，或直接输入线上报错/参数疑问，导师将直给排查命令、参数边界、SQL 与对账指标。</p>
           <div class="tutor-quick-grid">
             ${quicks.map((q) => `<button type="button" class="tutor-quick-btn" data-tutor-quick="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join("")}
           </div>
         </div>`;

    const errHtml = tState.lastError
      ? `<div class="tutor-msg is-error"><div class="tutor-bubble">${fi("alert", "fi-err")} ${escapeHtml(tState.lastError.message)} <button type="button" class="btn btn-ghost btn-xs" data-tutor-action="retry" style="margin-left:6px;">${fi("reset")} 重试发送</button></div></div>`
      : "";

    const loadingHtml = tState.loading
      ? `<div class="tutor-msg is-ai"><div class="tutor-avatar">${fi("ai")}</div><div class="tutor-bubble tutor-loading">大数据架构导师正在结合当前场景、SQL 与参数拆解...</div></div>`
      : "";

    const followupHtml = tState.messages.length && remainingQuicks.length && !tState.loading
      ? `<div class="tutor-followup-bar" aria-label="继续追问建议">${remainingQuicks
          .map((q) => `<button type="button" class="tutor-followup-chip" data-tutor-quick="${escapeHtml(q)}">${escapeHtml(q)}</button>`)
          .join("")}</div>`
      : "";

    host.innerHTML = `
      <div class="tutor-backdrop" data-tutor-close="1" role="dialog" aria-modal="true" aria-label="AI 大数据实战导师助手">
        <div class="tutor-panel" data-tutor-stop="1">
          <header class="tutor-head">
            <div>
              <div class="badges" style="margin-bottom:5px;">
                <span class="badge badge-green">${fi("ai")} AI 实战老师</span>
                <span class="badge badge-neutral">${escapeHtml(tState.ctx.subtitle || "大数据上下文已挂载")}</span>
              </div>
              <h3 class="tutor-title">${escapeHtml(tState.ctx.title || "大数据生产实战答疑")}</h3>
            </div>
            <div class="sc-modal-actions">
              ${tState.messages.length || tState.lastError ? `<button type="button" class="btn btn-ghost btn-xs" data-tutor-action="clear">${fi("reset")} 清空对话</button>` : ""}
              <button type="button" class="btn btn-ghost btn-xs" data-tutor-close="1">${fi("close")} 关闭</button>
            </div>
          </header>
          ${statusBanner}
          <div id="tutorChatScroll" class="tutor-chat-scroll">${msgsHtml}${errHtml}${loadingHtml}</div>
          ${followupHtml}
          <div class="tutor-composer">
            <textarea id="tutorInput" class="tutor-textarea" rows="2" placeholder="输入报错信息、参数疑问或输入“出题考考我”（Enter 发送，Shift+Enter 换行）..." ${tState.loading ? "disabled" : ""}>${escapeHtml(tState.draft)}</textarea>
            <button type="button" class="btn btn-primary btn-sm" data-tutor-action="send" ${tState.loading ? "disabled" : ""}>${fi("play")} 提问</button>
          </div>
        </div>
      </div>`;

    const scrollEl = document.getElementById("tutorChatScroll");
    if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;
  }

  async function sendQuestion(rawText) {
    const text = String(rawText || "").trim();
    if (!text || tState.loading) return;
    const cfg = loadApiConfig();
    const callChat = getChatCaller();
    if (!isApiReady(cfg) || !callChat) {
      getCore().copyTextToClipboard(
        buildCopyablePrompt(tState.ctx, text),
        "未配置 API Key：已为你复制封装好场景上下文的大数据导师提示词，可直接粘贴到任意 AI 对话框！"
      );
      return;
    }
    const mySeq = (tState.reqSeq += 1);
    const activeCtx = tState.ctx;
    const historyPairs = tState.messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    tState.messages.push({ role: "user", content: text });
    tState.lastError = null;
    tState.draft = "";
    tState.loading = true;
    render();

    const apiMessages = [
      { role: "system", content: buildTutorInstruction(activeCtx) },
      ...historyPairs,
      { role: "user", content: text },
    ];

    try {
      const reply = await callChat(cfg, apiMessages, {
        temperature: 0.35,
        max_tokens: 2048,
      });
      if (mySeq !== tState.reqSeq) return;
      let answer = String(reply?.text ?? reply?.content ?? "").trim();
      if (!answer) throw new Error("模型未返回有效文本，请重试或切换模型。");
      if (reply?.truncated) {
        answer += "\n\n> 提示：本次回答较长已达单次输出上限，可输入“继续讲完下半部分”接着拆解。";
      }
      tState.messages.push({ role: "assistant", content: answer });
    } catch (err) {
      if (mySeq !== tState.reqSeq) return;
      if (tState.messages.length && tState.messages[tState.messages.length - 1].role === "user") {
        tState.messages.pop();
      }
      tState.draft = text;
      tState.lastError = {
        message: err?.message || "请求失败，请检查网络或 API 配置。",
        retryText: text,
      };
    } finally {
      if (mySeq === tState.reqSeq) {
        tState.loading = false;
        render();
      }
    }
  }

  function handleRootClick(e) {
    const target = e.target;
    if (target.closest?.("[data-tutor-close]") && (!target.closest?.("[data-tutor-stop]") || target.closest?.("button[data-tutor-close]"))) {
      close(false);
      return;
    }
    const quick = target.closest?.("[data-tutor-quick]");
    if (quick) {
      sendQuestion(quick.dataset.tutorQuick);
      return;
    }
    const distillBtn = target.closest?.("[data-tutor-distill]");
    if (distillBtn && tState.ctx?.scenarioId && window.ForgeScenariosLab?.openFromTutor) {
      const aIdx = Number(distillBtn.dataset.tutorDistill);
      const aiMsg = tState.messages[aIdx]?.content || "";
      let userMsg = "";
      for (let i = aIdx - 1; i >= 0; i -= 1) {
        if (tState.messages[i]?.role === "user") { userMsg = tState.messages[i].content; break; }
      }
      window.ForgeScenariosLab.openFromTutor(tState.ctx, userMsg, aiMsg, () => tState.ctx?.onNoteSaved?.());
      return;
    }
    const act = target.closest?.("[data-tutor-action]")?.dataset.tutorAction;
    if (act === "send") {
      sendQuestion(tState.draft);
    } else if (act === "retry" && tState.lastError?.retryText) {
      sendQuestion(tState.lastError.retryText);
    } else if (act === "clear") {
      tState.reqSeq += 1;
      tState.loading = false;
      tState.messages = [];
      tState.lastError = null;
      render();
    } else if (act === "open-settings") {
      window.ForgeInterview?.openSettingsModal?.();
    } else if (act === "copy-prompt") {
      getCore().copyTextToClipboard(
        buildCopyablePrompt(tState.ctx, tState.draft),
        "已复制封装好上下文与教学准则的大数据 AI 老师提示词！"
      );
    }
  }

  function open(ctx) {
    const wasOpen = tState.open;
    const nextCtx = ctx || { kind: "general", contextKey: "general", title: "大数据工程落地答疑", subtitle: "自由提问", contextText: "" };
    const nextKey = nextCtx.contextKey || `${nextCtx.kind || ""}:${nextCtx.title || ""}:${nextCtx.subtitle || ""}`;
    const prevKey = tState.ctx ? tState.ctx.contextKey || `${tState.ctx.kind || ""}:${tState.ctx.title || ""}:${tState.ctx.subtitle || ""}` : "";
    tState.open = true;
    tState.ctx = { ...nextCtx, contextKey: nextKey };
    if (nextKey !== prevKey) {
      tState.reqSeq += 1;
      tState.loading = false;
      tState.messages = [];
      tState.lastError = null;
      tState.draft = "";
    }
    render();
    if (!wasOpen) {
      window.ForgePlatform?.pushNavLayer?.("tutor");
      onLockSync?.();
    }
  }

  function close(fromPop) {
    if (window.ForgeScenariosLab?.closeModal?.(fromPop)) return true;
    if (!tState.open) return false;
    tState.open = false;
    render();
    window.ForgePlatform?.popNavLayer?.("tutor", Boolean(fromPop));
    onLockSync?.();
    return true;
  }

  function refresh() {
    if (tState.open) render();
  }

  function bindLockSync(fn) {
    onLockSync = typeof fn === "function" ? fn : null;
  }

  window.ForgeTutor = { CONFIG_KEY, open, close, refresh, bindLockSync, renderCodeAndMd, buildTutorInstruction, isOpen: () => tState.open };
})();
