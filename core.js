(() => {
  const STORAGE_KEY = "bigdata_frontier_forge_progress_v1";
  const FIELD_NOTES_KEY = "bigdata_frontier_forge_field_notes_v1";
  const SR_KEY = "bdf_sr_schedule_v1";
  const TELEMETRY_KEY = "bdf_study_telemetry_v1";
  const THEME_KEY = "bigdata_frontier_forge_theme";

  const VIEW_META = {
    overview: { title: "概览与周报", icon: "overview", unit: "期周报" },
    scenarios: { title: "场景知识图谱", icon: "compass", unit: "条路径" },
    lab: { title: "工程计算器实验室", icon: "lab", unit: "套工具" },
    projects: { title: "落地项目实战库", icon: "layers", unit: "个项目" },
    primer: { title: "大数据实战学院", icon: "academy", unit: "课" },
    all: { title: "全部资产", icon: "all", unit: "条" },
    questions: { title: "行业题库", icon: "questions", unit: "题" },
    prompts: { title: "调优与模板库", icon: "prompts", unit: "套" },
    pitfalls: { title: "避坑指南", icon: "pitfalls", unit: "条" },
    diagrams: { title: "交互图解", icon: "diagrams", unit: "张" },
    articles: { title: "原文文章库", icon: "articles", unit: "篇" },
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderInlineMarkdown(str) {
    return escapeHtml(str)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  const SQL_KW = new Set([
    "SELECT", "FROM", "WHERE", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "FULL", "ON", "AS",
    "INSERT", "OVERWRITE", "INTO", "TABLE", "CREATE", "PARTITIONED", "BY", "DISTRIBUTED",
    "HASH", "BUCKETS", "PROPERTIES", "WITH", "UNION", "ALL", "GROUP", "ORDER", "HAVING",
    "CASE", "WHEN", "THEN", "ELSE", "END", "AND", "OR", "NOT", "IN", "IS", "NULL", "BETWEEN",
    "SET", "PRIMARY", "KEY", "ENFORCED", "AGGREGATE", "UNIQUE", "DUPLICATE", "RANGE",
    "COMMENT", "DEFAULT", "FOR", "SYSTEM_TIME", "OF", "BIGINT", "INT", "STRING", "VARCHAR",
    "DATE", "DECIMAL", "BITMAP", "BITMAP_UNION", "SUM", "COUNT", "DISTINCT", "LIMIT"
  ]);

  function highlightCode(rawText, langHint = "") {
    const text = String(rawText || "");
    const lines = text.split("\n");
    const lang = String(langHint || "").toLowerCase();
    const tokenRe = /(\{\{[^}]+\}\}|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g;

    return lines
      .map((line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("--") || trimmed.startsWith("#")) {
          return `<span class="tok-cmt">${escapeHtml(line)}</span>`;
        }
        let prefixHtml = "";
        let rest = line;
        if (lang === "yaml" || lang === "conf" || lang === "properties" || (!lang && /^[a-zA-Z0-9_.-]+\s*[:=]/.test(trimmed))) {
          const m = line.match(/^(\s*[a-zA-Z0-9_.-]+)(\s*[:=])([\s\S]*)$/);
          if (m) {
            prefixHtml = `<span class="tok-key">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}`;
            rest = m[3];
          }
        }
        let out = "";
        let last = 0;
        let match;
        tokenRe.lastIndex = 0;
        while ((match = tokenRe.exec(rest)) !== null) {
          if (match.index > last) out += escapeHtml(rest.slice(last, match.index));
          const tok = match[0];
          if (tok.startsWith("{{") && tok.endsWith("}}")) {
            out += `<span class="tok-var">${escapeHtml(tok)}</span>`;
          } else if (tok.startsWith("'") || tok.startsWith('"')) {
            // Preserve inner {{var}} highlight inside quoted strings
            const inner = escapeHtml(tok).replace(/\{\{([^}]+)\}\}/g, '<span class="tok-var">{{$1}}</span>');
            out += `<span class="tok-str">${inner}</span>`;
          } else if (/^\d/.test(tok)) {
            out += `<span class="tok-num">${escapeHtml(tok)}</span>`;
          } else if (SQL_KW.has(tok.toUpperCase())) {
            out += `<span class="tok-kw">${escapeHtml(tok)}</span>`;
          } else {
            out += escapeHtml(tok);
          }
          last = tokenRe.lastIndex;
        }
        if (last < rest.length) out += escapeHtml(rest.slice(last));
        return prefixHtml + out;
      })
      .join("\n");
  }

  function renderRichMarkdown(str) {
    const raw = String(str ?? "");
    if (!raw) return "";
    const blocks = [];
    const fenceRe = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let lastIdx = 0;
    let match;
    while ((match = fenceRe.exec(raw)) !== null) {
      if (match.index > lastIdx) {
        blocks.push({ type: "text", value: raw.slice(lastIdx, match.index) });
      }
      blocks.push({ type: "code", lang: match[1] || "text", value: match[2].replace(/\n$/, "") });
      lastIdx = fenceRe.lastIndex;
    }
    if (lastIdx < raw.length) {
      blocks.push({ type: "text", value: raw.slice(lastIdx) });
    }

    return blocks
      .map((blk) => {
        if (blk.type === "code") {
          return `
            <div class="rich-code-wrap">
              <div class="rich-code-head"><span>${escapeHtml((blk.lang || "code").toUpperCase())}</span></div>
              <pre class="rich-code-pre"><code>${highlightCode(blk.value, blk.lang)}</code></pre>
            </div>`;
        }
        return blk.value
          .split(/\n+/)
          .filter((ln) => ln.trim().length > 0)
          .map((ln) => `<p class="rich-para">${renderInlineMarkdown(ln.trim())}</p>`)
          .join("");
      })
      .join("");
  }

  function highlightVars(templateText) {
    return highlightCode(templateText, "");
  }

  function inferVariableDefault(name, desc) {
    const n = String(name || "").toLowerCase();
    const d = String(desc || "");
    const exactDefaults = {
      attr_columns: "order_status, pay_amount, member_level",
      business_columns: "user_id BIGINT, pay_amount DECIMAL(18,2), order_status INT",
      dim_cols: "merchant_name, city_id, category_l1",
      jdbc_url: "jdbc:mysql://ro-dim.internal:3306/dim_db",
      local_nvme_dir: "/data/nvme0/flink/rocksdb",
      celeborn_masters: "celeborn-m1:9097,celeborn-m2:9097,celeborn-m3:9097",
      warehouse_uri: "oss://company-lakehouse/paimon_wh",
      changelog_mode: "lookup",
      colocate_group: "cg_trade_order",
      mask_type: "MASK_HASH",
      custom_mask_expr: "concat(substr({col},1,3),'****',substr({col},8,4))",
      allowed_region: "EAST_CN",
      baseline_name: "核心经营早报 P0 基线",
      sla_deadline: "08:30",
      p0_queue: "root.prod_p0",
      biz_group: "经营数据保障值班群",
      bottleneck_task: "dws_trade_order_daily_di",
      emergency_executors: "300",
    };
    if (exactDefaults[n]) return exactDefaults[n];
    const parenMatch = d.match(/如\s*([^\s)）|,，;；]+)/);
    if (parenMatch && parenMatch[1]) {
      return parenMatch[1].replace(/[)）]+$/, "");
    }
    if (n.includes("date") || n.includes("dt")) return "2026-12-01";
    if (n.includes("parallelism")) return "16";
    if (n.includes("bucket")) return "32";
    if (n.includes("ttl_hours") || n.includes("retain_hours") || n.includes("safe_hours")) return "24";
    if (n.includes("ttl_min")) return "10";
    if (n.includes("interval_sec") || n.includes("idle_timeout")) return "60";
    if (n.includes("timeout_sec")) return "300";
    if (n.includes("min_pause")) return "30";
    if (n.includes("replication")) return "3";
    if (n.includes("retain_days")) return "180";
    if (n.includes("retain_max")) return "50";
    if (n.includes("max_rows")) return "200000";
    if (n.includes("capacity")) return "100";
    if (n.includes("records")) return "2000000";
    if (n.includes("file_num")) return "32";
    if (n.includes("partitions")) return "800";
    if (n.includes("min_executors")) return "10";
    if (n.includes("max_executors")) return "200";
    if (n.includes("mb")) return "128";
    if (n.includes("kb")) return "64";
    if (n.includes("enable") || n.includes("flag")) return "true";
    if (n.includes("primary_key") || n.includes("dim_key")) return "order_id";
    if (n.includes("col")) return "city_code";
    if (n.includes("stream")) return "kafka_ods_order_stream";
    if (n.includes("sink")) return "dws_trade_order_rt";
    if (n.includes("table")) return "dwd_trade_order_d";
    if (n.includes("db") || n.includes("database")) return "dwd_trade";
    if (n.includes("service")) return "prod_lakehouse_catalog";
    if (n.includes("policy")) return "mask_dwd_user_mobile_l3";
    if (n.includes("group")) return "bi_analyst_group";
    if (n.includes("job") || n.includes("app")) return "bdf_prod_job";
    return `example_${n || "val"}`;
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.remove("show"), 2300);
  }

  async function copyTextToClipboard(text, toastMessage = "已复制到剪贴板") {
    try {
      await navigator.clipboard.writeText(text);
      showToast(toastMessage);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showToast(toastMessage);
    }
  }

  function downloadFile(filename, content, mime = "text/markdown;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ==================== Store, SM-2 Spaced Repetition & Study Telemetry ====================

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        questions: parsed.questions || {},
        pitfalls: parsed.pitfalls || {},
        prompts: parsed.prompts || {},
      };
    } catch {
      return { questions: {}, pitfalls: {}, prompts: {} };
    }
  }

  function saveProgress(progress) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore quota errors
    }
  }

  function loadTelemetry() {
    try {
      const raw = localStorage.getItem(TELEMETRY_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        activeDays: Array.isArray(parsed.activeDays) ? parsed.activeDays : [],
        reviewsDoneToday: parsed.reviewsDate === todayStr() ? Number(parsed.reviewsDoneToday || 0) : 0,
        reviewsDate: todayStr(),
      };
    } catch {
      return { activeDays: [], reviewsDoneToday: 0, reviewsDate: todayStr() };
    }
  }

  function saveTelemetry(tel) {
    try {
      localStorage.setItem(TELEMETRY_KEY, JSON.stringify(tel));
    } catch {
      // Ignore quota errors
    }
  }

  function recordStudyActivity(isReview = false) {
    const tel = loadTelemetry();
    const today = todayStr();
    if (!tel.activeDays.includes(today)) {
      tel.activeDays.push(today);
      tel.activeDays = tel.activeDays.slice(-90);
    }
    if (isReview) {
      tel.reviewsDoneToday = (tel.reviewsDate === today ? tel.reviewsDoneToday : 0) + 1;
      tel.reviewsDate = today;
    }
    saveTelemetry(tel);
    return tel;
  }

  function getStudyStreak() {
    const tel = loadTelemetry();
    if (!tel.activeDays.length) return 0;
    const set = new Set(tel.activeDays);
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 90; i++) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, "0");
      const d = String(cursor.getDate()).padStart(2, "0");
      const key = `${y}-${m}-${d}`;
      if (set.has(key)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else if (i === 0) {
        // Allow streak from yesterday if not studied yet today
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  function loadSrMap() {
    try {
      const raw = localStorage.getItem(SR_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveSrMap(srMap) {
    try {
      localStorage.setItem(SR_KEY, JSON.stringify(srMap));
    } catch {
      // Ignore quota errors
    }
  }

  function rateQuestionSM2(progress, qid, rating) {
    const srMap = loadSrMap();
    const rec = srMap[qid] || {};
    const now = Date.now();
    const dayMs = 24 * 3600 * 1000;
    const prevInterval = Number(rec.srIntervalDays || 0);
    const prevReviews = Number(rec.srCount || 0);

    let nextDays = 1;
    let statusVal = "review";
    if (rating === "again") {
      nextDays = 1;
      statusVal = "hard";
    } else if (rating === "hard") {
      nextDays = Math.max(2, Math.round((prevInterval || 2) * 1.4));
      statusVal = "review";
    } else {
      nextDays = prevInterval <= 1 ? 4 : Math.min(45, Math.round(prevInterval * 2.2));
      statusVal = "mastered";
    }

    progress.questions[qid] = statusVal;
    saveProgress(progress);

    srMap[qid] = {
      srRating: rating,
      srCount: prevReviews + 1,
      srIntervalDays: nextDays,
      srNextAt: now + nextDays * dayMs,
      srLastAt: now,
    };
    saveSrMap(srMap);
    recordStudyActivity(true);
    return { status: statusVal, ...srMap[qid] };
  }

  function getDueReviewQueue(questions, progress, limit = 4) {
    const now = Date.now();
    const srMap = loadSrMap();
    const due = [];
    const fresh = [];
    (questions || []).forEach((q) => {
      if (q.locked) return;
      const st = progress.questions?.[q.id] || "";
      const sr = srMap[q.id] || {};
      if (sr.srNextAt && sr.srNextAt <= now) {
        due.push({ q, reason: sr.srRating === "again" ? "薄弱重刷 · 间隔 1 天" : "记忆曲线到期复习", priority: 100 - (sr.srIntervalDays || 0) });
      } else if (st === "hard" || st === "review") {
        due.push({ q, reason: st === "hard" ? "标记重点难点 · 建议复盘" : "待巩固复习题", priority: st === "hard" ? 90 : 80 });
      } else if (st !== "mastered") {
        const diffBoost = q.difficulty === "L0" ? 30 : q.difficulty === "L1" ? 25 : q.difficulty === "L2" ? 20 : 15;
        fresh.push({ q, reason: `${q.difficulty || "L1"} 未掌握 · 推荐攻克`, priority: diffBoost });
      }
    });
    due.sort((a, b) => b.priority - a.priority);
    fresh.sort((a, b) => b.priority - a.priority);
    return [...due, ...fresh].slice(0, limit);
  }

  function computeCompetencyRadar(kb, progress) {
    const topics = kb.topics || [];
    let primerDoneMap = {};
    try {
      const raw = localStorage.getItem("bigdata_frontier_forge_primer_v1");
      if (raw) primerDoneMap = (JSON.parse(raw) || {}).completed || {};
    } catch {
      primerDoneMap = {};
    }

    return topics.map((topic) => {
      const qs = (kb.questions || []).filter((x) => x.topic === topic);
      const pits = (kb.pitfalls || []).filter((x) => x.topic === topic);
      const les = (kb.lessons || []).filter((x) => x.topic === topic);

      const qDone = qs.filter((q) => progress.questions?.[q.id] === "mastered").length;
      const pDone = pits.filter((k) => Boolean(progress.pitfalls?.[k.id])).length;
      const lDone = les.filter((l) => Boolean(primerDoneMap[l.id])).length;

      const total = qs.length + pits.length + les.length;
      const done = qDone + pDone + lDone;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const shortLabel = topic
        .replace("离线数仓建模与调优", "离线数仓")
        .replace("Flink 实时计算与流批一体", "Flink 实时")
        .replace("湖仓一体架构", "湖仓一体")
        .replace("OLAP 引擎与查询加速", "OLAP 加速")
        .replace("大数据平台架构与成本", "平台与成本")
        .replace("数据治理与资产安全", "数据治理");
      return { topic, shortLabel, pct, done, total, qDone, qTotal: qs.length };
    });
  }

  function exportAllLocalData() {
    const payload = {
      schema: "bdf-backup-v1",
      exported_at: new Date().toISOString(),
      progress: loadProgress(),
      srSchedule: loadSrMap(),
      telemetry: loadTelemetry(),
      primer: (() => {
        try {
          return JSON.parse(localStorage.getItem("bigdata_frontier_forge_primer_v1") || "null");
        } catch {
          return null;
        }
      })(),
      interviewRecords: (() => {
        try {
          return JSON.parse(localStorage.getItem("bigdata_frontier_forge_interview_records_v1") || "{}");
        } catch {
          return {};
        }
      })(),
      fieldNotes: (() => {
        try {
          return JSON.parse(localStorage.getItem(FIELD_NOTES_KEY) || "{}");
        } catch {
          return {};
        }
      })(),
    };
    const stamp = todayStr();
    downloadFile(`bdf-progress-backup-${stamp}.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
    showToast("已导出本地学习进度与笔记备份 JSON");
  }

  function importAllLocalData(rawJson) {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object" || parsed.schema !== "bdf-backup-v1") {
      throw new Error("备份文件格式不正确（非 bdf-backup-v1）");
    }
    if (parsed.progress && typeof parsed.progress === "object") {
      saveProgress(parsed.progress);
    }
    if (parsed.srSchedule && typeof parsed.srSchedule === "object") {
      saveSrMap(parsed.srSchedule);
    }
    if (parsed.telemetry && typeof parsed.telemetry === "object") {
      saveTelemetry(parsed.telemetry);
    }
    if (parsed.primer && typeof parsed.primer === "object") {
      localStorage.setItem("bigdata_frontier_forge_primer_v1", JSON.stringify(parsed.primer));
    }
    if (parsed.interviewRecords && typeof parsed.interviewRecords === "object") {
      localStorage.setItem("bigdata_frontier_forge_interview_records_v1", JSON.stringify(parsed.interviewRecords));
    }
    if (Array.isArray(parsed.interviewArchive)) {
      localStorage.setItem("bigdata_frontier_forge_interview_archive_v1", JSON.stringify(parsed.interviewArchive));
    }
    if (parsed.fieldNotes && typeof parsed.fieldNotes === "object" && !Array.isArray(parsed.fieldNotes)) {
      localStorage.setItem(FIELD_NOTES_KEY, JSON.stringify(parsed.fieldNotes));
    }
    return loadProgress();
  }

  // ==================== Weighted Multi-Token Search & Knowledge Graph ====================

  function matchesWeightedQuery(item, rawQuery) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return { match: true, score: 1 };
    const tokens = q.split(/\s+/).filter(Boolean);
    const hay = item._searchText || "";
    for (const tok of tokens) {
      if (!hay.includes(tok)) return { match: false, score: 0 };
    }
    const titleL = String(item.title || item.source_title || "").toLowerCase();
    const tagsL = (item.sub_tags || []).join(" ").toLowerCase();
    let score = 10;
    tokens.forEach((tok) => {
      if (titleL.includes(tok)) score += 30;
      if (tagsL.includes(tok)) score += 18;
      if (String(item.topic || "").toLowerCase().includes(tok)) score += 12;
      if (String(item.vendor || "").toLowerCase().includes(tok)) score += 10;
    });
    return { match: true, score };
  }

  function findRelatedAssets(item, kb, limit = 4) {
    if (!item || !kb) return [];
    const pool = [
      ...(kb.questions || []),
      ...(kb.prompts || []),
      ...(kb.pitfalls || []),
      ...(kb.diagrams || []),
    ];
    const myTags = new Set(item.sub_tags || []);
    const scored = [];
    for (const cand of pool) {
      if (!cand || cand.id === item.id) continue;
      let score = 0;
      if (cand.topic && cand.topic === item.topic) score += 6;
      if (cand.source_url && item.source_url && cand.source_url === item.source_url) score += 8;
      if (cand._kind && cand._kind !== item._kind) score += 3; // encourage cross-type discovery
      (cand.sub_tags || []).forEach((t) => {
        if (myTags.has(t)) score += 5;
      });
      if (score >= 6) {
        scored.push({ cand, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((x) => x.cand);
  }

  window.ForgeCore = {
    STORAGE_KEY,
    FIELD_NOTES_KEY,
    TELEMETRY_KEY,
    THEME_KEY,
    VIEW_META,
    ensureScenariosLoaded: () => Promise.resolve(true),
    escapeHtml,
    renderInlineMarkdown,
    renderRichMarkdown,
    highlightCode,
    highlightVars,
    inferVariableDefault,
    showToast,
    copyTextToClipboard,
    downloadFile,
    loadProgress,
    saveProgress,
    loadSrMap,
    loadTelemetry,
    recordStudyActivity,
    getStudyStreak,
    rateQuestionSM2,
    getDueReviewQueue,
    computeCompetencyRadar,
    exportAllLocalData,
    importAllLocalData,
    matchesWeightedQuery,
    findRelatedAssets,
  };
})();
