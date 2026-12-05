(() => {
  "use strict";

  const TRACK_LABELS = {
    engineering: "工程研发",
    consulting: "平台与治理架构",
    both: "工程+架构双修",
  };

  const DIMENSIONS = [
    { id: "accuracy", label: "原理准确性", shortLabel: "原理", weight: 0.25, desc: "底层机制、执行引擎与核心概念准确无硬伤，避开常见误区" },
    { id: "architecture", label: "架构完整性", shortLabel: "架构", weight: 0.25, desc: "端到端链路、数据模型、关键配置与边界条件闭环落地" },
    { id: "tradeoff", label: "权衡与兜底", shortLabel: "权衡", weight: 0.2, desc: "对比备选方案利弊（一致性/延迟/成本）并给出监控、降级与回滚兜底" },
    { id: "quantification", label: "量化与实战", shortLabel: "量化", weight: 0.15, desc: "给出数据量级、QPS/耗时 SLA、资源配额、成本收益或排障指标" },
    { id: "communication", label: "表达与应变", shortLabel: "应变", weight: 0.15, desc: "结论先行、分层结构清晰，直面追问痛点不回避绕圈" },
  ];

  const PERSONAS = {
    p8_architect: {
      id: "p8_architect",
      label: "P8 平台架构师",
      badge: "压测严苛",
      styleHint: "紧盯高并发瓶颈、成本 ROI、容灾 SLA 与组件取舍，打分克制不放水",
      directive:
        "你是一位国内一线大厂 P8 级资深大数据平台架构师。风格严苛务实、反感空泛背书：重点拷问架构瓶颈、一致性与延迟取舍、容灾回滚兜底与集群成本 ROI；若候选人只说结论不给量化依据或边界条件，必须明确扣分并在追问中层层施压。",
    },
    dw_director: {
      id: "dw_director",
      label: "一线数仓负责人",
      badge: "建模治理",
      styleHint: "聚焦分层规范、指标一致性、数据质量 DQC、血缘治理与业务价值",
      directive:
        "你是一位国内一线大厂数据仓库与数据治理负责人。风格体系化、重口径与规范：重点审查分层设计（ODS/DWD/DWS/ADS）、维度建模/退化、SLA 治理、数据质量核对（DQC）与血缘影响面分析，追问变更演进与跨团队协作兜底。",
    },
    engine_expert: {
      id: "engine_expert",
      label: "内核引擎专家",
      badge: "原理排障",
      styleHint: "深挖 Spark/Flink/Paimon/Doris 底层机制、内存状态与线上排障根因",
      directive:
        "你是一位深耕 Spark、Flink、Paimon/Iceberg 与 Doris/StarRocks 的大数据引擎内核专家。风格硬核、抓底层根因：重点核验执行计划、Shuffle/状态后端/Checkpoint/LSM 合并等机制是否准确，并抛出线上倾斜、反压、OOM 或文件膨胀的极端故障场景。",
    },
    mentor_coach: {
      id: "mentor_coach",
      label: "资深架构导师",
      badge: "严格+拆解",
      styleHint: "坚持客观打分标准不虚高，但在点评中给出更细致的 STAR-A 重构示范",
      directive:
        "你是一位经验丰富的大数据架构面试导师。打分必须严格遵守统一客观标尺、绝不送感情分；但在点评与反馈中，需用清晰的分层语言指出失分根因，并给出可直接套用的高分表达示范与下一轮突围提示。",
    },
  };

  const DEPTH_PRESETS = [
    { rounds: 1, label: "1 轮快测", desc: "首轮 + 1 轮追问 + 终评" },
    { rounds: 2, label: "2 轮标准", desc: "首轮 + 2 轮深挖 + 终评" },
    { rounds: 3, label: "3 轮终面", desc: "首轮 + 3 轮极限压测 + 终评" },
  ];

  function getPersona(id) {
    return PERSONAS[id] || PERSONAS.p8_architect;
  }

  function normalizeMaxRounds(val) {
    const n = Number(val);
    return n === 1 || n === 2 || n === 3 ? n : 2;
  }

  function clampScore(val, fallback = 60) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(100, Math.round(num)));
  }

  function toStringArray(val, limit = 8) {
    if (!Array.isArray(val)) return [];
    return val.map((x) => String(x || "").trim()).filter(Boolean).slice(0, limit);
  }

  function tryParseJsonLoose(rawText) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) return null;
    try { return JSON.parse(trimmed); } catch { /* continue */ }
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      try { return JSON.parse(fenceMatch[1].trim()); } catch { /* continue */ }
    }
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try { return JSON.parse(trimmed.slice(start, end + 1)); } catch { /* continue */ }
    }
    return null;
  }

  function normalizeDimensions(rawDims, fallbackScore = 65) {
    const out = {};
    const src = rawDims && typeof rawDims === "object" ? rawDims : {};
    let hasExplicit = false;
    DIMENSIONS.forEach((dim) => {
      const entry = src[dim.id];
      if (entry && typeof entry === "object") {
        hasExplicit = true;
        out[dim.id] = {
          score: clampScore(entry.score, fallbackScore),
          evidence: String(entry.evidence || entry.reason || entry.note || "").trim(),
        };
      } else if (Number.isFinite(Number(entry))) {
        hasExplicit = true;
        out[dim.id] = { score: clampScore(entry, fallbackScore), evidence: "" };
      } else {
        out[dim.id] = { score: clampScore(fallbackScore, 65), evidence: "" };
      }
    });
    return { dimensions: out, hasExplicit };
  }

  function computeWeightedDimensionScore(dimensions) {
    if (!dimensions || typeof dimensions !== "object") return 0;
    let total = 0;
    let weightSum = 0;
    DIMENSIONS.forEach((dim) => {
      const d = dimensions[dim.id];
      total += (d && Number.isFinite(Number(d.score)) ? Number(d.score) : 0) * dim.weight;
      weightSum += dim.weight;
    });
    return weightSum > 0 ? clampScore(Math.round(total / weightSum), 0) : 0;
  }

  function calibrateScoreFromDimensions(rawScore, dimsResult) {
    const fallback = clampScore(rawScore, 65);
    if (!dimsResult || !dimsResult.hasExplicit) return fallback;
    const weighted = computeWeightedDimensionScore(dimsResult.dimensions);
    if (!Number.isFinite(Number(rawScore))) return weighted;
    return Math.abs(fallback - weighted) > 4 ? weighted : Math.round(weighted * 0.75 + fallback * 0.25);
  }

  function mapHireDecision(score) {
    const s = clampScore(score, 0);
    if (s >= 88) return { code: "strong_hire", label: "Strong Hire · 强烈推荐", short: "Strong Hire", cls: "hire-strong" };
    if (s >= 78) return { code: "hire", label: "Hire · 推荐录用", short: "Hire", cls: "hire-pass" };
    if (s >= 65) return { code: "borderline", label: "Borderline · 边缘待定", short: "Borderline", cls: "hire-border" };
    return { code: "no_hire", label: "No Hire · 暂不推荐", short: "No Hire", cls: "hire-no" };
  }

  function inferLevelCalibration(score, difficulty) {
    const d = String(difficulty || "L2").toUpperCase();
    const s = clampScore(score, 0);
    if (d === "L3") {
      if (s >= 88) return "达到 P8 / 资深架构师水准";
      if (s >= 76) return "达到 P7+ 资深工程水准（距 P8 差全局压测/ROI）";
      if (s >= 65) return "P6+ ~ P7 边缘（架构纵深有待加强）";
      return "暂未达到 L3 架构题及格线";
    }
    if (d === "L2") {
      if (s >= 88) return "超出 P7 预期，具备 P7+ 架构潜力";
      if (s >= 76) return "稳健达到 P7 资深大数据研发水准";
      if (s >= 65) return "达到 P6+ 水准（缺量化指标或兜底闭环）";
      return "建议先补齐 L1/L2 核心原理与调优实践";
    }
    if (s >= 85) return "扎实超越 P6 基线，可挑战 L2/L3 进阶题";
    if (s >= 72) return "达到 P6 生产落地基线";
    return "基础链路仍有缺口，建议结合参考解析复盘";
  }

  function getLatestTurnScore(session) {
    if (!session) return 60;
    const list = Array.isArray(session.followUps) ? session.followUps : [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i] && list[i].turnEval && Number.isFinite(Number(list[i].turnEval.round_score))) {
        return Number(list[i].turnEval.round_score);
      }
    }
    return session.feedback && Number.isFinite(Number(session.feedback.score)) ? Number(session.feedback.score) : 60;
  }

  function normalizeFinalReportPayload(raw, fallbackSummary = "") {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      overall_verdict: String(src.overall_verdict || "已完成全流程多维度综合定级").trim(),
      hire_recommendation: String(src.hire_recommendation || "").trim(),
      level_calibration: String(src.level_calibration || "").trim(),
      top_strengths: toStringArray(src.top_strengths, 4),
      critical_gaps: toStringArray(src.critical_gaps, 4),
      action_plan: toStringArray(src.action_plan, 4),
      closing_summary: String(src.closing_summary || fallbackSummary || "").trim(),
    };
  }

  function parseInitialAiGrading(rawText, question, truncated = false) {
    const obj = tryParseJsonLoose(rawText);
    const defaultFollowUp =
      (question.follow_up_questions && question.follow_up_questions[0]) ||
      "如果要把你的方案推向高并发生产环境，你最担心哪个瓶颈，会如何设置监控告警与降级兜底策略？";
    const truncNote = truncated ? "\n\n（提示：模型输出达到服务端长度上限，末尾内容可能未完全生成）" : "";

    if (obj && typeof obj === "object") {
      const dimsRes = normalizeDimensions(obj.dimensions, clampScore(obj.score, 65));
      const calibratedScore = calibrateScoreFromDimensions(obj.score, dimsRes);
      return {
        score: calibratedScore,
        raw_score: clampScore(obj.score, calibratedScore),
        dimensions: dimsRes.dimensions,
        verdict: String(obj.verdict || "已完成 5 维结构化首轮评估").trim(),
        hit_points: toStringArray(obj.hit_points),
        missed_points: toStringArray(obj.missed_points),
        red_flags: toStringArray(obj.red_flags, 5),
        feedback: String(obj.feedback || "请结合遗漏采分点补充底层原理、工程权衡与量化指标。").trim() + truncNote,
        improvement_examples: toStringArray(obj.improvement_examples, 3),
        followup_intent: String(obj.followup_intent || "深挖关键薄弱点").trim(),
        follow_up_question: String(obj.follow_up_question || defaultFollowUp).trim(),
      };
    }

    const scoreMatch = String(rawText).match(/(?:score|得分|评分|分数)[：:\s"*]*(\d{1,3})/i);
    const extractedScore = scoreMatch ? clampScore(scoreMatch[1], 65) : 65;
    return {
      score: extractedScore,
      raw_score: extractedScore,
      dimensions: normalizeDimensions(null, extractedScore).dimensions,
      verdict: truncated ? "AI 输出触发长度上限（已降级展示）" : "AI 已完成评估（文本降级解析）",
      hit_points: [],
      missed_points: [],
      red_flags: [],
      feedback: String(rawText || "").trim() + truncNote,
      improvement_examples: [],
      followup_intent: "生产落地深挖",
      follow_up_question: defaultFollowUp,
    };
  }

  function parseFollowUpAiReply(rawText, options = {}) {
    const isFinalRound = Boolean(options.isFinalRound);
    const truncated = Boolean(options.truncated);
    const prevScore = Number.isFinite(Number(options.prevScore)) ? Number(options.prevScore) : 65;
    const roundNumber = Number(options.roundNumber) || 1;
    const obj = tryParseJsonLoose(rawText);
    const truncNote = truncated ? "\n\n（提示：模型输出达到服务端长度上限，末尾内容可能未完全生成）" : "";

    if (obj && typeof obj === "object") {
      const rawRoundScore = obj.round_score !== undefined ? obj.round_score : obj.score;
      const dimsRes = normalizeDimensions(obj.dimensions, clampScore(rawRoundScore, prevScore));
      const roundScore = calibrateScoreFromDimensions(rawRoundScore, dimsRes);
      const delta = Number.isFinite(Number(obj.score_delta))
        ? Math.max(-40, Math.min(40, Math.round(Number(obj.score_delta))))
        : roundScore - prevScore;
      const evalPart = String(obj.evaluation || obj.comment || "").trim();
      const nextQ = isFinalRound ? "" : String(obj.follow_up_question || obj.next_question || "").trim();
      const turnEval = {
        round: roundNumber,
        round_score: roundScore,
        score_delta: delta,
        round_verdict: String(obj.round_verdict || (delta >= 0 ? "本轮追问回应有效" : "本轮暴露新的短板")).trim(),
        dimensions: dimsRes.dimensions,
        hit_points: toStringArray(obj.hit_points),
        missed_points: toStringArray(obj.missed_points),
        evaluation: (evalPart || "本轮追问已评估完毕。") + truncNote,
        better_answer_hint: String(obj.better_answer_hint || "").trim(),
        followup_intent: String(obj.followup_intent || "").trim(),
      };
      const finalReport = isFinalRound
        ? normalizeFinalReportPayload(obj.final_report, obj.final_summary || obj.summary || "")
        : null;
      const plainSummary = [
        evalPart ? `**第 ${roundNumber} 轮追问点评（${roundScore} 分）：**${evalPart}` : "",
        nextQ ? `**第 ${roundNumber + 1} 轮深度追问：**${nextQ}` : "",
        finalReport && finalReport.closing_summary ? `**终评总结：**${finalReport.closing_summary}` : "",
      ].filter(Boolean).join("\n\n");

      return {
        turnEval,
        nextQuestion: nextQ,
        nextIntent: turnEval.followup_intent || `第 ${roundNumber + 1} 轮架构压测`,
        finalReport,
        text: (plainSummary || String(rawText).trim()) + truncNote,
      };
    }

    const scoreMatch = String(rawText).match(/(?:round_score|本轮得分|得分|评分)[：:\s"*]*(\d{1,3})/i);
    const fallbackScore = scoreMatch ? clampScore(scoreMatch[1], prevScore) : prevScore;
    return {
      turnEval: {
        round: roundNumber,
        round_score: fallbackScore,
        score_delta: fallbackScore - prevScore,
        round_verdict: "文本降级解析",
        dimensions: normalizeDimensions(null, fallbackScore).dimensions,
        hit_points: [],
        missed_points: [],
        evaluation: String(rawText || "").trim() + truncNote,
        better_answer_hint: "",
        followup_intent: "",
      },
      nextQuestion: "",
      nextIntent: "",
      finalReport: isFinalRound ? normalizeFinalReportPayload(null, String(rawText || "").trim()) : null,
      text: String(rawText || "").trim() + truncNote,
    };
  }

  function computeComprehensiveAssessment(question, feedback, followUps, finalReportPayload, meta = {}) {
    const initialScore = feedback && Number.isFinite(Number(feedback.score)) ? clampScore(feedback.score, 60) : 60;
    const roundSeries = [{ round: 0, label: "首轮作答", score: initialScore, delta: 0 }];
    const turnEvals = [];

    (Array.isArray(followUps) ? followUps : []).forEach((msg) => {
      if (msg && msg.role === "interviewer" && msg.turnEval) {
        turnEvals.push(msg.turnEval);
        roundSeries.push({
          round: msg.turnEval.round || turnEvals.length,
          label: `追问第 ${msg.turnEval.round || turnEvals.length} 轮`,
          score: clampScore(msg.turnEval.round_score, initialScore),
          delta: Number(msg.turnEval.score_delta) || 0,
        });
      }
    });

    let overallScore = initialScore;
    let trendBonus = 0;
    let formulaText = `首轮加权得分 ${initialScore} 分（未进入追问轮）`;

    if (turnEvals.length > 0) {
      const followAvg = turnEvals.reduce((acc, te) => acc + clampScore(te.round_score, initialScore), 0) / turnEvals.length;
      const netTrend = clampScore(turnEvals[turnEvals.length - 1].round_score, initialScore) - initialScore;
      if (netTrend >= 8) trendBonus = 3;
      else if (netTrend >= 4) trendBonus = 2;
      else if (netTrend <= -10) trendBonus = -3;
      else if (netTrend <= -5) trendBonus = -2;
      overallScore = clampScore(Math.round(initialScore * 0.45 + followAvg * 0.55 + trendBonus), initialScore);
      const bonusStr = trendBonus > 0 ? ` + ${trendBonus}（追问拉升）` : trendBonus < 0 ? ` ${trendBonus}（追问掉分）` : "";
      formulaText = `首轮 ${initialScore}×45% + 追问均分 ${Math.round(followAvg)}×55%${bonusStr} = ${overallScore} 分`;
    }

    const baseDims = (feedback && feedback.dimensions) || normalizeDimensions(null, initialScore).dimensions;
    const latestTurnDims = turnEvals.length ? turnEvals[turnEvals.length - 1].dimensions : null;
    const overrideDims = meta.overrideDimensions || null;
    const finalDimensions = {};

    DIMENSIONS.forEach((dim) => {
      const d0 = baseDims[dim.id] || { score: initialScore, evidence: "" };
      const dLatest = (overrideDims && overrideDims[dim.id]) || (latestTurnDims && latestTurnDims[dim.id]) || null;
      const blended = dLatest ? clampScore(Math.round(d0.score * 0.4 + dLatest.score * 0.6), d0.score) : clampScore(d0.score, initialScore);
      finalDimensions[dim.id] = {
        score: blended,
        initialScore: clampScore(d0.score, initialScore),
        evidence: (dLatest && dLatest.evidence) || d0.evidence || "",
      };
    });

    const decision = mapHireDecision(overallScore);
    const levelCal = (finalReportPayload && finalReportPayload.level_calibration) || inferLevelCalibration(overallScore, question && question.difficulty);
    const sortedDims = DIMENSIONS.map((d) => ({ id: d.id, label: d.label, score: finalDimensions[d.id].score })).sort((a, b) => b.score - a.score);
    const report = normalizeFinalReportPayload(finalReportPayload);

    return {
      overallScore,
      initialScore,
      trendBonus,
      formulaText,
      roundsCompleted: turnEvals.length,
      roundSeries,
      dimensions: finalDimensions,
      decision,
      levelCalibration: levelCal,
      personaId: meta.personaId || "p8_architect",
      personaLabel: getPersona(meta.personaId).label,
      overallVerdict: report.overall_verdict || `${decision.short} · ${levelCal}`,
      topStrengths: report.top_strengths.length ? report.top_strengths : [`最强维度：${sortedDims[0].label}（${sortedDims[0].score} 分）`, ...(feedback && feedback.hit_points ? feedback.hit_points.slice(0, 2) : [])].slice(0, 3),
      criticalGaps: report.critical_gaps.length ? report.critical_gaps : [`最薄弱维度：${sortedDims[sortedDims.length - 1].label}（${sortedDims[sortedDims.length - 1].score} 分）`, ...(feedback && feedback.missed_points ? feedback.missed_points.slice(0, 2) : [])].slice(0, 3),
      actionPlan: report.action_plan.length ? report.action_plan : [
        `针对「${sortedDims[sortedDims.length - 1].label}」补齐量化指标与生产参数案例，复盘本题高分解析。`,
        "使用站内「工程计算器实验室」核验集群资源配额与延迟/成本取舍，沉淀 2 组可复述数字。",
        "3 天后切换不同面试官人设（如内核专家 / P8 架构师）再跑一轮压测验证提分。",
      ],
      closingSummary: report.closing_summary || `本次模拟共完成 ${turnEvals.length + 1} 轮评估，综合得分 ${overallScore} 分（${decision.label}），优势在「${sortedDims[0].label}」，建议重点补强「${sortedDims[sortedDims.length - 1].label}」。`,
      isDemo: Boolean(meta.isDemo),
      earlyConcluded: Boolean(meta.earlyConcluded),
    };
  }

  function analyzeAnswerSignals(question, answerText) {
    const text = String(answerText || "").trim();
    const len = text.length;
    const hasMetrics = /(\d+(?:\.\d+)?\s*(?:%|ms|s|秒|分钟|小时|天|qps|tps|mb|gb|tb|pb|万|亿|核|core|g\b|节点|分桶|并行度|条\/秒))/i.test(text);
    const hasTradeoff = /(权衡|取舍|对比|优缺点|vs|相比|牺牲|成本|roi|延迟|吞吐|一致性|最终一致|强一致|冷热分层)/i.test(text);
    const hasFault = /(兜底|降级|熔断|重试|幂等|回滚|监控|告警|checkpoint|savepoint|dlq|死信|补偿|演练|隔离|限流|反压)/i.test(text);
    const hasStructure = /(?:^|\n)\s*(?:[1-9][.、)]|[-*•]|#{1,3}\s|一、|二、|三、|首先|其次|最后|结论)/m.test(text) || text.split(/\n+/).length >= 3;

    const keyPoints = Array.isArray(question && question.key_points) ? question.key_points : [];
    const lower = text.toLowerCase();
    let kpHits = 0;
    keyPoints.forEach((kp) => {
      const tokens = String(kp || "").toLowerCase().match(/[a-z0-9_+#-]{3,}|[\u4e00-\u9fa5]{2,4}/g);
      if (!tokens || !tokens.length) return;
      const uniq = Array.from(new Set(tokens)).filter((t) => !/^(通过|进行|使用|问题|方案|需要|可以|实现|支持|以及|或者)$/.test(t));
      if (uniq.filter((t) => lower.includes(t)).length >= Math.min(2, Math.max(1, Math.ceil(uniq.length * 0.25)))) kpHits += 1;
    });

    return {
      charCount: len,
      kpHits,
      kpTotal: keyPoints.length,
      hasMetrics,
      hasTradeoff,
      hasFault,
      hasStructure,
      readiness: Math.min(100, (len >= 120 ? 20 : Math.round((len / 120) * 20)) + (hasMetrics ? 20 : 0) + (hasTradeoff ? 20 : 0) + (hasFault ? 20 : 0) + (hasStructure ? 20 : 0)),
    };
  }

  window.ForgeInterviewRubric = {
    TRACK_LABELS,
    DIMENSIONS,
    PERSONAS,
    DEPTH_PRESETS,
    getPersona,
    normalizeMaxRounds,
    clampScore,
    toStringArray,
    tryParseJsonLoose,
    normalizeDimensions,
    computeWeightedDimensionScore,
    mapHireDecision,
    inferLevelCalibration,
    getLatestTurnScore,
    normalizeFinalReportPayload,
    parseInitialAiGrading,
    parseFollowUpAiReply,
    computeComprehensiveAssessment,
    analyzeAnswerSignals,
  };
})();
