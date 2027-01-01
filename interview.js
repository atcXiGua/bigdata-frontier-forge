(() => {
  const CONFIG_KEY = "bigdata_frontier_forge_interview_config_v1";
  const RECORDS_KEY = "bigdata_frontier_forge_interview_records_v1";
  const DEFAULT_TIMER_SEC = 180;
  const fi = (n, c) => (window.ForgeIcons ? window.ForgeIcons.svg(n, c) : "");
  const getRubric = () => window.ForgeInterviewRubric;
  const getPrompts = () => window.ForgeInterviewPrompts;
  const getReport = () => window.ForgeInterviewReport;

  const PRESETS = {
    deepseek: { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    siliconflow: { id: "siliconflow", label: "硅基流动 SiliconFlow", baseUrl: "https://api.siliconflow.cn/v1", model: "deepseek-ai/DeepSeek-V3" },
    openai: {
      id: "openai",
      label: "OpenAI",
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
    },
    custom: {
      id: "custom",
      label: "自定义 Compatible",
      baseUrl: "",
      model: "",
    },
  };

  const TRACK_LABELS = {
    engineering: "工程研发",
    consulting: "平台与治理架构",
    both: "工程+架构双修",
  };

  let hooks = {
    getQuestionById: () => null,
    showToast: () => {},
    onStatsChange: () => {},
    escapeHtml: defaultEscapeHtml,
    renderInlineMarkdown: defaultRenderInlineMarkdown,
  };

  let config = loadConfig();
  let records = loadRecords();

  const timerState = Object.create(null); // qid -> { remainingSec, running, deadlineTs }
  const activeIntervals = new Map(); // qid -> intervalId (legacy card timers if any)
  let studioTimerInterval = null;

  const panelState = Object.create(null); // qid -> transient live session state
  const draftTimers = new Map(); // qid -> timeoutId

  const studioState = {
    open: false,
    questionId: null,
    leftTab: "answer", // 'answer' | 'reference'
    rightTab: "live", // 'live' | 'archive'
    selectedArchiveIdx: null,
  };

  const archiveState = {
    open: false,
    filter: "all", // 'all' | 'ai' | 'self'
    selectedKey: null, // `${qid}::${attemptIndex}`
  };

  let modalActivePreset = config.preset || "deepseek";
  let modalsMounted = false;
  let globalEscBound = false;

  // ==================== Helpers ====================

  function defaultEscapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function defaultRenderInlineMarkdown(str) {
    return window.ForgeCore?.renderInlineMarkdown ? window.ForgeCore.renderInlineMarkdown(str) : defaultEscapeHtml(str);
  }
  const esc = (str) => hooks.escapeHtml(str);
  const md = (str) => hooks.renderInlineMarkdown(str);
  const richMd = (str) => (window.ForgeCore?.renderMarkdown ? window.ForgeCore.renderMarkdown(str) : md(str));

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatDateTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    if (Number.isNaN(d.getTime())) return "--";
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function formatFilenameStamp(ts) {
    const d = new Date(Number(ts) || Date.now());
    const safe = Number.isNaN(d.getTime()) ? new Date() : d;
    return `${safe.getFullYear()}${pad2(safe.getMonth() + 1)}${pad2(safe.getDate())}-${pad2(safe.getHours())}${pad2(safe.getMinutes())}`;
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) {
        return { preset: "deepseek", baseUrl: "", apiKey: "", model: "", personaId: "p8_architect", maxRounds: 2 };
      }
      const parsed = JSON.parse(raw);
      const mr = Number(parsed.maxRounds);
      return {
        preset: typeof parsed.preset === "string" ? parsed.preset : "custom",
        baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
        apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
        model: typeof parsed.model === "string" ? parsed.model : "",
        personaId: typeof parsed.personaId === "string" ? parsed.personaId : "p8_architect",
        maxRounds: mr === 1 || mr === 2 || mr === 3 ? mr : 2,
      };
    } catch {
      return { preset: "deepseek", baseUrl: "", apiKey: "", model: "", personaId: "p8_architect", maxRounds: 2 };
    }
  }

  function saveConfig(nextConfig) {
    const mr = Number(nextConfig.maxRounds ?? config.maxRounds);
    config = {
      preset: nextConfig.preset || config.preset || "custom",
      baseUrl: String(nextConfig.baseUrl ?? config.baseUrl ?? "").trim(),
      apiKey: String(nextConfig.apiKey ?? config.apiKey ?? "").trim(),
      model: String(nextConfig.model ?? config.model ?? "").trim(),
      personaId: String(nextConfig.personaId || config.personaId || "p8_architect"),
      maxRounds: mr === 1 || mr === 2 || mr === 3 ? mr : 2,
    };
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function clearConfig() {
    config = {
      preset: "deepseek",
      baseUrl: "",
      apiKey: "",
      model: "",
      personaId: config.personaId || "p8_architect",
      maxRounds: config.maxRounds || 2,
    };
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage errors
    }
  }

  function isByokConfigured() {
    return Boolean(config.baseUrl.trim() && config.apiKey.trim() && config.model.trim());
  }

  function loadRecords() {
    try {
      const raw = localStorage.getItem(RECORDS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveRecords() {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors
    }
  }

  function ensureRecord(qid) {
    if (!records[qid] || typeof records[qid] !== "object") {
      records[qid] = { draft: "", attempts: [] };
    }
    if (typeof records[qid].draft !== "string") {
      records[qid].draft = "";
    }
    if (!Array.isArray(records[qid].attempts)) {
      records[qid].attempts = [];
    }
    return records[qid];
  }

  function ensurePanelState(qid) {
    if (!panelState[qid]) {
      panelState[qid] = {
        selfEvalOpen: false,
        selfEvalAnswer: "",
        checkedIndices: new Set(),
        selfDims: { accuracy: 75, architecture: 75, tradeoff: 70, quantification: 65, communication: 75 },
        selfEvalSaved: false,
        lastSavedSelfAttemptIdx: null,
        aiLoading: false,
        aiError: null,
        aiSession: null,
      };
    }
    return panelState[qid];
  }

  function ensureTimer(qid) {
    if (!timerState[qid]) {
      timerState[qid] = {
        remainingSec: DEFAULT_TIMER_SEC,
        running: false,
        deadlineTs: null,
      };
    }
    return timerState[qid];
  }

  function getRemainingSec(qid) {
    const t = ensureTimer(qid);
    if (t.running && t.deadlineTs) {
      const rem = Math.max(0, Math.ceil((t.deadlineTs - Date.now()) / 1000));
      t.remainingSec = rem;
      if (rem <= 0) {
        t.running = false;
        t.deadlineTs = null;
      }
      return rem;
    }
    return t.remainingSec;
  }

  function formatTime(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${pad2(m)}:${pad2(s)}`;
  }

  function getScoreClass(score) {
    if (score >= 80) return "mock-score-high";
    if (score >= 60) return "mock-score-mid";
    return "mock-score-low";
  }

  function buildChatCompletionsUrl(baseUrl) {
    const clean = String(baseUrl || "").trim().replace(/\/+$/, "");
    if (!clean) return "";
    if (/\/chat\/completions$/i.test(clean)) return clean;
    return `${clean}/chat/completions`;
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        if (ok) resolve();
        else reject(new Error("execCommand copy failed"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function syncBodyScrollLock() {
    const settingsModal = document.getElementById("aiSettingsModal");
    const settingsOpen = Boolean(settingsModal && !settingsModal.classList.contains("hidden"));
    const anyOpen = studioState.open || archiveState.open || settingsOpen;
    document.body.style.overflow = anyOpen ? "hidden" : "";
  }

  function updateTopbarButton() {
    const btn = document.getElementById("aiSettingsBtn");
    if (!btn) return;
    if (isByokConfigured()) {
      btn.innerHTML = `<span class="ai-status-dot connected" aria-hidden="true"></span>${fi("ai")}<span>AI 面试官：${esc(config.model)}</span>`;
      btn.title = `当前已配置：${config.model}（点击修改或测试连接）`;
    } else {
      btn.innerHTML = `<span class="ai-status-dot" aria-hidden="true"></span>${fi("ai")}<span>AI 面试官（免 Key / 配置）</span>`;
      btn.title = "配置 AI 模拟面试官（可选 BYOK，不配置也可免 Key 自评）";
    }
  }

  function resolveQuestion(qid) {
    const found = hooks.getQuestionById(qid);
    if (found) return found;
    return {
      id: qid,
      title: `题目 ${qid}`,
      scenario: "",
      reference_answer: "",
      key_points: [],
      follow_up_questions: [],
      common_mistakes: "",
      topic: "未分类",
      difficulty: "-",
      track: "",
      source_title: "",
      source_url: "",
    };
  }

  // ==================== Public API: Open State & Stats ====================

  function isOpen(questionId) {
    return studioState.open && studioState.questionId === questionId;
  }

  function setOpen(questionId, bool) {
    if (bool) {
      openStudio(questionId);
      return true;
    }
    if (studioState.open && studioState.questionId === questionId) {
      closeStudio();
    }
    return false;
  }

  function toggleOpen(questionId) {
    if (studioState.open && studioState.questionId === questionId) {
      closeStudio();
      return false;
    }
    openStudio(questionId);
    return true;
  }

  function getQuestionSummary(questionId) {
    const rec = records[questionId];
    const attempts = rec && Array.isArray(rec.attempts) ? rec.attempts : [];
    if (!attempts.length) {
      return { attemptsCount: 0, bestScore: null, lastScore: null, lastMode: null };
    }
    let bestScore = null;
    for (const a of attempts) {
      const s = Number(a.score);
      if (Number.isFinite(s)) {
        bestScore = bestScore === null ? s : Math.max(bestScore, s);
      }
    }
    const last = attempts[attempts.length - 1];
    const lastScoreNum = Number(last.score);
    return {
      attemptsCount: attempts.length,
      bestScore,
      lastScore: Number.isFinite(lastScoreNum) ? lastScoreNum : null,
      lastMode: last.mode === "ai" ? "ai" : "self",
    };
  }

  function getStats() {
    let totalAttempts = 0;
    let attemptedQuestions = 0;
    let scoreSum = 0;
    let scoreCount = 0;

    for (const qid of Object.keys(records)) {
      const rec = records[qid];
      const attempts = rec && Array.isArray(rec.attempts) ? rec.attempts : [];
      if (attempts.length > 0) {
        attemptedQuestions += 1;
        totalAttempts += attempts.length;
        for (const a of attempts) {
          const s = Number(a.score);
          if (Number.isFinite(s)) {
            scoreSum += s;
            scoreCount += 1;
          }
        }
      }
    }

    const hasByok = isByokConfigured();
    return {
      totalAttempts,
      attemptedQuestions,
      avgScore: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : null,
      hasByok,
      modelName: hasByok ? config.model : "",
    };
  }

  // ==================== Timers ====================

  function stopStudioTimerInterval() {
    if (studioTimerInterval !== null) {
      clearInterval(studioTimerInterval);
      studioTimerInterval = null;
    }
  }

  function cleanupTimers() {
    for (const id of activeIntervals.values()) {
      clearInterval(id);
    }
    activeIntervals.clear();
    // Preserve live Studio modal timer while Studio is open during background card re-renders
    if (!studioState.open) {
      stopStudioTimerInterval();
    }
  }

  function syncStudioTimerDom(qid) {
    const root = document.getElementById("interviewStudioModal");
    if (!root || !studioState.open || studioState.questionId !== qid) return;
    const t = ensureTimer(qid);
    const rem = getRemainingSec(qid);
    const displayEl = root.querySelector(".mock-timer-display");
    const toggleBtn = root.querySelector(".mock-timer-toggle-btn");

    if (displayEl) {
      displayEl.textContent = formatTime(rem);
      displayEl.classList.toggle("is-expired", rem <= 0);
      displayEl.classList.toggle("is-warning", rem > 0 && rem <= 30);
    }
    if (toggleBtn) {
      if (t.running) {
        toggleBtn.innerHTML = `${fi("pause")} 暂停计时`;
      } else if (rem <= 0) {
        toggleBtn.textContent = "▶ 重新计时";
      } else if (rem < DEFAULT_TIMER_SEC) {
        toggleBtn.innerHTML = `${fi("play")} 继续计时`;
      } else {
        toggleBtn.innerHTML = `${fi("play")} 开始 3 分钟计时`;
      }
    }
  }

  function attachStudioTimerInterval(qid) {
    stopStudioTimerInterval();
    const t = ensureTimer(qid);
    if (!t.running) {
      syncStudioTimerDom(qid);
      return;
    }

    const tick = () => {
      if (!studioState.open || studioState.questionId !== qid) {
        stopStudioTimerInterval();
        return;
      }
      const rem = getRemainingSec(qid);
      syncStudioTimerDom(qid);
      if (rem <= 0) {
        stopStudioTimerInterval();
        hooks.showToast("3 分钟模拟作答时间到，可以提交自评或请 AI 打分");
      }
    };

    tick();
    if (ensureTimer(qid).running) {
      studioTimerInterval = setInterval(tick, 500);
    }
  }

  function pauseTimer(qid) {
    const t = ensureTimer(qid);
    if (t.running) {
      t.remainingSec = getRemainingSec(qid);
      t.running = false;
      t.deadlineTs = null;
      stopStudioTimerInterval();
      syncStudioTimerDom(qid);
    }
  }

  // ==================== Export Markdown & Offline Print/PDF ====================

  function buildReportMarkdown(question, attempt) {
    return getReport().buildReportMarkdown(question, attempt);
  }

  function exportReportMarkdown(question, attempt) {
    if (!question || !attempt) return;
    const safeQid = String(question.id || "question").replace(/[^a-zA-Z0-9_-]/g, "_");
    const stamp = formatFilenameStamp(attempt.ts);
    const filename = `bdf-interview-report-${safeQid}-${stamp}.md`;
    const content = "\uFEFF" + buildReportMarkdown(question, attempt);
    triggerDownload(filename, content, "text/markdown;charset=utf-8");
    window.ForgeAnalytics?.track?.("report_exported", { format: "md", qid: question.id });
    hooks.showToast(`已导出 Markdown 报告：${filename}`);
  }

  function buildPrintReportHtml(question, attempt) {
    return getReport().buildPrintReportHtml(question, attempt);
  }

  function printReportPdf(question, attempt) {
    if (!question || !attempt) return;
    window.ForgeAnalytics?.track?.("report_exported", { format: "pdf", qid: question.id });
    const oldFrame = document.getElementById("forgePrintFrame");
    if (oldFrame) oldFrame.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "forgePrintFrame";
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
    document.body.appendChild(iframe);

    const html = buildPrintReportHtml(question, attempt);
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) throw new Error("Print iframe unavailable");
      doc.open();
      doc.write(html);
      doc.close();
      hooks.showToast("已打开打印 / 另存 PDF 预览");
      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch {
          hooks.showToast("调用浏览器打印失败，请尝试导出 Markdown");
        }
      }, 150);
    } catch {
      iframe.remove();
      hooks.showToast("打印预览初始化失败，请改用导出 Markdown");
    }
  }

  // ==================== Grading Prompt Builder ====================

  function buildCopyGradingPrompt(question, userAnswer) {
    return getPrompts().buildCopyGradingPrompt(question, userAnswer, {
      personaId: config.personaId,
      maxRounds: config.maxRounds,
    });
  }

  // ==================== OpenAI-Compatible API Calls ====================

  function extractHttpErrorMessage(status, bodyText) {
    let detail = "";
    if (bodyText) {
      try {
        const parsed = JSON.parse(bodyText);
        detail = parsed?.error?.message || parsed?.message || parsed?.detail || "";
      } catch {
        detail = bodyText.slice(0, 180);
      }
    }
    if (status === 401 || status === 403) {
      return `鉴权失败（HTTP ${status}）：请检查 API Key 是否有效。${detail ? `详情：${detail}` : ""}`;
    }
    if (status === 404) {
      return `接口或模型未找到（HTTP 404）：请确认 Base URL（通常以 /v1 结尾）与 Model 名称正确。${detail ? `详情：${detail}` : ""}`;
    }
    if (status === 429) {
      return `请求频率受限或余额不足（HTTP 429）。${detail ? `详情：${detail}` : ""}`;
    }
    return `API 请求失败（HTTP ${status}）${detail ? `：${detail}` : ""}`;
  }

  async function callChatCompletions(cfg, messages, options = {}) {
    const endpoint = buildChatCompletionsUrl(cfg.baseUrl);
    if (!endpoint) throw new Error("请先填写有效的 Base URL。");

    const modelName = cfg.model.trim();
    const isReasoning = /(?:reasoner|deepseek-r1|\br1\b|qwq|thinking|\bo[134]\b|gpt-5|gemini-2\.5|gemini-3)/i.test(modelName);
    const useCompletionTokens = /^(?:o[134]|gpt-5)/i.test(modelName);
    const baseMax = options.max_tokens || 4096;
    const effectiveMax = isReasoning && baseMax >= 1000 ? Math.max(baseMax, 8192) : isReasoning ? Math.max(baseMax, 512) : baseMax;
    const timeoutMs = options.timeoutMs || 120000;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    const sendOnce = async (includeLimit) => {
      const payload = { model: modelName, messages };
      if (!useCompletionTokens) payload.temperature = options.temperature !== undefined ? options.temperature : 0.3;
      if (includeLimit) payload[useCompletionTokens ? "max_completion_tokens" : "max_tokens"] = effectiveMax;
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey.trim()}` },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      });
      return { resp, bodyText: await resp.text() };
    };

    try {
      let { resp, bodyText } = await sendOnce(true);
      if (resp.status === 400 && /max_(?:completion_)?tokens|temperature/i.test(bodyText)) {
        ({ resp, bodyText } = await sendOnce(false));
      }
      if (!resp.ok) throw new Error(extractHttpErrorMessage(resp.status, bodyText));

      let data;
      try { data = JSON.parse(bodyText); } catch {
        throw new Error("服务端返回了非 JSON 响应，请检查 Base URL 是否指向 OpenAI 兼容接口。");
      }

      const choice = data?.choices?.[0];
      const rawContent = choice?.message?.content;
      const textParts = Array.isArray(rawContent)
        ? rawContent.map((p) => (typeof p === "string" ? p : p?.text || "")).join("")
        : typeof rawContent === "string" ? rawContent : "";
      const cleaned = textParts.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      const truncated = choice?.finish_reason === "length";
      if (!cleaned) {
        const hasReasoning = Boolean(choice?.message?.reasoning_content || /<think>/i.test(textParts));
        throw new Error(
          hasReasoning && truncated
            ? "模型思考过程消耗了全部输出额度导致正文被截断，请重试或换用常规对话模型。"
            : "模型未返回有效文本内容，请重试或检查模型配置。"
        );
      }
      return { text: cleaned, truncated };
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error(`请求超时（>${Math.round(timeoutMs / 1000)} 秒），请检查网络或更换响应更快的模型。`);
      }
      if (err instanceof TypeError) {
        throw new Error(
          "网络请求被拦截或连接失败（常见原因：目标 API 未开启浏览器 CORS 跨域、Base URL 错误或网络不可达）。可改用支持 CORS 的兼容端点，或使用「免 Key 自评 / 复制批改 Prompt」。"
        );
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // ==================== Compact Card Strip (No Page Bloat) ====================

  function renderCardStripHtml(question) {
    if (!question || !question.id) return "";
    const summary = getQuestionSummary(question.id);
    if (!summary.attemptsCount) return "";
    const modeLabel = summary.lastMode === "ai" ? "AI 多维评估" : "多维自评";
    return `
      <div class="mock-history-strip" data-strip-qid="${esc(question.id)}">
        <span>${fi("overview")} 历史模拟 <strong>${summary.attemptsCount}</strong> 次 · 最高 <strong>${summary.bestScore ?? "--"}</strong> 分 · 最近 <strong>${summary.lastScore ?? "--"}</strong> 分（${modeLabel}）</span>
        <button type="button" class="btn btn-ghost btn-xs open-question-archive-btn" data-qid="${esc(question.id)}">${fi("archive")} 查看本题归档</button>
      </div>`;
  }

  function renderPanelHtml(question) {
    return renderCardStripHtml(question);
  }

  function bindCard(cardEl, question) {
    if (!cardEl || !question) return;
    const btn = cardEl.querySelector(".open-question-archive-btn");
    if (btn && !btn._forgeBound) {
      btn._forgeBound = true;
      btn.addEventListener("click", () => {
        openStudio(question.id, { initialTab: "archive" });
      });
    }
  }

  // ==================== Shared Report Detail Renderer ====================

  function renderAttemptReportBodyHtml(question, attempt) {
    return getReport().renderAttemptReportBodyHtml(question, attempt, { esc, md });
  }

  // ==================== Studio Modal (#interviewStudioModal) ====================

  function openStudio(questionId, options = {}) {
    if (!modalsMounted) mountAllModals();
    const question = hooks.getQuestionById(questionId);
    if (!question) {
      hooks.showToast("未找到对应题目");
      return;
    }
    if (question.locked) {
      window.ForgeVault?.openModal?.({ item: question, onUnlock: () => openStudio(questionId, options) });
      return;
    }

    const rec = ensureRecord(questionId);
    window.ForgeAnalytics?.track?.("mock_interview_start", {
      qid: questionId,
      track: question.track || "both",
      mode: isByokConfigured() ? "byok" : "no_key",
    });
    studioState.open = true;
    studioState.questionId = questionId;
    studioState.leftTab = "answer";
    studioState.rightTab = options.initialTab === "archive" ? "archive" : "live";

    if (studioState.rightTab === "archive") {
      if (
        typeof options.attemptIndex === "number" &&
        options.attemptIndex >= 0 &&
        options.attemptIndex < rec.attempts.length
      ) {
        studioState.selectedArchiveIdx = options.attemptIndex;
      } else {
        studioState.selectedArchiveIdx = rec.attempts.length ? rec.attempts.length - 1 : null;
      }
    }

    const modal = document.getElementById("interviewStudioModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    renderStudioFull();
    syncBodyScrollLock();
    window.ForgePlatform?.pushNavLayer?.("studio");
  }

  function closeStudio(fromPop) {
    if (!studioState.open) return;
    studioState.open = false;
    stopStudioTimerInterval();
    const modal = document.getElementById("interviewStudioModal");
    if (modal) modal.classList.add("hidden");
    syncBodyScrollLock();
    window.ForgePlatform?.popNavLayer?.("studio", fromPop);
  }

  function closeTopModal(fromPop) {
    const settingsModal = document.getElementById("aiSettingsModal");
    if (settingsModal && !settingsModal.classList.contains("hidden")) {
      closeSettingsModal();
      return true;
    }
    const archiveModal = document.getElementById("archiveModal");
    if (archiveModal && !archiveModal.classList.contains("hidden")) {
      closeArchiveModal();
      return true;
    }
    if (studioState.open) {
      closeStudio(fromPop);
      return true;
    }
    return false;
  }

  function renderStudioHeaderHtml(question) {
    const summary = getQuestionSummary(question.id);
    const byok = isByokConfigured();
    const trackLabel = TRACK_LABELS[question.track] || question.track || "";
    const scorePill =
      summary.attemptsCount > 0
        ? `<span class="badge badge-score">最高 ${summary.bestScore ?? "--"} 分 · ${summary.attemptsCount} 次</span>`
        : "";

    return `
      <div class="studio-header-main">
        <h2 id="studioModalTitle" style="margin: 0; font-size: 1.05rem; line-height: 1.35;">${fi("interview")} ${esc(question.title)}</h2>
        <div class="badges" style="margin-top: 5px;">
          <span class="badge">${esc(question.topic || "")}</span>
          ${question.difficulty ? `<span class="badge badge-neutral">${esc(question.difficulty)}</span>` : ""}
          ${trackLabel ? `<span class="badge badge-neutral">${esc(trackLabel)}</span>` : ""}
          ${scorePill}
        </div>
      </div>
      <div class="studio-header-actions">
        <button type="button" class="mock-mode-pill ${byok ? "is-byok" : ""} studio-config-btn" title="配置 AI 面试官（可选 BYOK）">
          ${byok ? `${fi("ai")} ${esc(config.model)}` : `${fi("note")} 免 Key 模式 · 配置 AI`}
        </button>
        <button type="button" class="btn btn-ghost btn-xs studio-open-global-archive-btn" title="查看全部题目归档">${fi("archive")} 全部档案</button>
        <button type="button" class="btn btn-ghost btn-xs studio-close-btn" aria-label="关闭演练室">${fi("close")} 关闭</button>
      </div>`;
  }

  function renderAnswerSignalStripHtml(question, text) {
    const rubric = getRubric();
    if (!rubric) return "";
    const sig = rubric.analyzeAnswerSignals(question, text);
    const pill = (ok, label) => `<span class="signal-pill ${ok ? "is-hit" : ""}">${ok ? fi("check") : "○"} ${esc(label)}</span>`;
    return `
      <div class="mock-signal-strip" title="离线实时客观信号预检（免 Key）">
        <span class="signal-title">客观预检</span>
        ${pill(sig.kpHits > 0, `采分信号 ${sig.kpHits}/${sig.kpTotal}`)}
        ${pill(sig.hasMetrics, "量化指标")}
        ${pill(sig.hasTradeoff, "权衡取舍")}
        ${pill(sig.hasFault, "容灾兜底")}
        ${pill(sig.hasStructure, "分层结构")}
      </div>`;
  }

  function renderStudioLeftHtml(question) {
    const qid = question.id;
    const rec = ensureRecord(qid);
    const ps = ensurePanelState(qid);
    const rem = getRemainingSec(qid);
    const t = ensureTimer(qid);
    const rubric = getRubric();
    const personas = rubric ? Object.values(rubric.PERSONAS) : [];
    const depths = rubric ? rubric.DEPTH_PRESETS : [];
    const activePersona = rubric ? rubric.getPersona(config.personaId) : null;
    const activeRounds = rubric ? rubric.normalizeMaxRounds(config.maxRounds) : 2;

    const timerCls = [
      "mock-timer-display",
      rem <= 0 ? "is-expired" : rem <= 30 ? "is-warning" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const timerBtnText = t.running
      ? `${fi("pause")} 暂停计时`
      : rem <= 0
        ? "▶ 重新计时"
        : rem < DEFAULT_TIMER_SEC
          ? `${fi("play")} 继续计时`
          : `${fi("play")} 开始 3 分钟计时`;

    const personaOptions = personas
      .map((p) => `<option value="${esc(p.id)}" ${p.id === config.personaId ? "selected" : ""}>${esc(p.label)}（${esc(p.badge)}）</option>`)
      .join("");
    const depthPills = depths
      .map(
        (d) =>
          `<button type="button" class="depth-pill-btn ${d.rounds === activeRounds ? "active" : ""}" data-depth-rounds="${d.rounds}" title="${esc(d.desc)}">${esc(d.label)}</button>`
      )
      .join("");

    const bodyHtml =
      studioState.leftTab === "reference"
        ? `
          <div class="section-block" style="margin-top: 0;">
            <div class="section-heading">参考高分回答</div>
            <div class="section-text">${richMd(question.reference_answer || "（无）")}</div>
          </div>
          <div class="section-block">
            <div class="section-heading">核心采分点</div>
            <ul class="bullet-list">${(question.key_points || []).map((pt) => `<li>${md(pt)}</li>`).join("")}</ul>
          </div>
          <div class="section-block">
            <div class="section-heading">面试官 / 客户连环追问</div>
            <ul class="bullet-list">${(question.follow_up_questions || []).map((fq) => `<li>${md(fq)}</li>`).join("")}</ul>
          </div>
          <div class="section-block">
            <div class="section-heading">常见踩坑答法</div>
            <div class="section-text">${richMd(question.common_mistakes || "（无）")}</div>
          </div>
          ${
            question.source_url
              ? `<div class="evidence-box">
                   ${question.evidence_quote ? `<strong>原文溯源：</strong>${md(question.evidence_quote)}<br/>` : ""}
                   来源：${window.ForgePrimer ? window.ForgePrimer.renderSourceLink(question) : `<a href="${esc(question.source_url)}" target="_blank" rel="noopener noreferrer">${esc(question.source_title || question.source_url)} ↗</a>`}
                 </div>`
              : ""
          }`
        : `
          <div class="studio-scenario">
            <div class="section-heading">实战 / 面试场景</div>
            <div class="section-text">${richMd(question.scenario || "")}</div>
          </div>

          <div class="studio-config-bar">
            <div class="studio-config-field">
              <label for="studioPersonaSelect">${fi("ai")} 面试官风格</label>
              <select id="studioPersonaSelect" class="studio-persona-select">${personaOptions}</select>
            </div>
            <div class="studio-config-field">
              <label>${fi("repeat")} 追问深度</label>
              <div class="depth-pills-group">${depthPills}</div>
            </div>
            ${activePersona ? `<div class="studio-persona-hint">${esc(activePersona.styleHint)}</div>` : ""}
          </div>

          <div class="mock-timer-bar">
            <div style="display: flex; align-items: center; gap: 10px;">
              <span class="stat-sub">${fi("timer")} 3 分钟计时</span>
              <span class="${timerCls}">${formatTime(rem)}</span>
            </div>
            <div class="mock-timer-actions">
              <button type="button" class="btn btn-ghost btn-xs mock-timer-toggle-btn">${timerBtnText}</button>
              <button type="button" class="btn btn-ghost btn-xs mock-timer-reset-btn">↺ 重置</button>
            </div>
          </div>

          <textarea
            class="mock-textarea mock-answer-input"
            rows="5"
            placeholder="建议按大厂高分结构作答：1) 核心结论与架构链路 -> 2) 底层原理与备选方案权衡 -> 3) 量化 SLA/规模指标与容灾兜底（草稿实时本地保存）..."
          >${esc(rec.draft)}</textarea>

          <div class="mock-signal-host">${renderAnswerSignalStripHtml(question, rec.draft)}</div>

          <div class="mock-editor-meta">
            <span class="mock-char-count">已输入 ${rec.draft.length} 字</span>
            <span class="mock-draft-status">${rec.draft ? "草稿已自动保存" : "免 Key 多维自评 / 可选 BYOK 直连"}</span>
          </div>

          <div class="mock-actions-row">
            <button type="button" class="btn btn-primary btn-sm mock-self-eval-btn">${fi("note")} 5 维采分点自评</button>
            <button type="button" class="btn btn-sm mock-ai-grade-btn" ${ps.aiLoading ? "disabled" : ""}>
              ${ps.aiLoading ? `${fi("timer")} AI 多维批改中...` : `${fi("ai")} AI 多轮打分与追问`}
            </button>
            <button type="button" class="btn btn-ghost btn-sm mock-copy-prompt-btn">${fi("copy")} 复制多轮严苛 Prompt</button>
          </div>`;

    return `
      <div class="studio-tabs">
        <button type="button" class="studio-tab-btn studio-left-tab ${studioState.leftTab === "answer" ? "active" : ""}" data-left-tab="answer">${fi("note")} 题目与作答</button>
        <button type="button" class="studio-tab-btn studio-left-tab ${studioState.leftTab === "reference" ? "active" : ""}" data-left-tab="reference">${fi("eye")} 参考高分解析</button>
      </div>
      <div class="studio-pane-scroll">${bodyHtml}</div>`;
  }

  function computeSelfEvalComposite(question, ps) {
    const rubric = getRubric();
    const keyPoints = Array.isArray(question.key_points) ? question.key_points : [];
    const checkedCount = Array.from(ps.checkedIndices).filter((i) => i >= 0 && i < keyPoints.length).length;
    const kpScore = keyPoints.length ? Math.round((checkedCount / keyPoints.length) * 100) : 70;
    const selfDimensions = {};
    (rubric ? rubric.DIMENSIONS : []).forEach((d) => {
      const val = ps.selfDims && Number.isFinite(Number(ps.selfDims[d.id])) ? Number(ps.selfDims[d.id]) : 70;
      selfDimensions[d.id] = { score: val, evidence: "候选人客观自检打分" };
    });
    const dimScore = rubric ? rubric.computeWeightedDimensionScore(selfDimensions) : kpScore;
    const score = keyPoints.length ? Math.round(kpScore * 0.6 + dimScore * 0.4) : dimScore;
    return { score, kpScore, dimScore, checkedCount, keyPointsCount: keyPoints.length, selfDimensions };
  }

  function renderStudioRightHtml(question) {
    const qid = question.id;
    const rec = ensureRecord(qid);
    const ps = ensurePanelState(qid);
    const attemptsCount = rec.attempts.length;
    const rubric = getRubric();
    const report = getReport();

    const tabsHtml = `
      <div class="studio-tabs">
        <button type="button" class="studio-tab-btn studio-right-tab ${studioState.rightTab === "live" ? "active" : ""}" data-right-tab="live">${fi("message")} 多维评分与追问</button>
        <button type="button" class="studio-tab-btn studio-right-tab ${studioState.rightTab === "archive" ? "active" : ""}" data-right-tab="archive">${fi("archive")} 本题归档 (${attemptsCount})</button>
      </div>`;

    if (studioState.rightTab === "archive") {
      return `${tabsHtml}<div class="studio-pane-scroll">${renderQuestionArchiveTabHtml(question, rec)}</div>`;
    }

    const scrollParts = [];

    if (!ps.selfEvalOpen && !ps.aiLoading && !ps.aiError && !ps.aiSession) {
      const dimBadges = (rubric ? rubric.DIMENSIONS : [])
        .map((d) => `<span class="rubric-weight-pill"><strong>${esc(d.label)}</strong> ${Math.round(d.weight * 100)}%</span>`)
        .join("");
      scrollParts.push(`
        <div class="studio-empty-guide">
          <div style="margin-bottom: 8px;">${fi("radar", "fi-xl")}</div>
          <h3 style="margin: 0 0 8px; font-size: 1rem;">5 维客观评分 · 多轮深度追问演练室</h3>
          <p class="stat-sub" style="margin: 0 0 10px; line-height: 1.6;">
            按国内一线大厂真实面试标尺（防注水锚点 + 固定加权公式）逐轮评估，结束后自动生成综合评分与定级报告：
          </p>
          <div class="rubric-weight-bar">${dimBadges}</div>
          <ul class="bullet-list" style="text-align: left; font-size: 0.84rem; color: var(--text-muted); margin-top: 10px;">
            <li><strong>每轮独立评分 + 反馈</strong>：首轮及每轮追问均输出独立得分、分差 Delta、亮点/缺口与高分表达示范。</li>
            <li><strong>终轮加权综合评估</strong>：自动合成综合总分、5 维能力雷达、Hire 定级参考与 7 天提分清单。</li>
            <li><strong>免 Key 同样可用</strong>：支持实时客观信号预检、5 维结构化自评、复制升级版多轮 Prompt 与下方完整 Demo。</li>
          </ul>
          <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 14px;">
            <button type="button" class="btn btn-primary btn-sm mock-load-demo-btn">${fi("bolt")} 体验完整多轮评分 + 终评 Demo</button>
            ${
              attemptsCount > 0
                ? `<button type="button" class="btn btn-ghost btn-sm studio-jump-archive-btn">${fi("archive")} 查看本题 ${attemptsCount} 条归档</button>`
                : ""
            }
          </div>
        </div>`);
    }

    // Mode A: 5-Dim + Key-Point Self-Eval
    if (ps.selfEvalOpen) {
      const keyPoints = Array.isArray(question.key_points) ? question.key_points : [];
      const selfRes = computeSelfEvalComposite(question, ps);
      const scoreCls = getScoreClass(selfRes.score);
      const dec = rubric ? rubric.mapHireDecision(selfRes.score) : { short: "自评", cls: "hire-border" };

      const rubricHtml = keyPoints.length
        ? keyPoints
            .map((pt, idx) => {
              const isChecked = ps.checkedIndices.has(idx);
              return `
                <label class="mock-rubric-item ${isChecked ? "is-checked" : ""}" data-rubric-idx="${idx}">
                  <input type="checkbox" class="mock-rubric-check" data-rubric-idx="${idx}" ${isChecked ? "checked" : ""} />
                  <span>${md(pt)}</span>
                </label>`;
            })
            .join("")
        : `<div class="stat-sub">本题暂无预设采分点，可直接调整下方 5 维工程自检滑块。</div>`;

      const slidersHtml = (rubric ? rubric.DIMENSIONS : [])
        .map((dim) => {
          const val = ps.selfDims[dim.id] ?? 70;
          return `
            <div class="self-dim-slider-row">
              <div class="self-dim-head">
                <span><strong>${esc(dim.label)}</strong> <span class="stat-sub">(${Math.round(dim.weight * 100)}%)</span></span>
                <span class="self-dim-val" data-self-dim-val="${esc(dim.id)}">${val} 分</span>
              </div>
              <input type="range" min="0" max="100" step="5" value="${val}" class="self-dim-range" data-self-dim="${esc(dim.id)}" />
            </div>`;
        })
        .join("");

      const savedSelfAttempt =
        ps.selfEvalSaved && ps.lastSavedSelfAttemptIdx !== null && rec.attempts[ps.lastSavedSelfAttemptIdx]
          ? rec.attempts[ps.lastSavedSelfAttemptIdx]
          : null;

      scrollParts.push(`
        <div class="mock-eval-col" style="margin-bottom: 12px;">
          <div class="section-heading">1. 核心采分点核对（占 60% · 命中 ${selfRes.checkedCount}/${keyPoints.length}）</div>
          <div class="mock-rubric-list">${rubricHtml}</div>

          <div class="section-heading" style="margin-top: 12px;">2. 5 维工程深度自检（占 40% · 客观防注水）</div>
          <div class="rubric-radar-layout self-radar-box">
            <div class="rubric-radar-wrap self-radar-svg-host">${report ? report.renderDimensionRadarSvg(selfRes.selfDimensions, { size: 190 }) : ""}</div>
            <div class="self-dim-sliders">${slidersHtml}</div>
          </div>

          <div class="mock-score-banner">
            <div>
              <span class="stat-sub">综合自评：</span>
              <span class="mock-score-num self-total-score ${scoreCls}">${selfRes.score}</span>
              <span class="stat-sub">/ 100</span>
              <span class="hire-decision-badge ${esc(dec.cls)}" style="margin-left: 6px;">${esc(dec.short)}</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm mock-save-self-btn" ${ps.selfEvalSaved ? "disabled" : ""}>
              ${ps.selfEvalSaved ? `${fi("checkCircle", "fi-ok")} 已归档本次自评` : `${fi("save")} 保存 5 维自评档案`}
            </button>
          </div>
          ${
            savedSelfAttempt
              ? `<div class="studio-report-actions" style="margin-top: 10px;">
                   <button type="button" class="btn btn-ghost btn-xs studio-export-md-btn" data-attempt-idx="${ps.lastSavedSelfAttemptIdx}">${fi("exportIcon")} 导出 Markdown (.md)</button>
                   <button type="button" class="btn btn-ghost btn-xs studio-print-pdf-btn" data-attempt-idx="${ps.lastSavedSelfAttemptIdx}">${fi("print")} 打印 / 另存 PDF</button>
                 </div>`
              : ""
          }
        </div>`);
    }

    // Mode B: AI Loading / Error / Session
    if (ps.aiLoading) {
      const pLabel = rubric ? rubric.getPersona(config.personaId).label : "AI 面试官";
      scrollParts.push(`<div class="mock-loading">${fi("ai")} ${esc(pLabel)} 正在按 5 维客观量表严格批改并生成首轮追问，请稍候...</div>`);
    }

    if (ps.aiError) {
      scrollParts.push(`
        <div class="mock-error-box">
          <div><strong>${fi("alert", "fi-err")} AI 批改失败：</strong>${esc(ps.aiError)}</div>
          <div style="margin-top: 8px; display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn btn-ghost btn-xs mock-open-settings-inline-btn">${fi("wrench")} 检查 AI 配置</button>
            <button type="button" class="btn btn-ghost btn-xs mock-load-demo-btn">${fi("bolt")} 查看演示样本</button>
          </div>
        </div>`);
    }

    let stickyReplyBarHtml = "";
    if (ps.aiSession && ps.aiSession.feedback) {
      const session = ps.aiSession;
      const fb = session.feedback;
      const maxRounds = rubric ? rubric.normalizeMaxRounds(session.maxRounds || config.maxRounds) : 2;
      const scoreCls = getScoreClass(fb.score);
      const hitItems = fb.hit_points && fb.hit_points.length
        ? fb.hit_points.map((x) => `<li>${md(x)}</li>`).join("")
        : `<li>暂未明确命中核心采分点，建议补充架构细节与量化指标。</li>`;
      const missItems = fb.missed_points && fb.missed_points.length
        ? fb.missed_points.map((x) => `<li>${md(x)}</li>`).join("")
        : `<li>核心采分点基本覆盖。</li>`;

      const redFlagsHtml = fb.red_flags && fb.red_flags.length
        ? `<div class="mock-redflag-strip">${fi("alert", "fi-err")} <strong>红线警示：</strong>${fb.red_flags.map((r) => esc(r)).join("；")}</div>`
        : "";
      const examplesHtml = fb.improvement_examples && fb.improvement_examples.length
        ? `<div class="section-block"><div class="section-heading">${fi("bulb")} 高分表达示范</div><ul class="bullet-list">${fb.improvement_examples.map((ex) => `<li>${md(ex)}</li>`).join("")}</ul></div>`
        : "";

      if (session.comprehensive && report) {
        scrollParts.push(report.renderFinalAssessmentCardHtml(session.comprehensive, { esc, md }));
      }

      const actionsRowHtml = session.isDemo
        ? `<div class="studio-report-actions" style="margin-bottom: 10px;">
             <button type="button" class="btn btn-primary btn-xs mock-exit-demo-btn">${fi("close")} 退出 Demo · 开始真实演练</button>
             <button type="button" class="btn btn-ghost btn-xs mock-open-settings-inline-btn">${fi("wrench")} 配置 AI Key</button>
           </div>`
        : `<div class="studio-report-actions" style="margin-bottom: 10px;">
             <button type="button" class="btn btn-ghost btn-xs studio-export-md-btn" data-attempt-idx="${session.attemptIndex}">${fi("exportIcon")} 导出 Markdown (.md)</button>
             <button type="button" class="btn btn-ghost btn-xs studio-print-pdf-btn" data-attempt-idx="${session.attemptIndex}">${fi("print")} 打印 / 另存 PDF</button>
             <span class="stat-sub" style="margin-left: auto;">${fi("checkCircle", "fi-ok")} 已自动归档</span>
           </div>`;

      const initialDimsHtml =
        !session.comprehensive && fb.dimensions && report
          ? `<div class="section-block"><div class="section-heading">${fi("radar")} 首轮 5 维客观评分</div>${report.renderDimensionsBreakdownHtml(fb.dimensions, { esc, md }, { withRadar: true })}</div>`
          : "";

      const threadHtml = report ? report.renderFollowUpThreadHtml(session.followUps || [], { esc, md }) : "";

      scrollParts.push(`
        <div class="mock-ai-box" style="margin-top: 0;">
          <div class="mock-ai-header">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <span class="mock-score-num ${scoreCls}">首轮 ${fb.score} 分</span>
              <span class="mock-ai-verdict">${esc(fb.verdict)}</span>
            </div>
            <span class="badge badge-neutral">${fi("ai")} ${esc(session.modelLabel || config.model || "AI 面试官")}</span>
          </div>
          ${actionsRowHtml}
          ${redFlagsHtml}
          ${initialDimsHtml}
          <div class="mock-ai-lists">
            <div class="mock-ai-hit">
              <div class="section-heading">${fi("checkCircle", "fi-ok")} 首轮命中采分点</div>
              <ul class="bullet-list">${hitItems}</ul>
            </div>
            <div class="mock-ai-miss">
              <div class="section-heading">${fi("alert", "fi-warn")} 首轮遗漏 / 薄弱点</div>
              <ul class="bullet-list">${missItems}</ul>
            </div>
          </div>
          <div class="section-block">
            <div class="section-heading">${fi("bulb")} 首轮面试官点评</div>
            <div class="section-text">${richMd(fb.feedback)}</div>
          </div>
          ${examplesHtml}
          <div class="mock-followup-thread">
            <div class="section-heading">${fi("message")} 逐轮深挖追问与独立评分（共 ${maxRounds} 轮）</div>
            ${threadHtml}
            ${session.followUpLoading ? `<div class="mock-loading">${fi("ai")} 面试官正在对本轮回应进行 5 维打分并生成反馈...</div>` : ""}
            ${session.followUpError ? `<div class="mock-error-box">${fi("alert", "fi-err")} ${esc(session.followUpError)}</div>` : ""}
            ${session.finished && !session.isDemo ? `<div class="stat-sub" style="margin-top: 8px;">${fi("checkCircle", "fi-ok")} 整场模拟面试已完成，上方已生成最终综合评分报告并自动归档。</div>` : ""}
          </div>
        </div>`);

      if (!session.finished) {
        const nextRoundNum = Math.min(session.completedRounds + 1, maxRounds);
        stickyReplyBarHtml = `
          <div class="studio-reply-bar">
            <form class="mock-followup-form">
              <textarea
                class="mock-textarea mock-followup-input"
                rows="2"
                placeholder="回应第 ${nextRoundNum}/${maxRounds} 轮追问（每轮独立打分+反馈，Ctrl+Enter 发送）..."
                ${session.followUpLoading ? "disabled" : ""}
              >${esc(session.followUpDraft || "")}</textarea>
              <div class="studio-reply-actions">
                <button type="submit" class="btn btn-primary btn-sm mock-followup-submit-btn" ${session.followUpLoading ? "disabled" : ""}>
                  ${nextRoundNum >= maxRounds ? `${fi("exportIcon")} 发送终轮并生成综合评分` : `${fi("exportIcon")} 发送（第 ${nextRoundNum}/${maxRounds} 轮）`}
                </button>
                <button type="button" class="btn btn-ghost btn-xs mock-early-conclude-btn" ${session.followUpLoading ? "disabled" : ""} title="基于当前所有已答轮次立即结算综合评分与定级报告">
                  ${fi("checkCircle")} 提前结算终评
                </button>
              </div>
            </form>
          </div>`;
      }
    }

    return `
      ${tabsHtml}
      <div class="studio-chat-scroll">${scrollParts.join("")}</div>
      ${stickyReplyBarHtml}`;
  }

  function renderQuestionArchiveTabHtml(question, rec) {
    const attempts = rec.attempts || [];
    if (!attempts.length) {
      return `
        <div class="studio-empty-guide">
          <div style="margin-bottom: 8px;">${fi("archive", "fi-xl")}</div>
          <p class="stat-sub" style="margin: 0;">本题暂无归档记录。完成一次「采分点自评」或「AI 面试官打分」后将自动归档到这里。</p>
        </div>`;
    }

    if (
      studioState.selectedArchiveIdx === null ||
      studioState.selectedArchiveIdx < 0 ||
      studioState.selectedArchiveIdx >= attempts.length
    ) {
      studioState.selectedArchiveIdx = attempts.length - 1;
    }

    // List newest first
    const itemsHtml = attempts
      .map((a, idx) => ({ a, idx }))
      .reverse()
      .map(({ a, idx }) => {
        const active = idx === studioState.selectedArchiveIdx;
        const modeBadge = a.mode === "ai" ? "AI" : "自评";
        const qaCount = Array.isArray(a.followUps) ? a.followUps.length : 0;
        const scoreCls = getScoreClass(Number(a.score) || 0);
        return `
          <button type="button" class="archive-item ${active ? "active" : ""}" data-q-archive-idx="${idx}">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; width: 100%;">
              <span><strong>${modeBadge}</strong> · ${esc(formatDateTime(a.ts))}</span>
              <span class="mock-score-num ${scoreCls}" style="font-size: 0.95rem;">${a.score ?? "--"} 分</span>
            </div>
            <div class="stat-sub" style="text-align: left; margin-top: 3px;">
              ${qaCount ? `含 ${qaCount} 条连环追问对话` : "首轮作答与评分记录"}
            </div>
          </button>`;
      })
      .join("");

    const selectedAttempt = attempts[studioState.selectedArchiveIdx];
    return `
      <div class="archive-list" style="max-height: 190px; margin-bottom: 12px;">${itemsHtml}</div>
      <div class="archive-detail" style="padding: 12px; border: 1px solid var(--border); border-radius: 10px;">
        <div class="studio-report-actions" style="margin-bottom: 8px;">
          <button type="button" class="btn btn-ghost btn-xs studio-export-md-btn" data-attempt-idx="${studioState.selectedArchiveIdx}">${fi("exportIcon")} 导出 Markdown (.md)</button>
          <button type="button" class="btn btn-ghost btn-xs studio-print-pdf-btn" data-attempt-idx="${studioState.selectedArchiveIdx}">${fi("print")} 打印 / 另存 PDF</button>
          <button type="button" class="btn btn-ghost btn-xs studio-delete-attempt-btn" data-attempt-idx="${studioState.selectedArchiveIdx}" style="margin-left: auto; color: var(--red);">${fi("trash")} 删除此记录</button>
        </div>
        ${renderAttemptReportBodyHtml(question, selectedAttempt)}
      </div>`;
  }

  function renderStudioFull() {
    const modal = document.getElementById("interviewStudioModal");
    if (!modal || !studioState.open || !studioState.questionId) return;
    const question = resolveQuestion(studioState.questionId);

    const headerEl = modal.querySelector(".studio-header");
    const leftEl = modal.querySelector(".studio-left");
    const rightEl = modal.querySelector(".studio-right");

    if (headerEl) {
      headerEl.innerHTML = renderStudioHeaderHtml(question);
      bindStudioHeaderEvents(headerEl, question);
    }
    if (leftEl) {
      leftEl.innerHTML = renderStudioLeftHtml(question);
      bindStudioLeftEvents(leftEl, question);
    }
    if (rightEl) {
      rightEl.innerHTML = renderStudioRightHtml(question);
      bindStudioRightEvents(rightEl, question);
    }

    attachStudioTimerInterval(question.id);
  }

  function refreshStudioHeader() {
    const modal = document.getElementById("interviewStudioModal");
    if (!modal || !studioState.open || !studioState.questionId) return;
    const question = resolveQuestion(studioState.questionId);
    const headerEl = modal.querySelector(".studio-header");
    if (headerEl) {
      headerEl.innerHTML = renderStudioHeaderHtml(question);
      bindStudioHeaderEvents(headerEl, question);
    }
  }

  function refreshStudioLeft() {
    const modal = document.getElementById("interviewStudioModal");
    if (!modal || !studioState.open || !studioState.questionId) return;
    const question = resolveQuestion(studioState.questionId);
    const leftEl = modal.querySelector(".studio-left");
    if (leftEl) {
      leftEl.innerHTML = renderStudioLeftHtml(question);
      bindStudioLeftEvents(leftEl, question);
    }
    attachStudioTimerInterval(question.id);
  }

  function refreshStudioRight(options = {}) {
    const modal = document.getElementById("interviewStudioModal");
    if (!modal || !studioState.open || !studioState.questionId) return;
    const question = resolveQuestion(studioState.questionId);
    const rightEl = modal.querySelector(".studio-right");
    if (!rightEl) return;

    rightEl.innerHTML = renderStudioRightHtml(question);
    bindStudioRightEvents(rightEl, question);

    if (options.scrollToBottom) {
      const chatScroll = rightEl.querySelector(".studio-chat-scroll");
      if (chatScroll) {
        chatScroll.scrollTop = chatScroll.scrollHeight;
      }
    }
  }

  function syncStudioAiButtonState(qid) {
    const modal = document.getElementById("interviewStudioModal");
    if (!modal || !studioState.open || studioState.questionId !== qid) return;
    const ps = ensurePanelState(qid);
    const btn = modal.querySelector(".mock-ai-grade-btn");
    if (btn) {
      btn.disabled = Boolean(ps.aiLoading);
      btn.innerHTML = ps.aiLoading ? `${fi("timer")} AI 批改中...` : `${fi("ai")} AI 面试官打分并追问`;
    }
  }

  function bindStudioHeaderEvents(headerEl) {
    headerEl.querySelector(".studio-config-btn")?.addEventListener("click", () => {
      openSettingsModal();
    });
    headerEl.querySelector(".studio-open-global-archive-btn")?.addEventListener("click", () => {
      openArchiveModal();
    });
    headerEl.querySelector(".studio-close-btn")?.addEventListener("click", closeStudio);
  }

  function bindStudioLeftEvents(leftEl, question) {
    const qid = question.id;
    const rec = ensureRecord(qid);
    const ps = ensurePanelState(qid);

    leftEl.querySelectorAll(".studio-left-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        studioState.leftTab = btn.dataset.leftTab || "answer";
        refreshStudioLeft();
      });
    });

    // Persona & follow-up depth selectors
    leftEl.querySelector(".studio-persona-select")?.addEventListener("change", (e) => {
      const nextPersona = e.target.value || "p8_architect";
      saveConfig({ ...config, personaId: nextPersona });
      const hintEl = leftEl.querySelector(".studio-persona-hint");
      const p = getRubric()?.getPersona?.(nextPersona);
      if (hintEl && p) hintEl.textContent = p.styleHint;
      hooks.showToast(`已切换面试官：${p ? p.label : nextPersona}`);
    });

    leftEl.querySelectorAll(".depth-pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rounds = Number(btn.dataset.depthRounds) || 2;
        saveConfig({ ...config, maxRounds: rounds });
        leftEl.querySelectorAll(".depth-pill-btn").forEach((b) => b.classList.toggle("active", b === btn));
        hooks.showToast(`追问深度已设为 ${rounds} 轮（首轮 + ${rounds} 轮追问 + 综合终评）`);
      });
    });

    // Timer controls
    leftEl.querySelector(".mock-timer-toggle-btn")?.addEventListener("click", () => {
      const t = ensureTimer(qid);
      if (t.running) {
        pauseTimer(qid);
      } else {
        const currentRem = getRemainingSec(qid);
        const startSec = currentRem <= 0 ? DEFAULT_TIMER_SEC : currentRem;
        t.remainingSec = startSec;
        t.running = true;
        t.deadlineTs = Date.now() + startSec * 1000;
        attachStudioTimerInterval(qid);
      }
    });

    leftEl.querySelector(".mock-timer-reset-btn")?.addEventListener("click", () => {
      const t = ensureTimer(qid);
      stopStudioTimerInterval();
      t.running = false;
      t.deadlineTs = null;
      t.remainingSec = DEFAULT_TIMER_SEC;
      syncStudioTimerDom(qid);
    });

    // Answer textarea
    const textarea = leftEl.querySelector(".mock-answer-input");
    const charCountEl = leftEl.querySelector(".mock-char-count");
    const draftStatusEl = leftEl.querySelector(".mock-draft-status");
    const signalHostEl = leftEl.querySelector(".mock-signal-host");

    if (textarea) {
      textarea.addEventListener("input", () => {
        rec.draft = textarea.value;
        if (charCountEl) charCountEl.textContent = `已输入 ${textarea.value.length} 字`;
        if (signalHostEl) signalHostEl.innerHTML = renderAnswerSignalStripHtml(question, textarea.value);
        if (draftStatusEl) draftStatusEl.textContent = "草稿自动保存中...";
        clearTimeout(draftTimers.get(qid));
        draftTimers.set(
          qid,
          setTimeout(() => {
            saveRecords();
            if (draftStatusEl && draftStatusEl.isConnected) {
              draftStatusEl.textContent = textarea.value ? "草稿已自动保存" : "免 Key 多维自评 / 可选 BYOK 直连";
            }
          }, 250)
        );
      });

      textarea.addEventListener("blur", () => {
        clearTimeout(draftTimers.get(qid));
        rec.draft = textarea.value;
        saveRecords();
      });
    }

    // Mode A: Self-eval submit
    leftEl.querySelector(".mock-self-eval-btn")?.addEventListener("click", () => {
      const rawVal = textarea ? textarea.value : rec.draft;
      const trimmed = rawVal.trim();
      if (!trimmed) {
        hooks.showToast("请先输入你的模拟面试回答，再对照采分点自评！");
        if (textarea) textarea.focus();
        return;
      }
      rec.draft = rawVal;
      saveRecords();
      pauseTimer(qid);

      if (ps.selfEvalAnswer !== trimmed) {
        ps.selfEvalSaved = false;
        ps.lastSavedSelfAttemptIdx = null;
      }
      ps.selfEvalAnswer = trimmed;
      ps.selfEvalOpen = true;
      studioState.rightTab = "live";
      refreshStudioRight();
      if (window.innerWidth <= 960) {
        document.querySelector("#interviewStudioModal .studio-right")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });

    // Mode A: Copy structured grading prompt
    leftEl.querySelector(".mock-copy-prompt-btn")?.addEventListener("click", () => {
      const rawVal = textarea ? textarea.value : rec.draft;
      const promptText = buildCopyGradingPrompt(question, rawVal);
      copyTextToClipboard(promptText)
        .then(() => {
          hooks.showToast(
            rawVal.trim()
              ? "已复制批改 Prompt，可直接粘贴给外部 AI 助手 / LLM 批改！"
              : "已复制面试批改 Prompt（当前回答为空，粘贴后可补充作答）"
          );
        })
        .catch(() => {
          hooks.showToast("复制失败，请检查浏览器剪贴板权限");
        });
    });

    // Mode B: AI Grade & Follow-Up
    leftEl.querySelector(".mock-ai-grade-btn")?.addEventListener("click", async () => {
      if (!isByokConfigured()) {
        hooks.showToast("请先配置 AI 面试官 API Key（或先用免 Key 自评 / 复制 Prompt）");
        openSettingsModal();
        return;
      }

      const rawVal = textarea ? textarea.value : rec.draft;
      const trimmed = rawVal.trim();
      if (!trimmed) {
        hooks.showToast("请先写下你的模拟回答，再让 AI 面试官打分！");
        if (textarea) textarea.focus();
        return;
      }

      rec.draft = rawVal;
      saveRecords();
      pauseTimer(qid);

      ps.aiLoading = true;
      ps.aiError = null;
      studioState.rightTab = "live";
      syncStudioAiButtonState(qid);
      refreshStudioRight({ scrollToBottom: true });

      try {
        const rubric = getRubric();
        const prompts = getPrompts();
        const personaId = config.personaId || "p8_architect";
        const maxRounds = rubric.normalizeMaxRounds(config.maxRounds);
        const personaLabel = rubric.getPersona(personaId).label;
        const messages = prompts.buildInitialGradingMessages(question, trimmed, { personaId, maxRounds });
        const { text: replyText, truncated } = await callChatCompletions(config, messages, {
          temperature: 0.25,
          max_tokens: 4096,
          timeoutMs: 120000,
        });
        const parsed = rubric.parseInitialAiGrading(replyText, question, truncated);
        const followUps = parsed.follow_up_question
          ? [
              {
                role: "interviewer",
                round: 1,
                intent: parsed.followup_intent || "深挖关键薄弱点",
                questionText: parsed.follow_up_question,
                text: parsed.follow_up_question,
                ts: Date.now(),
              },
            ]
          : [];

        const comprehensive = !parsed.follow_up_question
          ? rubric.computeComprehensiveAssessment(question, parsed, followUps, null, { personaId })
          : null;

        rec.attempts.push({
          ts: Date.now(),
          mode: "ai",
          model: `${config.model} · ${personaLabel}`,
          personaId,
          maxRounds,
          score: comprehensive ? comprehensive.overallScore : parsed.score,
          checkedIndices: [],
          answer: trimmed,
          aiFeedback: parsed,
          followUps,
          comprehensive,
        });
        saveRecords();

        ps.aiLoading = false;
        ps.aiError = null;
        ps.aiSession = {
          attemptIndex: rec.attempts.length - 1,
          personaId,
          maxRounds,
          modelLabel: `${personaLabel} · ${config.model}`,
          feedback: parsed,
          followUps,
          comprehensive,
          completedRounds: 0,
          finished: !parsed.follow_up_question,
          followUpLoading: false,
          followUpError: null,
          followUpDraft: "",
          isDemo: false,
        };

        hooks.showToast(`首轮 5 维评估完成：${parsed.score} 分（共 ${maxRounds} 轮追问已开启）`);
        hooks.onStatsChange();
        syncStudioAiButtonState(qid);
        refreshStudioHeader();
        refreshStudioRight({ scrollToBottom: true });
      } catch (err) {
        ps.aiLoading = false;
        ps.aiError = err && err.message ? err.message : "调用 AI 接口失败，请重试。";
        syncStudioAiButtonState(qid);
        refreshStudioRight({ scrollToBottom: true });
      }
    });
  }

  function bindStudioRightEvents(rightEl, question) {
    const qid = question.id;
    const rec = ensureRecord(qid);
    const ps = ensurePanelState(qid);

    rightEl.querySelectorAll(".studio-right-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        studioState.rightTab = btn.dataset.rightTab || "live";
        if (studioState.rightTab === "archive" && rec.attempts.length) {
          studioState.selectedArchiveIdx = rec.attempts.length - 1;
        }
        refreshStudioRight();
      });
    });

    rightEl.querySelector(".studio-jump-archive-btn")?.addEventListener("click", () => {
      studioState.rightTab = "archive";
      studioState.selectedArchiveIdx = rec.attempts.length ? rec.attempts.length - 1 : null;
      refreshStudioRight();
    });

    // Zero-Key Interactive Demo Mode
    rightEl.querySelectorAll(".mock-load-demo-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const demo = getPrompts().buildDemoInterviewBundle(question, config.personaId);
        ps.selfEvalOpen = false;
        ps.aiError = null;
        ps.aiSession = {
          attemptIndex: -1,
          personaId: demo.personaId,
          maxRounds: demo.maxRounds,
          modelLabel: demo.model,
          feedback: demo.aiFeedback,
          followUps: demo.followUps,
          comprehensive: demo.comprehensive,
          completedRounds: demo.maxRounds,
          finished: true,
          followUpLoading: false,
          followUpError: null,
          followUpDraft: "",
          isDemo: true,
        };
        hooks.showToast("已载入完整 3 轮 AI 评分 + 5 维综合终评演示样本");
        refreshStudioRight();
      });
    });

    rightEl.querySelector(".mock-exit-demo-btn")?.addEventListener("click", () => {
      ps.aiSession = null;
      refreshStudioRight();
    });

    // Self-eval rubric checkboxes
    rightEl.querySelectorAll(".mock-rubric-check").forEach((chk) => {
      chk.addEventListener("change", () => {
        const idx = Number(chk.dataset.rubricIdx);
        if (chk.checked) ps.checkedIndices.add(idx);
        else ps.checkedIndices.delete(idx);
        ps.selfEvalSaved = false;
        ps.lastSavedSelfAttemptIdx = null;
        refreshStudioRight();
      });
    });

    // Self-eval 5-dim sliders (in-place 60fps update, no focus drop)
    rightEl.querySelectorAll(".self-dim-range").forEach((slider) => {
      slider.addEventListener("input", () => {
        const dimId = slider.dataset.selfDim;
        const val = Number(slider.value) || 0;
        if (dimId && ps.selfDims) ps.selfDims[dimId] = val;
        ps.selfEvalSaved = false;
        ps.lastSavedSelfAttemptIdx = null;
        const valEl = rightEl.querySelector(`[data-self-dim-val="${dimId}"]`);
        if (valEl) valEl.textContent = `${val} 分`;
        const selfRes = computeSelfEvalComposite(question, ps);
        const totalEl = rightEl.querySelector(".self-total-score");
        if (totalEl) {
          totalEl.textContent = String(selfRes.score);
          totalEl.className = `mock-score-num self-total-score ${getScoreClass(selfRes.score)}`;
        }
        const radarHost = rightEl.querySelector(".self-radar-svg-host");
        if (radarHost && getReport()) {
          radarHost.innerHTML = getReport().renderDimensionRadarSvg(selfRes.selfDimensions, { size: 190 });
        }
        const saveBtn = rightEl.querySelector(".mock-save-self-btn");
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = `${fi("save")} 保存 5 维自评档案`;
        }
      });
    });

    // Save self-eval score
    rightEl.querySelector(".mock-save-self-btn")?.addEventListener("click", () => {
      const keyPoints = Array.isArray(question.key_points) ? question.key_points : [];
      const checkedArr = Array.from(ps.checkedIndices)
        .filter((i) => i >= 0 && i < keyPoints.length)
        .sort((a, b) => a - b);
      const selfRes = computeSelfEvalComposite(question, ps);

      rec.attempts.push({
        ts: Date.now(),
        mode: "self",
        score: selfRes.score,
        checkedIndices: checkedArr,
        selfDimensions: selfRes.selfDimensions,
        answer: ps.selfEvalAnswer || rec.draft.trim(),
        aiFeedback: null,
        followUps: [],
      });
      saveRecords();
      ps.selfEvalSaved = true;
      ps.lastSavedSelfAttemptIdx = rec.attempts.length - 1;
      hooks.showToast(`已保存并归档 5 维自评综合得分：${selfRes.score} 分`);
      hooks.onStatsChange();
      refreshStudioHeader();
      refreshStudioRight();
    });

    // Inline settings button on error
    rightEl.querySelector(".mock-open-settings-inline-btn")?.addEventListener("click", () => {
      openSettingsModal();
    });

    // Export Markdown & Print PDF (both live & archive tabs)
    rightEl.querySelectorAll(".studio-export-md-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.attemptIdx);
        const attempt = rec.attempts[idx];
        if (attempt) exportReportMarkdown(question, attempt);
      });
    });

    rightEl.querySelectorAll(".studio-print-pdf-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.attemptIdx);
        const attempt = rec.attempts[idx];
        if (attempt) printReportPdf(question, attempt);
      });
    });

    // Archive item selection
    rightEl.querySelectorAll("[data-q-archive-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        studioState.selectedArchiveIdx = Number(btn.dataset.qArchiveIdx);
        refreshStudioRight();
      });
    });

    // Delete single attempt from per-question archive
    rightEl.querySelector(".studio-delete-attempt-btn")?.addEventListener("click", () => {
      const idx = Number(rightEl.querySelector(".studio-delete-attempt-btn").dataset.attemptIdx);
      if (idx < 0 || idx >= rec.attempts.length) return;
      rec.attempts.splice(idx, 1);
      saveRecords();

      // Keep live session pointer safe if deleted
      if (ps.aiSession) {
        if (ps.aiSession.attemptIndex === idx) ps.aiSession = null;
        else if (ps.aiSession.attemptIndex > idx) ps.aiSession.attemptIndex -= 1;
      }
      if (ps.lastSavedSelfAttemptIdx !== null) {
        if (ps.lastSavedSelfAttemptIdx === idx) {
          ps.selfEvalSaved = false;
          ps.lastSavedSelfAttemptIdx = null;
        } else if (ps.lastSavedSelfAttemptIdx > idx) {
          ps.lastSavedSelfAttemptIdx -= 1;
        }
      }

      studioState.selectedArchiveIdx = rec.attempts.length ? Math.min(idx, rec.attempts.length - 1) : null;
      hooks.showToast("已删除该条归档记录");
      hooks.onStatsChange();
      refreshStudioHeader();
      refreshStudioRight();
    });

    // Sticky bottom follow-up form
    const followUpInput = rightEl.querySelector(".mock-followup-input");
    const followUpForm = rightEl.querySelector(".mock-followup-form");

    if (followUpInput && ps.aiSession) {
      followUpInput.addEventListener("input", () => {
        if (ps.aiSession) ps.aiSession.followUpDraft = followUpInput.value;
      });
      followUpInput.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && followUpForm) {
          e.preventDefault();
          followUpForm.requestSubmit ? followUpForm.requestSubmit() : followUpForm.dispatchEvent(new Event("submit", { cancelable: true }));
        }
      });
    }

    if (followUpForm && ps.aiSession) {
      // Early conclude button -> generate final comprehensive assessment immediately
      rightEl.querySelector(".mock-early-conclude-btn")?.addEventListener("click", async () => {
        const session = ps.aiSession;
        if (!session || session.finished || session.followUpLoading) return;
        const rubric = getRubric();
        const prompts = getPrompts();
        const persistedAttempt = rec.attempts[session.attemptIndex];
        session.followUpLoading = true;
        session.followUpError = null;
        refreshStudioRight({ scrollToBottom: true });

        let finalPayload = null;
        let overrideDimensions = null;
        try {
          if (isByokConfigured()) {
            const initialAnswer = (persistedAttempt && persistedAttempt.answer) || rec.draft.trim();
            const msgs = prompts.buildEarlyConcludeMessages(question, initialAnswer, session, {
              personaId: session.personaId,
            });
            const { text: raw } = await callChatCompletions(config, msgs, {
              temperature: 0.25,
              max_tokens: 2048,
              timeoutMs: 90000,
            });
            const parsedObj = rubric.tryParseJsonLoose(raw);
            if (parsedObj && typeof parsedObj === "object") {
              finalPayload = parsedObj.final_report || parsedObj;
              if (parsedObj.dimensions) {
                overrideDimensions = rubric.normalizeDimensions(parsedObj.dimensions, session.feedback.score).dimensions;
              }
            }
          }
        } catch {
          // Graceful deterministic fallback below
        }

        const comprehensive = rubric.computeComprehensiveAssessment(
          question,
          session.feedback,
          session.followUps,
          finalPayload,
          { personaId: session.personaId, overrideDimensions, earlyConcluded: true }
        );
        session.comprehensive = comprehensive;
        session.finished = true;
        session.followUpLoading = false;
        if (persistedAttempt) {
          persistedAttempt.comprehensive = comprehensive;
          persistedAttempt.score = comprehensive.overallScore;
          saveRecords();
        }
        hooks.showToast(`已结算终评报告：综合得分 ${comprehensive.overallScore} 分（${comprehensive.decision.short}）`);
        hooks.onStatsChange();
        refreshStudioHeader();
        refreshStudioRight();
      });

      followUpForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const session = ps.aiSession;
        if (!session || session.finished || session.followUpLoading) return;

        if (!isByokConfigured()) {
          hooks.showToast("AI 面试官配置已清除，请重新配置后再继续追问");
          openSettingsModal();
          return;
        }

        const replyVal = (followUpInput ? followUpInput.value : session.followUpDraft || "").trim();
        if (!replyVal) {
          hooks.showToast("请先输入对追问的回答再发送！");
          if (followUpInput) followUpInput.focus();
          return;
        }

        const rubric = getRubric();
        const prompts = getPrompts();
        const maxRounds = rubric.normalizeMaxRounds(session.maxRounds || config.maxRounds);
        const nextRound = session.completedRounds + 1;
        const isFinalRound = nextRound >= maxRounds;
        const prevScore = rubric.getLatestTurnScore(session);

        session.followUps.push({
          role: "candidate",
          text: replyVal,
          round: nextRound,
          ts: Date.now(),
        });
        session.followUpDraft = "";
        session.followUpLoading = true;
        session.followUpError = null;

        const persistedAttempt = rec.attempts[session.attemptIndex];
        if (persistedAttempt) {
          persistedAttempt.followUps = session.followUps.slice();
          saveRecords();
        }

        refreshStudioRight({ scrollToBottom: true });

        try {
          const initialAnswer = (persistedAttempt && persistedAttempt.answer) || rec.draft.trim();
          const msgs = prompts.buildFollowUpMessages(question, initialAnswer, session, {
            personaId: session.personaId,
            maxRounds,
            roundNumber: nextRound,
            isFinalRound,
          });
          const { text: aiReplyRaw, truncated } = await callChatCompletions(config, msgs, {
            temperature: 0.25,
            max_tokens: 4096,
            timeoutMs: 120000,
          });
          const parsedTurn = rubric.parseFollowUpAiReply(aiReplyRaw, {
            isFinalRound,
            truncated,
            prevScore,
            roundNumber: nextRound,
          });

          session.followUps.push({
            role: "interviewer",
            text: parsedTurn.text,
            questionText: parsedTurn.nextQuestion,
            intent: parsedTurn.nextIntent,
            turnEval: parsedTurn.turnEval,
            round: nextRound,
            isFinal: isFinalRound,
            ts: Date.now(),
          });
          session.completedRounds = nextRound;
          session.finished = isFinalRound;
          session.followUpLoading = false;
          session.followUpError = null;

          if (isFinalRound) {
            const comprehensive = rubric.computeComprehensiveAssessment(
              question,
              session.feedback,
              session.followUps,
              parsedTurn.finalReport,
              { personaId: session.personaId }
            );
            session.comprehensive = comprehensive;
            if (persistedAttempt) {
              persistedAttempt.followUps = session.followUps.slice();
              persistedAttempt.comprehensive = comprehensive;
              persistedAttempt.score = comprehensive.overallScore;
              saveRecords();
            }
            hooks.showToast(`全部 ${maxRounds} 轮完成！综合评分 ${comprehensive.overallScore} 分（${comprehensive.decision.short}）`);
            hooks.onStatsChange();
            refreshStudioHeader();
            refreshStudioRight();
            return;
          }

          if (persistedAttempt) {
            persistedAttempt.followUps = session.followUps.slice();
            saveRecords();
          }
          hooks.showToast(`第 ${nextRound} 轮评估完成：本轮 ${parsedTurn.turnEval.round_score} 分（${parsedTurn.turnEval.score_delta >= 0 ? "+" : ""}${parsedTurn.turnEval.score_delta}）`);
        } catch (err) {
          const lastMsg = session.followUps[session.followUps.length - 1];
          if (lastMsg && lastMsg.role === "candidate") {
            session.followUps.pop();
            session.followUpDraft = lastMsg.text;
          }
          if (persistedAttempt) {
            persistedAttempt.followUps = session.followUps.slice();
            saveRecords();
          }
          session.followUpLoading = false;
          session.followUpError = err && err.message ? err.message : "追问请求失败，请重试。";
        }

        refreshStudioRight({ scrollToBottom: true });
      });
    }
  }

  // ==================== Global Archive Modal (#archiveModal) ====================

  function collectAllArchivedEntries() {
    const entries = [];
    for (const qid of Object.keys(records)) {
      const rec = records[qid];
      const attempts = rec && Array.isArray(rec.attempts) ? rec.attempts : [];
      attempts.forEach((attempt, idx) => {
        entries.push({
          key: `${qid}::${idx}`,
          qid,
          attemptIndex: idx,
          attempt,
          question: resolveQuestion(qid),
        });
      });
    }
    entries.sort((a, b) => (Number(b.attempt.ts) || 0) - (Number(a.attempt.ts) || 0));
    return entries;
  }

  function openArchiveModal() {
    if (!modalsMounted) mountAllModals();
    archiveState.open = true;
    const modal = document.getElementById("archiveModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    renderArchiveModalContent();
    syncBodyScrollLock();
  }

  function closeArchiveModal() {
    archiveState.open = false;
    const modal = document.getElementById("archiveModal");
    if (modal) modal.classList.add("hidden");
    syncBodyScrollLock();
  }

  function exportAllArchivesJson() {
    const payload = {
      version: 1,
      app: "BigData Frontier Forge",
      exportedAt: new Date().toISOString(),
      records,
    };
    const filename = `bigdata-frontier-forge-archive-${formatFilenameStamp(Date.now())}.json`;
    triggerDownload(filename, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
    hooks.showToast(`已导出全部历史档案：${filename}`);
  }

  function importArchivesJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const incomingRecords = parsed && typeof parsed.records === "object" ? parsed.records : parsed;
        if (!incomingRecords || typeof incomingRecords !== "object" || Array.isArray(incomingRecords)) {
          throw new Error("无效的档案 JSON 格式");
        }

        let importedAttempts = 0;
        for (const qid of Object.keys(incomingRecords)) {
          const inc = incomingRecords[qid];
          if (!inc || typeof inc !== "object") continue;
          const local = ensureRecord(qid);

          if (typeof inc.draft === "string" && inc.draft.trim() && !local.draft.trim()) {
            local.draft = inc.draft;
          }

          if (Array.isArray(inc.attempts)) {
            const existingSig = new Set(local.attempts.map((a) => `${a.ts}|${a.mode}|${a.score}`));
            for (const a of inc.attempts) {
              if (!a || typeof a !== "object") continue;
              const sig = `${a.ts}|${a.mode}|${a.score}`;
              if (!existingSig.has(sig)) {
                local.attempts.push({
                  ts: Number(a.ts) || Date.now(),
                  mode: a.mode === "ai" ? "ai" : "self",
                  model: typeof a.model === "string" ? a.model : "",
                  score: clampScore(a.score, 0),
                  checkedIndices: Array.isArray(a.checkedIndices) ? a.checkedIndices : [],
                  answer: typeof a.answer === "string" ? a.answer : "",
                  aiFeedback: a.aiFeedback && typeof a.aiFeedback === "object" ? a.aiFeedback : null,
                  followUps: Array.isArray(a.followUps) ? a.followUps : [],
                });
                existingSig.add(sig);
                importedAttempts += 1;
              }
            }
            local.attempts.sort((x, y) => (Number(x.ts) || 0) - (Number(y.ts) || 0));
          }
        }

        saveRecords();
        hooks.onStatsChange();
        renderArchiveModalContent();
        if (studioState.open) {
          refreshStudioHeader();
          refreshStudioRight();
        }
        hooks.showToast(
          importedAttempts > 0
            ? `成功导入恢复 ${importedAttempts} 条模拟面试记录`
            : "导入完成（所有记录已存在，未重复添加）"
        );
      } catch (err) {
        hooks.showToast(`导入失败：${err && err.message ? err.message : "JSON 文件解析错误"}`);
      }
    };
    reader.readAsText(file, "utf-8");
  }

  function renderArchiveModalContent() {
    const modal = document.getElementById("archiveModal");
    if (!modal || !archiveState.open) return;

    const allEntries = collectAllArchivedEntries();
    const aiCount = allEntries.filter((e) => e.attempt.mode === "ai").length;
    const selfCount = allEntries.filter((e) => e.attempt.mode !== "ai").length;

    const filtered = allEntries.filter((e) => {
      if (archiveState.filter === "ai") return e.attempt.mode === "ai";
      if (archiveState.filter === "self") return e.attempt.mode !== "ai";
      return true;
    });

    if (!filtered.some((e) => e.key === archiveState.selectedKey)) {
      archiveState.selectedKey = filtered.length ? filtered[0].key : null;
    }
    const selected = filtered.find((e) => e.key === archiveState.selectedKey) || null;

    const listHtml = filtered.length
      ? filtered
          .map((e) => {
            const active = selected && selected.key === e.key;
            const scoreCls = getScoreClass(Number(e.attempt.score) || 0);
            const modeLabel = e.attempt.mode === "ai" ? "AI" : "自评";
            const qaCount = Array.isArray(e.attempt.followUps) ? e.attempt.followUps.length : 0;
            return `
              <button type="button" class="archive-item ${active ? "active" : ""}" data-archive-key="${esc(e.key)}">
                <div style="font-weight: 600; font-size: 0.86rem; line-height: 1.35; text-align: left;">${esc(e.question.title)}</div>
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-top: 5px; width: 100%;">
                  <span class="stat-sub">${modeLabel} · ${esc(formatDateTime(e.attempt.ts))}${qaCount ? ` · ${qaCount}条对话` : ""}</span>
                  <span class="mock-score-num ${scoreCls}" style="font-size: 0.9rem;">${e.attempt.score ?? "--"} 分</span>
                </div>
              </button>`;
          })
          .join("")
      : `<div class="studio-empty-guide" style="padding: 24px 12px;">
           <p class="stat-sub" style="margin: 0;">当前筛选下暂无归档记录。</p>
         </div>`;

    const detailHtml = selected
      ? `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap;">
          <h3 style="margin: 0; font-size: 1rem; line-height: 1.4;">${esc(selected.question.title)}</h3>
        </div>
        <div class="archive-meta-grid">
          <div><span class="stat-sub">专题：</span><strong>${esc(selected.question.topic || "-")}</strong></div>
          <div><span class="stat-sub">难度：</span><strong>${esc(selected.question.difficulty || "-")}</strong></div>
          <div><span class="stat-sub">时间：</span><strong>${esc(formatDateTime(selected.attempt.ts))}</strong></div>
          <div><span class="stat-sub">模式：</span><strong>${selected.attempt.mode === "ai" ? "AI 面试官" : "采分点自评"}</strong></div>
        </div>
        <div class="studio-report-actions" style="margin-top: 10px;">
          <button type="button" class="btn btn-primary btn-xs archive-export-md-btn">${fi("exportIcon")} 导出 Markdown (.md)</button>
          <button type="button" class="btn btn-ghost btn-xs archive-print-pdf-btn">${fi("print")} 打印 / 另存 PDF</button>
          <button type="button" class="btn btn-ghost btn-xs archive-open-studio-btn">${fi("interview")} 进入该题演练室</button>
          <button type="button" class="btn btn-ghost btn-xs archive-delete-btn" style="margin-left: auto; color: var(--red);">${fi("trash")} 删除</button>
        </div>
        ${renderAttemptReportBodyHtml(selected.question, selected.attempt)}`
      : `
        <div class="studio-empty-guide">
          <div style="margin-bottom: 10px;">${fi("archive", "fi-xl")}</div>
          <h3 style="margin: 0 0 6px; font-size: 0.98rem;">暂无可查看的归档报告</h3>
          <p class="stat-sub" style="margin: 0;">完成任意题目的模拟自评或 AI 面试打分后，完整答卷、评分与多轮追问记录将自动归档于此，并支持导出 Markdown、打印 PDF 与 JSON 全量备份。</p>
        </div>`;

    const bodyEl = modal.querySelector(".archive-modal-content");
    if (!bodyEl) return;

    // Cross-attempt 5-dim analytics strip
    let archiveAnalyticsHtml = "";
    if (allEntries.length > 0) {
      const avgScore = Math.round(
        allEntries.reduce((acc, e) => acc + (Number(e.attempt.score) || 0), 0) / allEntries.length
      );
      const bestScore = Math.max(...allEntries.map((e) => Number(e.attempt.score) || 0));
      const rubric = getRubric();
      const dimSums = {};
      const dimCounts = {};
      allEntries.forEach((e) => {
        const dims =
          (e.attempt.comprehensive && e.attempt.comprehensive.dimensions) ||
          (e.attempt.aiFeedback && e.attempt.aiFeedback.dimensions) ||
          e.attempt.selfDimensions ||
          null;
        if (!dims || !rubric) return;
        rubric.DIMENSIONS.forEach((d) => {
          if (dims[d.id] && Number.isFinite(Number(dims[d.id].score))) {
            dimSums[d.id] = (dimSums[d.id] || 0) + Number(dims[d.id].score);
            dimCounts[d.id] = (dimCounts[d.id] || 0) + 1;
          }
        });
      });
      const dimPills = rubric
        ? rubric.DIMENSIONS.filter((d) => dimCounts[d.id] > 0)
            .map((d) => {
              const avg = Math.round(dimSums[d.id] / dimCounts[d.id]);
              return `<span class="archive-dim-pill ${getScoreClass(avg)}">${esc(d.shortLabel)} <strong>${avg}</strong></span>`;
            })
            .join("")
        : "";
      archiveAnalyticsHtml = `
        <div class="archive-analytics-strip">
          <span>${fi("radar")} 累计 <strong>${allEntries.length}</strong> 场 · 均分 <strong>${avgScore}</strong> · 最高 <strong>${bestScore}</strong></span>
          ${dimPills ? `<div class="archive-dim-pills">${dimPills}</div>` : ""}
        </div>`;
    }

    bodyEl.innerHTML = `
      ${archiveAnalyticsHtml}
      <div class="archive-toolbar">
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button type="button" class="preset-btn archive-filter-btn ${archiveState.filter === "all" ? "active" : ""}" data-filter="all">全部 (${allEntries.length})</button>
          <button type="button" class="preset-btn archive-filter-btn ${archiveState.filter === "ai" ? "active" : ""}" data-filter="ai">${fi("ai")} AI 面试官 (${aiCount})</button>
          <button type="button" class="preset-btn archive-filter-btn ${archiveState.filter === "self" ? "active" : ""}" data-filter="self">${fi("note")} 采分点自评 (${selfCount})</button>
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="btn btn-ghost btn-xs archive-export-all-btn">${fi("exportIcon")} 导出全部档案 (.json)</button>
          <button type="button" class="btn btn-ghost btn-xs archive-import-btn">${fi("importIcon")} 导入恢复 (.json)</button>
          <input type="file" id="archiveImportFileInput" accept=".json,application/json" style="display: none;" />
        </div>
      </div>
      <div class="archive-layout">
        <div class="archive-list">${listHtml}</div>
        <div class="archive-detail">${detailHtml}</div>
      </div>`;

    // Bind events
    bodyEl.querySelectorAll(".archive-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        archiveState.filter = btn.dataset.filter || "all";
        renderArchiveModalContent();
      });
    });

    bodyEl.querySelectorAll("[data-archive-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        archiveState.selectedKey = btn.dataset.archiveKey;
        renderArchiveModalContent();
      });
    });

    bodyEl.querySelector(".archive-export-all-btn")?.addEventListener("click", exportAllArchivesJson);

    const fileInput = bodyEl.querySelector("#archiveImportFileInput");
    bodyEl.querySelector(".archive-import-btn")?.addEventListener("click", () => {
      if (fileInput) fileInput.click();
    });
    fileInput?.addEventListener("change", () => {
      if (fileInput.files && fileInput.files[0]) {
        importArchivesJsonFile(fileInput.files[0]);
        fileInput.value = "";
      }
    });

    if (selected) {
      bodyEl.querySelector(".archive-export-md-btn")?.addEventListener("click", () => {
        exportReportMarkdown(selected.question, selected.attempt);
      });
      bodyEl.querySelector(".archive-print-pdf-btn")?.addEventListener("click", () => {
        printReportPdf(selected.question, selected.attempt);
      });
      bodyEl.querySelector(".archive-open-studio-btn")?.addEventListener("click", () => {
        closeArchiveModal();
        openStudio(selected.qid, { initialTab: "live" });
      });
      bodyEl.querySelector(".archive-delete-btn")?.addEventListener("click", () => {
        const rec = ensureRecord(selected.qid);
        if (selected.attemptIndex >= 0 && selected.attemptIndex < rec.attempts.length) {
          rec.attempts.splice(selected.attemptIndex, 1);
          saveRecords();
          const ps = panelState[selected.qid];
          if (ps && ps.aiSession) {
            if (ps.aiSession.attemptIndex === selected.attemptIndex) ps.aiSession = null;
            else if (ps.aiSession.attemptIndex > selected.attemptIndex) ps.aiSession.attemptIndex -= 1;
          }
          hooks.showToast("已删除该条归档记录");
          hooks.onStatsChange();
          renderArchiveModalContent();
          if (studioState.open && studioState.questionId === selected.qid) {
            refreshStudioHeader();
            refreshStudioRight();
          }
        }
      });
    }
  }

  // ==================== BYOK Settings Modal (#aiSettingsModal) ====================

  function renderSettingsModalHtml() {
    const presetButtonsHtml = Object.values(PRESETS)
      .map(
        (p) =>
          `<button type="button" class="preset-btn ${config.preset === p.id ? "active" : ""}" data-preset="${esc(p.id)}">${esc(p.label)}</button>`
      )
      .join("");

    return `
      <div id="aiSettingsModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="aiSettingsTitle">
        <div class="modal-dialog">
          <div class="modal-header">
            <h2 id="aiSettingsTitle" style="margin: 0; font-size: 1.08rem;">${fi("ai")} 配置 AI 模拟面试官（可选 BYOK）</h2>
            <button type="button" id="aiModalCloseBtn" class="btn btn-ghost btn-xs" aria-label="关闭弹窗">${fi("close")}</button>
          </div>
          <div class="modal-body">
            <div class="privacy-notice">
              <strong>${fi("lock")} 隐私与安全声明（零后端纯本地）：</strong>
              你的 API Key <strong>仅保存在当前浏览器的 <code>localStorage</code></strong>，本站无任何后端服务器，绝不上传或中转你的密钥；开启 AI 批改时，请求直接从浏览器发往你选择的 OpenAI 兼容服务商。不配置也可永久使用「免 Key 采分点自评」与「一键复制批改 Prompt」。
            </div>

            <div class="form-field">
              <div class="form-label">快捷服务商预设</div>
              <div class="preset-row">${presetButtonsHtml}</div>
            </div>

            <div class="form-field">
              <label class="form-label" for="aiBaseUrlInput">API Base URL（OpenAI 兼容，含 /v1）</label>
              <input id="aiBaseUrlInput" class="form-input" type="url" placeholder="例如：https://api.deepseek.com/v1" value="${esc(config.baseUrl)}" />
            </div>

            <div class="form-field">
              <label class="form-label" for="aiApiKeyInput">API Key</label>
              <div class="input-with-toggle">
                <input id="aiApiKeyInput" class="form-input" type="password" autocomplete="off" spellcheck="false" placeholder="sk-..." value="${esc(config.apiKey)}" />
                <button type="button" id="aiToggleKeyVisBtn" class="btn btn-ghost btn-sm" title="显示或隐藏 API Key">${fi("eye")}</button>
              </div>
            </div>

            <div class="form-field">
              <label class="form-label" for="aiModelInput">模型名称（Model）</label>
              <input id="aiModelInput" class="form-input" type="text" placeholder="例如：deepseek-chat / gpt-4o-mini" value="${esc(config.model)}" />
            </div>

            <div id="aiTestResultBox" class="test-result-box hidden" role="status" aria-live="polite"></div>
          </div>
          <div class="modal-footer">
            <button type="button" id="aiTestConnBtn" class="btn btn-ghost btn-sm">${fi("plug")} 测试连接</button>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="button" id="aiClearKeyBtn" class="btn btn-ghost btn-sm">清除 Key</button>
              <button type="button" id="aiSaveConfigBtn" class="btn btn-primary btn-sm">保存配置</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderStudioShellHtml() {
    return `
      <div id="interviewStudioModal" class="modal-backdrop studio-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="studioModalTitle">
        <div class="modal-dialog studio-dialog">
          <div class="studio-header"></div>
          <div class="studio-body">
            <section class="studio-left"></section>
            <section class="studio-right"></section>
          </div>
        </div>
      </div>`;
  }

  function renderArchiveShellHtml() {
    return `
      <div id="archiveModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="archiveModalTitle">
        <div class="modal-dialog archive-dialog">
          <div class="modal-header">
            <h2 id="archiveModalTitle" style="margin: 0; font-size: 1.08rem;">${fi("archive")} 模拟面试历史档案库</h2>
            <button type="button" id="archiveModalCloseBtn" class="btn btn-ghost btn-xs" aria-label="关闭档案库">${fi("close")} 关闭</button>
          </div>
          <div class="modal-body archive-modal-content" style="padding: 14px 18px; display: flex; flex-direction: column; min-height: 0; flex: 1;"></div>
        </div>
      </div>`;
  }

  function setTestResult(status, message) {
    const box = document.getElementById("aiTestResultBox");
    if (!box) return;
    box.classList.remove("hidden", "is-ok", "is-err");
    if (status === "ok") box.classList.add("is-ok");
    else if (status === "err") box.classList.add("is-err");
    box.textContent = message;
  }

  function hideTestResult() {
    const box = document.getElementById("aiTestResultBox");
    if (!box) return;
    box.classList.add("hidden");
    box.classList.remove("is-ok", "is-err");
    box.textContent = "";
  }

  function syncModalInputsFromConfig() {
    const modal = document.getElementById("aiSettingsModal");
    if (!modal) return;
    modalActivePreset = config.preset || "deepseek";

    const baseInput = document.getElementById("aiBaseUrlInput");
    const keyInput = document.getElementById("aiApiKeyInput");
    const modelInput = document.getElementById("aiModelInput");
    const toggleKeyBtn = document.getElementById("aiToggleKeyVisBtn");

    if (baseInput) baseInput.value = config.baseUrl || "";
    if (keyInput) {
      keyInput.value = config.apiKey || "";
      keyInput.type = "password";
    }
    if (toggleKeyBtn) toggleKeyBtn.innerHTML = fi("eye");
    if (modelInput) modelInput.value = config.model || "";

    modal.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.preset === modalActivePreset);
    });
    hideTestResult();
  }

  function closeSettingsModal() {
    const modal = document.getElementById("aiSettingsModal");
    if (modal) modal.classList.add("hidden");
    syncBodyScrollLock();
    window.ForgeTutor?.refresh?.();
  }

  function openSettingsModal() {
    if (!modalsMounted) mountAllModals();
    const modal = document.getElementById("aiSettingsModal");
    if (!modal) return;
    syncModalInputsFromConfig();
    modal.classList.remove("hidden");
    syncBodyScrollLock();

    const firstEmpty = !config.baseUrl
      ? document.getElementById("aiBaseUrlInput")
      : !config.apiKey
        ? document.getElementById("aiApiKeyInput")
        : document.getElementById("aiModelInput");
    if (firstEmpty) firstEmpty.focus();
  }

  function mountAllModals() {
    const root = document.getElementById("interviewModalRoot");
    if (!root) return;
    // Order: Studio -> Archive -> Settings (so Settings can layer cleanly above Studio/Archive)
    root.innerHTML = renderStudioShellHtml() + renderArchiveShellHtml() + renderSettingsModalHtml();
    modalsMounted = true;

    // Bind Studio backdrop click
    const studioModal = document.getElementById("interviewStudioModal");
    studioModal?.addEventListener("click", (e) => {
      if (e.target === studioModal) closeStudio();
    });

    // Bind Archive backdrop & close click
    const archiveModal = document.getElementById("archiveModal");
    archiveModal?.addEventListener("click", (e) => {
      if (e.target === archiveModal) closeArchiveModal();
    });
    document.getElementById("archiveModalCloseBtn")?.addEventListener("click", closeArchiveModal);

    // Bind Settings modal
    const settingsModal = document.getElementById("aiSettingsModal");
    const baseInput = document.getElementById("aiBaseUrlInput");
    const keyInput = document.getElementById("aiApiKeyInput");
    const modelInput = document.getElementById("aiModelInput");
    const toggleKeyBtn = document.getElementById("aiToggleKeyVisBtn");
    const testBtn = document.getElementById("aiTestConnBtn");
    const saveBtn = document.getElementById("aiSaveConfigBtn");
    const clearBtn = document.getElementById("aiClearKeyBtn");
    const closeBtn = document.getElementById("aiModalCloseBtn");

    settingsModal?.addEventListener("click", (e) => {
      if (e.target === settingsModal) closeSettingsModal();
    });
    closeBtn?.addEventListener("click", closeSettingsModal);

    if (!globalEscBound) {
      globalEscBound = true;
      document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        const sm = document.getElementById("aiSettingsModal");
        if (sm && !sm.classList.contains("hidden")) {
          closeSettingsModal();
          return;
        }
        if (archiveState.open) {
          closeArchiveModal();
          return;
        }
        if (studioState.open) {
          closeStudio();
        }
      });
    }

    settingsModal?.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.preset;
        const p = PRESETS[pid];
        if (!p) return;
        modalActivePreset = pid;
        settingsModal.querySelectorAll(".preset-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.preset === pid);
        });
        if (pid !== "custom") {
          if (baseInput) baseInput.value = p.baseUrl;
          if (modelInput) modelInput.value = p.model;
        }
        hideTestResult();
      });
    });

    toggleKeyBtn?.addEventListener("click", () => {
      if (!keyInput) return;
      const isPwd = keyInput.type === "password";
      keyInput.type = isPwd ? "text" : "password";
      toggleKeyBtn.innerHTML = isPwd ? fi("eyeOff") : fi("eye");
    });

    testBtn?.addEventListener("click", async () => {
      const candidate = {
        baseUrl: baseInput ? baseInput.value.trim() : "",
        apiKey: keyInput ? keyInput.value.trim() : "",
        model: modelInput ? modelInput.value.trim() : "",
      };
      if (!candidate.baseUrl || !candidate.apiKey || !candidate.model) {
        setTestResult("err", "请先完整填写 Base URL、API Key 和 Model 名称后再测试连接。");
        return;
      }

      testBtn.disabled = true;
      testBtn.innerHTML = `${fi("timer")} 测试中...`;
      setTestResult("", "正在从浏览器直连测试模型接口...");
      const startTs = Date.now();

      try {
        const { text: reply } = await callChatCompletions(
          candidate,
          [{ role: "user", content: "Reply with OK only." }],
          { max_tokens: 128, temperature: 0, timeoutMs: 30000 }
        );
        const elapsed = Date.now() - startTs;
        setTestResult("ok", `连接成功（${elapsed} ms）· 模型响应：${reply.slice(0, 40)}`);
      } catch (err) {
        setTestResult("err", `${err && err.message ? err.message : "连接测试失败"}`);
      } finally {
        testBtn.disabled = false;
        testBtn.innerHTML = `${fi("plug")} 测试连接`;
      }
    });

    saveBtn?.addEventListener("click", () => {
      const next = {
        preset: modalActivePreset,
        baseUrl: baseInput ? baseInput.value.trim() : "",
        apiKey: keyInput ? keyInput.value.trim() : "",
        model: modelInput ? modelInput.value.trim() : "",
      };
      if (!next.baseUrl || !next.apiKey || !next.model) {
        setTestResult("err", "保存失败：Base URL、API Key 和 Model 均不能为空（如需关闭 BYOK 请点「清除 Key」）。");
        return;
      }
      saveConfig(next);
      window.ForgeAnalytics?.track?.("byok_config_saved", { preset: next.preset || "custom" });
      updateTopbarButton();
      closeSettingsModal();
      hooks.showToast(`AI 面试官已配置为 ${config.model}（仅保存在本地）`);
      hooks.onStatsChange();
      if (studioState.open) refreshStudioHeader();
    });

    clearBtn?.addEventListener("click", () => {
      clearConfig();
      syncModalInputsFromConfig();
      updateTopbarButton();
      hooks.showToast("已清除本地保存的 API Key，已切回免 Key 自评模式");
      hooks.onStatsChange();
      if (studioState.open) refreshStudioHeader();
    });
  }

  // ==================== Init ====================

  function init(options = {}) {
    hooks = {
      getQuestionById: typeof options.getQuestionById === "function" ? options.getQuestionById : () => null,
      showToast: typeof options.showToast === "function" ? options.showToast : () => {},
      onStatsChange: typeof options.onStatsChange === "function" ? options.onStatsChange : () => {},
      escapeHtml: typeof options.escapeHtml === "function" ? options.escapeHtml : defaultEscapeHtml,
      renderInlineMarkdown:
        typeof options.renderInlineMarkdown === "function" ? options.renderInlineMarkdown : defaultRenderInlineMarkdown,
    };

    config = loadConfig();
    records = loadRecords();
    mountAllModals();
    updateTopbarButton();
  }

  window.ForgeInterviewAI = { callChatCompletions };
  window.ForgeInterview = {
    CONFIG_KEY,
    callChatCompletions,
    init,
    openStudio,
    closeTopModal,
    openArchiveModal,
    renderCardStripHtml,
    isOpen,
    setOpen,
    toggleOpen,
    getQuestionSummary,
    getStats,
    renderPanelHtml,
    bindCard,
    openSettingsModal,
    cleanupTimers,
  };
})();
