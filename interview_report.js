(() => {
  "use strict";

  const fi = (n, c) => (window.ForgeIcons ? window.ForgeIcons.svg(n, c) : "");

  function getRubric() {
    return window.ForgeInterviewRubric || null;
  }

  const defaultEsc = (str) =>
    window.ForgeCore?.escapeHtml
      ? window.ForgeCore.escapeHtml(str)
      : String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const defaultMd = (str) => (window.ForgeCore?.renderInlineMarkdown ? window.ForgeCore.renderInlineMarkdown(str) : defaultEsc(str));
  const defaultRichMd = (str) => (window.ForgeCore?.renderMarkdown ? window.ForgeCore.renderMarkdown(str) : defaultMd(str));

  function getScoreClass(score) {
    const s = Number(score) || 0;
    if (s >= 80) return "score-high";
    if (s >= 65) return "score-mid";
    return "score-low";
  }

  function formatDeltaBadge(delta) {
    const d = Number(delta);
    if (!Number.isFinite(d) || d === 0) return `<span class="turn-delta-pill is-flat">±0</span>`;
    if (d > 0) return `<span class="turn-delta-pill is-up">+${d}</span>`;
    return `<span class="turn-delta-pill is-down">${d}</span>`;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatDateTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    if (Number.isNaN(d.getTime())) return "--";
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function renderDimensionRadarSvg(dimensions, options = {}) {
    const rubric = getRubric();
    const dims = rubric ? rubric.DIMENSIONS : [];
    if (!dims.length || !dimensions) return "";

    const size = options.size || 210;
    const cx = size / 2;
    const cy = size / 2;
    const maxR = size * 0.34;
    const count = dims.length;

    const pointAt = (idx, ratio) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
      return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
    };

    const gridRings = [0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const pts = dims.map((_, i) => pointAt(i, ratio).map((v) => v.toFixed(1)).join(",")).join(" ");
        return `<polygon points="${pts}" class="radar-grid-ring" />`;
      })
      .join("");

    const axes = dims
      .map((dim, i) => {
        const [x2, y2] = pointAt(i, 1);
        const [lx, ly] = pointAt(i, 1.26);
        const score = dimensions[dim.id] ? Number(dimensions[dim.id].score) || 0 : 0;
        const anchor = Math.abs(lx - cx) < 8 ? "middle" : lx > cx ? "start" : "end";
        return `
          <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="radar-axis-line" />
          <text x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" class="radar-axis-label">${dim.shortLabel}</text>
          <text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="${anchor}" class="radar-axis-score">${score}</text>`;
      })
      .join("");

    const dataPts = dims
      .map((dim, i) => {
        const val = dimensions[dim.id] ? Math.max(0, Math.min(100, Number(dimensions[dim.id].score) || 0)) : 0;
        return pointAt(i, val / 100);
      });
    const polygonStr = dataPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const dots = dataPts
      .map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" class="radar-data-dot" />`)
      .join("");

    return `
      <svg class="interview-radar-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="5 维面试能力评估雷达图">
        ${gridRings}
        ${axes}
        <polygon points="${polygonStr}" class="radar-data-poly" />
        ${dots}
      </svg>`;
  }

  function renderDimensionsBreakdownHtml(dimensions, helpers = {}, options = {}) {
    const rubric = getRubric();
    const dims = rubric ? rubric.DIMENSIONS : [];
    const esc = helpers.esc || defaultEsc;
    if (!dims.length || !dimensions) return "";

    const compact = Boolean(options.compact);
    const rows = dims
      .map((dim) => {
        const entry = dimensions[dim.id] || { score: 0, evidence: "" };
        const score = Math.max(0, Math.min(100, Number(entry.score) || 0));
        const cls = getScoreClass(score);
        const initScore = Number.isFinite(Number(entry.initialScore)) ? Number(entry.initialScore) : null;
        const deltaHtml =
          initScore !== null && initScore !== score
            ? ` ${formatDeltaBadge(score - initScore)}`
            : "";
        return `
          <div class="rubric-dim-row">
            <div class="rubric-dim-head">
              <span class="rubric-dim-name">${esc(dim.label)} <span class="rubric-dim-weight">${Math.round(dim.weight * 100)}%</span></span>
              <span class="rubric-dim-score ${cls}">${score} 分${deltaHtml}</span>
            </div>
            <div class="rubric-dim-bar"><span class="rubric-dim-fill ${cls}" style="width: ${score}%;"></span></div>
            ${!compact && entry.evidence ? `<div class="rubric-dim-evidence">${esc(entry.evidence)}</div>` : ""}
          </div>`;
      })
      .join("");

    if (options.withRadar) {
      return `
        <div class="rubric-radar-layout">
          <div class="rubric-radar-wrap">${renderDimensionRadarSvg(dimensions)}</div>
          <div class="rubric-dim-list">${rows}</div>
        </div>`;
    }
    return `<div class="rubric-dim-list">${rows}</div>`;
  }

  function renderRoundTrajectoryHtml(comprehensive, helpers = {}) {
    const esc = helpers.esc || defaultEsc;
    if (!comprehensive || !Array.isArray(comprehensive.roundSeries) || !comprehensive.roundSeries.length) return "";

    const nodes = comprehensive.roundSeries
      .map((item, idx) => {
        const cls = getScoreClass(item.score);
        const deltaBadge = idx > 0 ? formatDeltaBadge(item.delta) : `<span class="turn-delta-pill is-base">基线</span>`;
        return `
          <div class="trajectory-node">
            <span class="trajectory-label">${esc(item.label)}</span>
            <span class="trajectory-score ${cls}">${item.score}</span>
            ${deltaBadge}
          </div>`;
      })
      .join(`<span class="trajectory-arrow">→</span>`);

    const finalCls = getScoreClass(comprehensive.overallScore);
    return `
      <div class="round-trajectory-bar">
        ${nodes}
        <span class="trajectory-arrow">⇒</span>
        <div class="trajectory-node is-final">
          <span class="trajectory-label">综合总分</span>
          <span class="trajectory-score ${finalCls}">${comprehensive.overallScore}</span>
          <span class="turn-delta-pill is-final-tag">${esc(comprehensive.decision ? comprehensive.decision.short : "终评")}</span>
        </div>
      </div>`;
  }

  function renderFollowUpThreadHtml(followUps, helpers = {}) {
    const esc = helpers.esc || defaultEsc;
    const md = helpers.md || defaultMd;
    const list = Array.isArray(followUps) ? followUps : [];
    if (!list.length) return "";

    const richMd = helpers.richMd || defaultRichMd;
    return list
      .map((msg) => {
        if (msg.role !== "interviewer") {
          return `
            <div class="mock-followup-msg role-candidate">
              <div class="turn-msg-head">
                <span>${fi("user")} 你的回应（第 ${msg.round || 1} 轮追问）</span>
              </div>
              <div class="section-text">${richMd(msg.text || "")}</div>
            </div>`;
        }

        // Structured per-round evaluation card + optional next question
        if (msg.turnEval) {
          const te = msg.turnEval;
          const scCls = getScoreClass(te.round_score);
          const miniDims = te.dimensions
            ? (getRubric() ? getRubric().DIMENSIONS : [])
                .map((d) => {
                  const s = te.dimensions[d.id] ? te.dimensions[d.id].score : "--";
                  return `<span class="turn-mini-dim">${esc(d.shortLabel)} <strong>${s}</strong></span>`;
                })
                .join("")
            : "";

          const hitsHtml =
            te.hit_points && te.hit_points.length
              ? `<div class="turn-point-col is-hit"><strong>${fi("checkCircle", "fi-ok")} 本轮亮点</strong><ul>${te.hit_points.map((x) => `<li>${md(x)}</li>`).join("")}</ul></div>`
              : "";
          const missHtml =
            te.missed_points && te.missed_points.length
              ? `<div class="turn-point-col is-miss"><strong>${fi("alert", "fi-warn")} 本轮缺口</strong><ul>${te.missed_points.map((x) => `<li>${md(x)}</li>`).join("")}</ul></div>`
              : "";

          const hintHtml = te.better_answer_hint
            ? `<details class="turn-hint-box"><summary>${fi("bulb")} 查看本轮高分表达示范</summary><div class="section-text">${richMd(te.better_answer_hint)}</div></details>`
            : "";

          const nextQuestionHtml =
            !msg.isFinal && msg.questionText
              ? `
                <div class="turn-next-question">
                  <div class="turn-next-head">
                    <span>${fi("message")} 第 ${(msg.round || 1) + 1} 轮深度追问</span>
                    ${msg.intent ? `<span class="badge badge-neutral">切入点：${esc(msg.intent)}</span>` : ""}
                  </div>
                  <div class="section-text">${richMd(msg.questionText)}</div>
                </div>`
              : "";

          return `
            <div class="turn-eval-card">
              <div class="turn-eval-header">
                <div class="turn-eval-title">
                  ${fi("ai")} <strong>第 ${te.round || msg.round || 1} 轮追问评估</strong>
                  <span class="turn-verdict-text">${esc(te.round_verdict || "")}</span>
                </div>
                <div class="turn-eval-badges">
                  <span class="turn-score-pill ${scCls}">${te.round_score} 分</span>
                  ${formatDeltaBadge(te.score_delta)}
                </div>
              </div>
              ${miniDims ? `<div class="turn-mini-dims">${miniDims}</div>` : ""}
              <div class="section-text turn-eval-body">${richMd(te.evaluation || "")}</div>
              ${hitsHtml || missHtml ? `<div class="turn-points-grid">${hitsHtml}${missHtml}</div>` : ""}
              ${hintHtml}
              ${nextQuestionHtml}
            </div>`;
        }

        // Initial follow-up question or legacy plain text message
        const intentBadge = msg.intent ? `<span class="badge badge-neutral">考察点：${esc(msg.intent)}</span>` : "";
        const roundTag = msg.round ? ` · 第 ${msg.round} 轮追问` : "";
        return `
          <div class="mock-followup-msg role-interviewer">
            <div class="turn-msg-head">
              <span>${fi("ai")} AI 面试官${roundTag}</span>
              ${intentBadge}
            </div>
            <div class="section-text">${richMd(msg.questionText || msg.text || "")}</div>
          </div>`;
      })
      .join("");
  }

  function renderFinalAssessmentCardHtml(comprehensive, helpers = {}) {
    if (!comprehensive) return "";
    const esc = helpers.esc || defaultEsc;
    const md = helpers.md || defaultMd;
    const scoreCls = getScoreClass(comprehensive.overallScore);
    const dec = comprehensive.decision || { label: "评估完成", short: "完成", cls: "hire-border" };

    const demoBanner = comprehensive.isDemo
      ? `<div class="demo-sample-banner">${fi("bulb")} 当前为<strong>零 Key 交互演示样本</strong>（完整展示 5 维客观评分、每轮反馈与终评报告流程）；点击右上角配置 API Key 即可对你的真实回答开启 AI 实战批改。</div>`
      : "";

    return `
      <div class="final-verdict-hero">
        ${demoBanner}
        <div class="final-hero-top">
          <div class="final-score-orb ${scoreCls}">
            <span class="final-score-value">${comprehensive.overallScore}</span>
            <span class="final-score-unit">综合总分</span>
          </div>
          <div class="final-hero-meta">
            <div class="final-hero-badges">
              <span class="hire-decision-badge ${esc(dec.cls)}">${esc(dec.label)}</span>
              <span class="badge badge-neutral">${esc(comprehensive.personaLabel || "P8 平台架构师")}</span>
              ${comprehensive.earlyConcluded ? `<span class="badge badge-neutral">提前结算</span>` : ""}
            </div>
            <div class="final-overall-verdict">${esc(comprehensive.overallVerdict || "")}</div>
            <div class="final-level-cal">${fi("target")} 对标定级：<strong>${esc(comprehensive.levelCalibration || "")}</strong></div>
            <div class="final-formula-strip">客观计分公式：${esc(comprehensive.formulaText || "")}</div>
          </div>
        </div>

        ${renderRoundTrajectoryHtml(comprehensive, helpers)}

        <div class="section-block" style="margin-top: 12px;">
          <div class="section-heading">${fi("radar")} 5 维能力终评雷达与客观依据</div>
          ${renderDimensionsBreakdownHtml(comprehensive.dimensions, helpers, { withRadar: true })}
        </div>

        <div class="mock-ai-lists" style="margin-top: 12px;">
          <div class="mock-ai-hit">
            <div class="section-heading">${fi("checkCircle", "fi-ok")} 核心亮点（Top Strengths）</div>
            <ul class="bullet-list">${(comprehensive.topStrengths || []).map((s) => `<li>${md(s)}</li>`).join("")}</ul>
          </div>
          <div class="mock-ai-miss">
            <div class="section-heading">${fi("alert", "fi-warn")} 关键短板与红线（Critical Gaps）</div>
            <ul class="bullet-list">${(comprehensive.criticalGaps || []).map((s) => `<li>${md(s)}</li>`).join("")}</ul>
          </div>
        </div>

        <div class="final-plan-box">
          <div class="section-heading">${fi("bolt")} 7 天靶向提分行动清单</div>
          <ol class="final-plan-list">${(comprehensive.actionPlan || []).map((s) => `<li>${md(s)}</li>`).join("")}</ol>
        </div>

        ${
          comprehensive.closingSummary
            ? `<div class="section-block"><div class="section-heading">${fi("note")} 面试官终评总结</div><div class="section-text">${(helpers.richMd || defaultRichMd)(comprehensive.closingSummary)}</div></div>`
            : ""
        }
      </div>`;
  }

  function renderAttemptReportBodyHtml(question, attempt, helpers = {}) {
    const esc = helpers.esc || defaultEsc;
    const md = helpers.md || defaultMd;
    const richMd = helpers.richMd || defaultRichMd;
    const score = Number.isFinite(Number(attempt.score)) ? Number(attempt.score) : 0;
    const scoreCls = getScoreClass(score);
    const modeLabel = attempt.mode === "ai" ? "AI 多轮模拟评估" : "多维采分点自评";

    const finalHtml = attempt.comprehensive
      ? renderFinalAssessmentCardHtml(attempt.comprehensive, helpers)
      : "";

    let evalHtml = "";
    if (attempt.mode === "ai" && attempt.aiFeedback) {
      const fb = attempt.aiFeedback;
      const hitItems =
        fb.hit_points && fb.hit_points.length
          ? fb.hit_points.map((x) => `<li>${md(x)}</li>`).join("")
          : `<li>暂未明确命中核心采分点，建议补充架构细节与量化指标。</li>`;
      const missItems =
        fb.missed_points && fb.missed_points.length
          ? fb.missed_points.map((x) => `<li>${md(x)}</li>`).join("")
          : `<li>核心采分点基本覆盖。</li>`;

      const redFlagsHtml =
        fb.red_flags && fb.red_flags.length
          ? `<div class="mock-redflag-strip">${fi("alert", "fi-err")} <strong>红线警示：</strong>${fb.red_flags.map((r) => esc(r)).join("；")}</div>`
          : "";

      const examplesHtml =
        fb.improvement_examples && fb.improvement_examples.length
          ? `<div class="section-block"><div class="section-heading">${fi("bulb")} 高分表达替换示范</div><ul class="bullet-list">${fb.improvement_examples.map((ex) => `<li>${md(ex)}</li>`).join("")}</ul></div>`
          : "";

      const dimsHtml =
        !attempt.comprehensive && fb.dimensions
          ? `<div class="section-block"><div class="section-heading">${fi("radar")} 首轮 5 维客观评分</div>${renderDimensionsBreakdownHtml(fb.dimensions, helpers, { withRadar: true })}</div>`
          : "";

      evalHtml = `
        <div class="mock-ai-box">
          <div class="mock-ai-header">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <span class="mock-score-num ${getScoreClass(fb.score)}">首轮 ${fb.score} 分</span>
              <span class="mock-ai-verdict">${esc(fb.verdict || "AI 评估完成")}</span>
            </div>
            <span class="badge badge-neutral">${esc(modeLabel)}</span>
          </div>
          ${redFlagsHtml}
          ${dimsHtml}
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
            <div class="section-text">${richMd(fb.feedback || "")}</div>
          </div>
          ${examplesHtml}
        </div>`;
    } else {
      const checkedSet = new Set(Array.isArray(attempt.checkedIndices) ? attempt.checkedIndices : []);
      const keyPoints = Array.isArray(question.key_points) ? question.key_points : [];
      const rubricRows = keyPoints.length
        ? keyPoints
            .map((pt, idx) => {
              const hit = checkedSet.has(idx);
              return `
                <div class="mock-rubric-item ${hit ? "is-checked" : ""}">
                  <span>${hit ? fi("checkCircle", "fi-ok") : "○"}</span>
                  <span>${md(pt)}</span>
                </div>`;
            })
            .join("")
        : `<div class="stat-sub">本题暂无预设采分点。</div>`;

      const selfDimsHtml = attempt.selfDimensions
        ? `<div class="section-block"><div class="section-heading">${fi("radar")} 5 维客观自检雷达</div>${renderDimensionsBreakdownHtml(attempt.selfDimensions, helpers, { withRadar: true, compact: true })}</div>`
        : "";

      evalHtml = `
        <div class="mock-score-banner" style="margin-top: 10px;">
          <div>
            <span class="stat-sub">综合自评得分：</span>
            <span class="mock-score-num ${scoreCls}">${score}</span>
            <span class="stat-sub">/ 100（采分点命中 ${checkedSet.size}/${keyPoints.length}）</span>
          </div>
          <span class="badge badge-neutral">${esc(modeLabel)}</span>
        </div>
        ${selfDimsHtml}
        <div class="section-block">
          <div class="section-heading">采分点勾选明细</div>
          <div class="mock-rubric-list">${rubricRows}</div>
        </div>`;
    }

    const followUps = Array.isArray(attempt.followUps) ? attempt.followUps : [];
    const transcriptHtml = followUps.length
      ? `
        <div class="mock-followup-thread" style="margin-top: 12px;">
          <div class="section-heading">${fi("message")} 逐轮追问与独立评分记录（共 ${followUps.length} 条对话）</div>
          ${renderFollowUpThreadHtml(followUps, helpers)}
        </div>`
      : "";

    return `
      ${finalHtml}
      <div class="section-block" style="margin-top: 10px;">
        <div class="section-heading">候选人首轮作答</div>
        <div class="mock-user-answer-box">${esc(attempt.answer || "（空）")}</div>
      </div>
      ${evalHtml}
      ${transcriptHtml}`;
  }

  function buildReportMarkdown(question, attempt) {
    const rubric = getRubric();
    const trackMap = rubric ? rubric.TRACK_LABELS : {};
    const trackLabel = trackMap[question.track] || question.track || "综合";
    const modeLabel = attempt.mode === "ai" ? `AI 多轮模拟评估 (${attempt.model || "BYOK"})` : "多维采分点自评";
    const lines = [
      `# BigData Frontier Forge 模拟面试评估报告`,
      "",
      `- **题目**：${question.title || question.id}`,
      `- **专题 / 难度 / 赛道**：${question.topic || "--"} | ${question.difficulty || "--"} | ${trackLabel}`,
      `- **评估模式**：${modeLabel}`,
      `- **最终综合得分**：**${attempt.score ?? "--"} / 100**`,
      `- **演练时间**：${formatDateTime(attempt.ts)}`,
      "",
    ];

    if (attempt.comprehensive) {
      const c = attempt.comprehensive;
      lines.push(
        "## 一、最终综合评分与定级结论",
        `- **录用倾向**：${c.decision ? c.decision.label : "--"}`,
        `- **对标职级**：${c.levelCalibration || "--"}`,
        `- **核心结论**：${c.overallVerdict || "--"}`,
        `- **计分公式**：${c.formulaText || "--"}`,
        "",
        "### 5 维客观能力得分",
        "| 评估维度 | 权重 | 终评得分 | 客观打分依据 |",
        "| :--- | :---: | :---: | :--- |"
      );
      (rubric ? rubric.DIMENSIONS : []).forEach((d) => {
        const entry = c.dimensions && c.dimensions[d.id] ? c.dimensions[d.id] : { score: "--", evidence: "" };
        lines.push(`| ${d.label} | ${Math.round(d.weight * 100)}% | ${entry.score} | ${entry.evidence || "--"} |`);
      });
      lines.push(
        "",
        "### 逐轮分数演进",
        (c.roundSeries || []).map((r) => `${r.label}: **${r.score}分**`).join(" → ") + ` ⇒ **综合 ${c.overallScore}分**`,
        "",
        "### 核心亮点",
        ...(c.topStrengths || []).map((s) => `- ${s}`),
        "",
        "### 关键短板与红线",
        ...(c.criticalGaps || []).map((s) => `- ${s}`),
        "",
        "### 7 天靶向提分行动清单",
        ...(c.actionPlan || []).map((s, i) => `${i + 1}. ${s}`),
        ""
      );
    }

    lines.push("## 二、候选人首轮作答", "", attempt.answer || "（空）", "");

    if (attempt.mode === "ai" && attempt.aiFeedback) {
      const fb = attempt.aiFeedback;
      lines.push(
        `## 三、首轮评估详情（${fb.score} 分 · ${fb.verdict || ""}）`,
        "",
        "### 命中采分点",
        ...(fb.hit_points && fb.hit_points.length ? fb.hit_points.map((x) => `- ${x}`) : ["- （无）"]),
        "",
        "### 遗漏 / 薄弱点",
        ...(fb.missed_points && fb.missed_points.length ? fb.missed_points.map((x) => `- ${x}`) : ["- （无）"]),
        "",
        "### 面试官首轮点评",
        fb.feedback || "（无）",
        ""
      );
    }

    const followUps = Array.isArray(attempt.followUps) ? attempt.followUps : [];
    if (followUps.length) {
      lines.push("## 四、逐轮追问与评分记录", "");
      followUps.forEach((msg) => {
        if (msg.role === "candidate") {
          lines.push(`### 候选人回应（第 ${msg.round || 1} 轮）`, msg.text || "", "");
        } else if (msg.turnEval) {
          const te = msg.turnEval;
          lines.push(
            `### 面试官第 ${te.round || msg.round || 1} 轮评估（${te.round_score} 分，变化 ${te.score_delta >= 0 ? "+" : ""}${te.score_delta}）`,
            `- **本轮定性**：${te.round_verdict || "--"}`,
            `- **本轮点评**：${te.evaluation || "--"}`
          );
          if (te.better_answer_hint) lines.push(`- **高分示范**：${te.better_answer_hint}`);
          if (msg.questionText && !msg.isFinal) lines.push("", `> **下一轮追问**：${msg.questionText}`);
          lines.push("");
        } else {
          lines.push(`### 面试官追问（第 ${msg.round || 1} 轮）`, msg.questionText || msg.text || "", "");
        }
      });
    }

    lines.push("## 五、官方参考高分要点", "", question.reference_answer || "（无）", "");
    return lines.join("\n");
  }

  function buildPrintReportHtml(question, attempt) {
    const bodyHtml = renderAttemptReportBodyHtml(question, attempt, { esc: defaultEsc, md: defaultMd });
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>模拟面试评估报告 - ${defaultEsc(question.title || question.id)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif; color: #0f172a; line-height: 1.6; max-width: 820px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 1.3rem; border-bottom: 2px solid #0ea5e9; padding-bottom: 8px; }
  .meta { font-size: 0.85rem; color: #475569; margin-bottom: 14px; }
  .final-verdict-hero, .mock-ai-box, .turn-eval-card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin-bottom: 14px; break-inside: avoid; }
  .final-hero-top { display: flex; gap: 16px; align-items: center; }
  .final-score-orb { width: 76px; height: 76px; border-radius: 50%; border: 3px solid #0ea5e9; display: flex; flex-direction: column; align-items: center; justify-content: center; flex-shrink: 0; }
  .final-score-value { font-size: 1.6rem; font-weight: 800; color: #0284c7; } .final-score-unit { font-size: 0.68rem; color: #64748b; }
  .hire-decision-badge { display: inline-block; padding: 2px 10px; border-radius: 99px; font-weight: 700; font-size: 0.8rem; background: #e0f2fe; color: #0369a1; }
  .rubric-radar-layout { display: grid; grid-template-columns: 200px 1fr; gap: 14px; align-items: center; }
  .rubric-dim-row { margin-bottom: 8px; font-size: 0.84rem; } .rubric-dim-head { display: flex; justify-content: space-between; font-weight: 600; }
  .rubric-dim-bar { height: 7px; background: #e2e8f0; border-radius: 99px; overflow: hidden; margin: 3px 0; } .rubric-dim-fill { display: block; height: 100%; background: #0ea5e9; }
  .rubric-dim-evidence { font-size: 0.78rem; color: #475569; }
  .round-trajectory-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 10px 0; padding: 8px; background: #f8fafc; border-radius: 8px; font-size: 0.82rem; }
  .mock-user-answer-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; white-space: pre-wrap; font-size: 0.86rem; }
  .mock-ai-lists, .turn-points-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; }
  .radar-grid-ring, .radar-axis-line { fill: none; stroke: #cbd5e1; stroke-width: 1; }
  .radar-axis-label { font-size: 11px; fill: #334155; font-weight: 600; } .radar-axis-score { font-size: 10px; fill: #0284c7; font-weight: 700; }
  .radar-data-poly { fill: rgba(14, 165, 233, 0.22); stroke: #0284c7; stroke-width: 2; } .radar-data-dot { fill: #0284c7; }
  .turn-score-pill, .turn-delta-pill, .badge { display: inline-block; padding: 2px 8px; border-radius: 99px; font-size: 0.76rem; background: #f1f5f9; }
  .demo-sample-banner { display: none; } @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <h1>BigData Frontier Forge · 模拟面试多维评估报告</h1>
  <div class="meta">题目：${defaultEsc(question.title || "")} ｜ 专题：${defaultEsc(question.topic || "")} ｜ 难度：${defaultEsc(question.difficulty || "")} ｜ 演练时间：${defaultEsc(formatDateTime(attempt.ts))}</div>
  ${bodyHtml}
</body>
</html>`;
  }

  window.ForgeInterviewReport = {
    getScoreClass,
    formatDeltaBadge,
    renderDimensionRadarSvg,
    renderDimensionsBreakdownHtml,
    renderRoundTrajectoryHtml,
    renderFollowUpThreadHtml,
    renderFinalAssessmentCardHtml,
    renderAttemptReportBodyHtml,
    buildReportMarkdown,
    buildPrintReportHtml,
  };
})();
