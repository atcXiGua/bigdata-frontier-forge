(() => {
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");

  // In-memory UI state per lesson (step index & interactive widget selections)
  const uiState = {
    stepByLesson: {},
    ioCalc: {
      cols: { city: true, pay_amt: true, create_time: true, remark: false, address: false, select_all: false },
      days: 30,
    },
    metric: {
      atom: "pay_amt",
      period: "7d",
      modifier: "bj",
    },
  };

  const IO_COL_META = [
    { id: "city", label: "city (城市)", gb: 1.0, compress: 8 },
    { id: "pay_amt", label: "pay_amt (金额)", gb: 1.0, compress: 4 },
    { id: "create_time", label: "create_time (时间)", gb: 1.0, compress: 5 },
    { id: "remark", label: "buyer_remark (买家备注)", gb: 14.0, compress: 2.2 },
    { id: "address", label: "address_json (地址与优惠券)", gb: 28.0, compress: 2.0 },
  ];

  const DWD_SAMPLE_ORDERS = [
    { id: "1001", city: "北京", cityKey: "bj", user: "张三", amt: 200 },
    { id: "1002", city: "上海", cityKey: "sh", user: "李四", amt: 150 },
    { id: "1003", city: "北京", cityKey: "bj", user: "王五", amt: 60 },
  ];

  const METRIC_ATOMS = [
    { id: "pay_amt", label: "支付金额", sql: "SUM(pay_amt)", unit: "元", code: "pay_amt", rule: "已锁定 is_test=0 且 status='PAID'，去重后按真实支付口径求和" },
    { id: "ord_cnt", label: "有效订单数", sql: "COUNT(order_id)", unit: "单", code: "ord_cnt", rule: "已锁定 DWD 清洗后去重订单主键计数" },
    { id: "pay_uv", label: "下单人数", sql: "COUNT(DISTINCT user_id)", unit: "人", code: "pay_uv", rule: "按用户 ID 去重统计真实付款人数" },
  ];

  const METRIC_PERIODS = [
    { id: "1d", label: "近 1 天 (1d)", where: "ds = '20261231'", mult: 1 },
    { id: "7d", label: "近 7 天 (7d)", where: "ds BETWEEN '20261225' AND '20261231'", mult: 1 },
    { id: "30d", label: "近 30 天 (30d)", where: "ds BETWEEN '20261202' AND '20261231'", mult: 1 },
  ];

  const METRIC_MODIFIERS = [
    { id: "all", label: "全站不限", code: "all", where: "", filter: () => true },
    { id: "bj", label: "北京地区", code: "bj", where: "city = '北京'", filter: (r) => r.cityKey === "bj" },
    { id: "sh", label: "上海地区", code: "sh", where: "city = '上海'", filter: (r) => r.cityKey === "sh" },
    { id: "high", label: "高客单 (>=100元)", code: "high100", where: "pay_amt >= 100", filter: (r) => r.amt >= 100 },
  ];

  function renderMiniTable(tbl, esc) {
    if (!tbl || !Array.isArray(tbl.columns) || !Array.isArray(tbl.rows)) return "";
    const colTones = Array.isArray(tbl.col_tones) ? tbl.col_tones : [];
    const rowTones = Array.isArray(tbl.row_tones) ? tbl.row_tones : [];
    const rowNotes = Array.isArray(tbl.row_notes) ? tbl.row_notes : [];
    const hasNotes = rowNotes.some(Boolean);

    const headCells = tbl.columns
      .map((c, ci) => `<th class="${colTones[ci] ? `st-col-${esc(colTones[ci])}` : ""}">${esc(c)}</th>`)
      .join("");

    const bodyRows = tbl.rows
      .map((row, ri) => {
        const rTone = rowTones[ri] || "";
        const note = rowNotes[ri] || "";
        const tds = row
          .map((cell, ci) => {
            const cTone = colTones[ci] || "";
            return `<td class="${cTone ? `st-col-${esc(cTone)}` : ""}">${esc(cell)}</td>`;
          })
          .join("");
        const noteCell = hasNotes
          ? `<td class="st-row-note">${note ? `<span class="st-note-pill st-tone-${esc(rTone || "neutral")}">${esc(note)}</span>` : ""}</td>`
          : "";
        return `<tr class="${rTone ? `st-row-${esc(rTone)}` : ""}">${tds}${noteCell}</tr>`;
      })
      .join("");

    return `
      <div class="st-table-card">
        ${tbl.table_title ? `<div class="st-table-head">${fi("database")} <span>${esc(tbl.table_title)}</span></div>` : ""}
        <div class="st-table-scroll">
          <table class="st-mini-table">
            <thead><tr>${headCells}${hasNotes ? "<th>诊断标注</th>" : ""}</tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>
        </div>
      </div>`;
  }

  function renderIoCalcWidget(esc) {
    const st = uiState.ioCalc;
    const isAll = Boolean(st.cols.select_all);
    const days = st.days;
    const dayRatio = days / 365;
    const mysqlGb = 100.0;
    const mysqlSec = +(mysqlGb * 1.86).toFixed(1);

    let olapRawGb = 0;
    let olapCompressedGb = 0;
    if (isAll) {
      olapRawGb = 100.0 * dayRatio;
      olapCompressedGb = (100.0 / 2.2) * dayRatio;
    } else {
      IO_COL_META.forEach((c) => {
        if (st.cols[c.id]) {
          olapRawGb += c.gb * dayRatio;
          olapCompressedGb += (c.gb / c.compress) * dayRatio;
        }
      });
    }
    if (olapRawGb <= 0) {
      olapRawGb = 0.01;
      olapCompressedGb = 0.005;
    }
    const olapSec = Math.max(0.08, +(olapCompressedGb * 0.55).toFixed(2));
    const speedup = Math.max(1, Math.round(mysqlSec / olapSec));
    const olapBarPct = Math.min(100, Math.max(2, Math.round((olapCompressedGb / mysqlGb) * 100)));

    const colPills = IO_COL_META.map((c) => {
      const on = isAll || Boolean(st.cols[c.id]);
      return `<button type="button" class="st-chip ${on ? "is-active" : ""}" data-st-iocol="${esc(c.id)}">${on ? `${fi("check")} ` : "+ "}${esc(c.label)}</button>`;
    }).join("");

    const dayPills = [
      { d: 1, label: "查昨天 (1天)" },
      { d: 30, label: "查近 1 个月 (30天)" },
      { d: 365, label: "查全年 (365天)" },
    ]
      .map((x) => `<button type="button" class="st-chip ${days === x.d ? "is-active" : ""}" data-st-iodays="${x.d}">${esc(x.label)}</button>`)
      .join("");

    const warnHtml = isAll
      ? `<div class="st-widget-alert is-bad"><strong>踩中大厂红线：</strong>你点了 <code>SELECT *</code>！列存被迫把 100 列全读出来，列裁剪瞬间失效，扫描量暴涨到 ${olapCompressedGb.toFixed(1)} GB。</div>`
      : st.cols.address || st.cols.remark
        ? `<div class="st-widget-alert is-warn"><strong>注意大文本列：</strong>加上备注/地址 JSON 后扫描量立刻翻了十几倍——分析聚合只查必需字段。</div>`
        : `<div class="st-widget-alert is-ok"><strong>列裁剪 + ZoneMap 生效：</strong>跳过无关列与非目标日期分区，实际只读 <strong>${olapCompressedGb.toFixed(2)} GB</strong>，提速约 <strong>${speedup}x</strong>。</div>`;

    return `
      <div class="st-widget-box">
        <div class="st-widget-head">
          <span class="st-widget-badge">${fi("flask")} 亲手试一试 · 3 秒算清硬盘账</span>
          <h4>勾选你想查的字段和时间范围，看扫描量怎么变化</h4>
        </div>
        <div class="st-widget-controls">
          <div class="st-ctrl-row">
            <span class="st-ctrl-label">1. 选择查询字段</span>
            <div class="st-chip-group">
              ${colPills}
              <button type="button" class="st-chip st-chip-danger ${isAll ? "is-active" : ""}" data-st-iocol="select_all">${isAll ? `${fi("check")} ` : ""}SELECT * (全表 100 列)</button>
            </div>
          </div>
          <div class="st-ctrl-row">
            <span class="st-ctrl-label">2. 选择查询时间</span>
            <div class="st-chip-group">${dayPills}</div>
          </div>
        </div>
        <div class="st-io-compare">
          <div class="st-io-card is-bad">
            <div class="st-io-top"><span>MySQL 行存（整行全扫）</span><strong>${mysqlGb.toFixed(1)} GB · ~${mysqlSec} 秒</strong></div>
            <div class="st-io-track"><div class="st-io-fill is-bad" style="width:100%"></div></div>
            <div class="st-io-sub">100 列绑在同一个数据页里，只查 3 列也得把全表扛进内存</div>
          </div>
          <div class="st-io-card is-ok">
            <div class="st-io-top"><span>OLAP 列存（列裁剪 + 压缩 + 跳分区）</span><strong>${olapCompressedGb.toFixed(2)} GB · ~${olapSec} 秒</strong></div>
            <div class="st-io-track"><div class="st-io-fill is-ok" style="width:${olapBarPct}%"></div></div>
            <div class="st-io-sub">压缩前仅需读 ${olapRawGb.toFixed(2)} GB，压缩后 ${olapCompressedGb.toFixed(2)} GB（相对行存提速 ${speedup}x）</div>
          </div>
        </div>
        ${warnHtml}
      </div>`;
  }

  function renderMetricBuilderWidget(esc) {
    const sel = uiState.metric;
    const atom = METRIC_ATOMS.find((x) => x.id === sel.atom) || METRIC_ATOMS[0];
    const period = METRIC_PERIODS.find((x) => x.id === sel.period) || METRIC_PERIODS[1];
    const mod = METRIC_MODIFIERS.find((x) => x.id === sel.modifier) || METRIC_MODIFIERS[1];

    const matched = DWD_SAMPLE_ORDERS.filter(mod.filter);
    let calcVal = "0";
    if (atom.id === "pay_amt") {
      calcVal = `${matched.reduce((acc, r) => acc + r.amt, 0).toFixed(2)} 元`;
    } else if (atom.id === "ord_cnt") {
      calcVal = `${matched.length} 单`;
    } else {
      const uniq = new Set(matched.map((r) => r.user));
      calcVal = `${uniq.size} 人`;
    }

    const derivedCn = `${period.label.replace(/\s*\(.+\)/, "")} · ${mod.label} · ${atom.label}`;
    const derivedCol = `dws_trd_${mod.code}_${atom.code}_${period.id}`;
    const whereClause = mod.where ? `${period.where}\n  AND ${mod.where}   -- [积木3: 业务限定/修饰词]` : `${period.where}   -- [积木2: 时间周期]`;
    const sqlText = `-- 派生指标：${derivedCn} (${derivedCol})\nSELECT ${atom.sql} AS ${derivedCol}   -- [积木1: 原子指标]\nFROM dwd_trd_pay_order_di\nWHERE ${whereClause};`;

    const sampleRowsHtml = DWD_SAMPLE_ORDERS.map((r) => {
      const hit = mod.filter(r);
      return `<tr class="${hit ? "st-row-ok" : "st-row-dim"}">
        <td>${esc(r.id)}</td><td>${esc(r.city)}</td><td>${esc(r.user)}</td><td>${r.amt.toFixed(2)}</td>
        <td><span class="st-note-pill ${hit ? "st-tone-ok" : "st-tone-dim"}">${hit ? "命中参与计算" : "被业务限定排除"}</span></td>
      </tr>`;
    }).join("");

    return `
      <div class="st-widget-box">
        <div class="st-widget-head">
          <span class="st-widget-badge">${fi("layers")} 互动拆解 · OneData 指标乐高拼装器</span>
          <h4>点选 3 块积木，30 秒彻底看懂“原子指标 + 时间周期 + 修饰限定 = 派生指标”</h4>
        </div>
        <div class="st-widget-controls">
          <div class="st-ctrl-row">
            <span class="st-ctrl-label">积木 1 · 原子指标<small>（核心算什么，全公司只定义 1 次）</small></span>
            <div class="st-chip-group">
              ${METRIC_ATOMS.map((a) => `<button type="button" class="st-chip ${a.id === atom.id ? "is-active" : ""}" data-st-matom="${esc(a.id)}">${esc(a.label)} <code>${esc(a.sql)}</code></button>`).join("")}
            </div>
          </div>
          <div class="st-ctrl-row">
            <span class="st-ctrl-label">积木 2 · 时间周期<small>（统计多久的数据）</small></span>
            <div class="st-chip-group">
              ${METRIC_PERIODS.map((p) => `<button type="button" class="st-chip ${p.id === period.id ? "is-active" : ""}" data-st-mperiod="${esc(p.id)}">${esc(p.label)}</button>`).join("")}
            </div>
          </div>
          <div class="st-ctrl-row">
            <span class="st-ctrl-label">积木 3 · 业务限定/修饰词<small>（圈定哪批地区或人群）</small></span>
            <div class="st-chip-group">
              ${METRIC_MODIFIERS.map((m) => `<button type="button" class="st-chip ${m.id === mod.id ? "is-active" : ""}" data-st-mmod="${esc(m.id)}">${esc(m.label)}</button>`).join("")}
            </div>
          </div>
        </div>

        <div class="st-metric-result">
          <div class="st-metric-formula">
            <span class="st-lego st-lego-p">${esc(period.label.replace(/\s*\(.+\)/, ""))}</span>
            <span class="st-lego-plus">+</span>
            <span class="st-lego st-lego-m">${esc(mod.label)}</span>
            <span class="st-lego-plus">+</span>
            <span class="st-lego st-lego-a">${esc(atom.label)}</span>
            <span class="st-lego-plus">=</span>
            <strong class="st-lego-out">${esc(derivedCn)}</strong>
          </div>
          <div class="st-metric-kpis">
            <div class="st-mkpi"><span>大厂标准字段名</span><code>${esc(derivedCol)}</code></div>
            <div class="st-mkpi is-highlight"><span>用刚才 3 条 DWD 干净订单实算结果</span><strong>${esc(calcVal)}</strong></div>
          </div>
          <div class="st-metric-rule">${fi("info")} <strong>口径锁死说明：</strong>${esc(atom.rule)}</div>
          <div class="st-metric-grid">
            <div class="st-table-scroll">
              <table class="st-mini-table">
                <thead><tr><th>order_id</th><th>城市</th><th>用户</th><th>pay_amt</th><th>是否命中</th></tr></thead>
                <tbody>${sampleRowsHtml}</tbody>
              </table>
            </div>
            <pre class="st-sql-pre"><code>${esc(sqlText)}</code></pre>
          </div>
        </div>
      </div>`;
  }

  function renderStoryLesson(ctx) {
    const { lesson, lessons, prev, next, done, pState, linked, activeAssetKind, matchedDiag, deps, labApi } = ctx;
    const esc = (s) => (deps.escapeHtml ? deps.escapeHtml(s) : String(s || ""));
    const md = (s) => (deps.renderInlineMarkdown ? deps.renderInlineMarkdown(s) : esc(s));
    const st = lesson.story || {};
    const inc = st.incident || {};
    const walk = st.walkthrough || {};
    const steps = Array.isArray(walk.steps) ? walk.steps : [];
    const curStepIdx = Math.min(Math.max(0, uiState.stepByLesson[lesson.id] || 0), Math.max(0, steps.length - 1));
    const curStep = steps[curStepIdx] || null;
    const hook = st.next_hook || {};

    const picked = pState.quiz[lesson.id];
    const hasAnswered = typeof picked === "number";
    const qc = lesson.quick_check || {};
    const isCorrect = hasAnswered && picked === qc.answer_index;

    const metricsHtml = (inc.metrics || [])
      .map(
        (m) => `<div class="st-kpi-card st-tone-${esc(m.tone || "neutral")}">
          <div class="st-kpi-label">${esc(m.label)}</div>
          <div class="st-kpi-val">${esc(m.value)}</div>
        </div>`
      )
      .join("");

    const stepTabsHtml = steps
      .map(
        (s, i) => `<button type="button" class="st-step-tab ${i === curStepIdx ? "is-active" : ""} ${i < curStepIdx ? "is-visited" : ""}" data-st-step-lesson="${esc(lesson.id)}" data-st-step-idx="${i}">
          <span class="st-step-num">${i + 1}</span>
          <span>${esc(s.tab)}</span>
        </button>`
      )
      .join("");

    const stepBodyHtml = curStep
      ? `<div class="st-step-stage">
          <div class="st-step-head">
            <h4 class="st-step-title">${esc(curStep.headline)}</h4>
            ${curStep.badge ? `<span class="st-step-badge">${esc(curStep.badge)}</span>` : ""}
          </div>
          <p class="st-step-explain">${md(curStep.explain)}</p>
          ${renderMiniTable(curStep, esc)}
          ${curStep.callout ? `<div class="st-step-callout">${fi("bulb")} <span>${md(curStep.callout)}</span></div>` : ""}
          ${
            curStep.sql
              ? `<details class="st-sql-fold">
                  <summary>${fi("code")} 查看这一步的真实 SQL（仅 ${curStep.sql.split("\n").length} 行，按需展开）</summary>
                  <pre class="st-sql-pre"><code>${esc(curStep.sql)}</code></pre>
                </details>`
              : ""
          }
          <div class="st-step-pager">
            <button type="button" class="btn btn-ghost btn-xs" ${curStepIdx === 0 ? "disabled" : ""} data-st-step-lesson="${esc(lesson.id)}" data-st-step-idx="${curStepIdx - 1}">← 上一步</button>
            <span class="st-step-counter">第 ${curStepIdx + 1} / ${steps.length} 步</span>
            <button type="button" class="btn btn-primary btn-xs" ${curStepIdx >= steps.length - 1 ? "disabled" : ""} data-st-step-lesson="${esc(lesson.id)}" data-st-step-idx="${curStepIdx + 1}">下一步 →</button>
          </div>
        </div>`
      : "";

    const widgetHtml =
      st.widget_type === "io_calc"
        ? renderIoCalcWidget(esc)
        : st.widget_type === "metric_builder"
          ? renderMetricBuilderWidget(esc)
          : "";

    const optionsHtml = (qc.options || [])
      .map((opt, i) => {
        let cls = "primer-quiz-opt";
        if (hasAnswered) cls += i === qc.answer_index ? " is-correct" : i === picked ? " is-wrong" : "";
        return `<button type="button" class="${cls}" data-quiz-lesson="${esc(lesson.id)}" data-quiz-idx="${i}">
          <span class="primer-opt-letter">${String.fromCharCode(65 + i)}</span><span>${esc(opt)}</span>
        </button>`;
      })
      .join("");

    const quizFeedbackHtml = hasAnswered
      ? `<div class="primer-quiz-feedback ${isCorrect ? "ok" : "warn"}">
          <strong>${isCorrect ? `${fi("checkCircle", "fi-ok")} 答对了！` : `${fi("bulb", "fi-warn")} 换个角度想：`}</strong>
          <span>${md(qc.explanation || "")}</span>
        </div>`
      : "";

    const linkedHtml = labApi.renderLinkedAssetCards ? labApi.renderLinkedAssetCards(linked, activeAssetKind, esc) : "";
    const tutorHtml = labApi.renderTutorCard ? labApi.renderTutorCard(lesson, esc) : "";

    return `
      <article class="primer-reader st-reader">
        <div class="primer-reader-bar">
          <button type="button" class="btn btn-ghost btn-sm primer-back-hub-btn">← 返回学院课程表</button>
          <div class="primer-reader-meta">${esc(st.series_tag || `${lesson.stage || "S0"} · 第 ${lesson.order} 课`)} · 约 ${lesson.reading_minutes || 6} 分钟</div>
          <button type="button" class="btn ${done ? "btn-ghost" : "btn-primary"} btn-sm primer-toggle-done-btn" data-lesson-id="${esc(lesson.id)}">
            ${done ? `${fi("checkCircle", "fi-ok")} 已标记学完` : "标记本课已学"}
          </button>
        </div>

        <header class="st-hero">
          <div class="st-series-pill">${fi("play")} ${esc(st.series_tag || "连续剧实战课")}</div>
          <h2 class="st-title">${esc(lesson.title)}</h2>
          <p class="st-bridge">${md(st.recap_bridge || lesson.subtitle || "")}</p>
        </header>

        <section class="st-act">
          <div class="st-act-tag">第 1 幕 · 真实翻车现场</div>
          <h3 class="st-act-title">${esc(inc.title || "")}</h3>
          <p class="st-act-lead">${md(inc.narrative || "")}</p>
          ${renderMiniTable(inc, esc)}
          ${metricsHtml ? `<div class="st-kpi-grid">${metricsHtml}</div>` : ""}
          ${inc.core_question ? `<div class="st-question-banner">${fi("target")} <span><strong>本集核心问题：</strong>${md(inc.core_question)}</span></div>` : ""}
        </section>

        <section class="st-act">
          <div class="st-act-tag">第 2 幕 · 同一批数据分步拆解（一次只看 1 步）</div>
          <h3 class="st-act-title">${esc(walk.title || "")}</h3>
          ${walk.subtitle ? `<p class="st-act-lead">${esc(walk.subtitle)}</p>` : ""}
          <div class="st-step-tabs" role="tablist">${stepTabsHtml}</div>
          ${stepBodyHtml}
          ${widgetHtml}
        </section>

        <section class="st-act st-act-quiz">
          <div class="st-act-tag">第 3 幕 · 1 分钟场景检验</div>
          <h3 class="st-act-title">遇到这个需求，你真的会改了吗？</h3>
          <p class="primer-quiz-q">${md(qc.question || "")}</p>
          <div class="primer-quiz-options">${optionsHtml}</div>
          ${quizFeedbackHtml}
        </section>

        <section class="st-act st-act-hook">
          <div class="st-act-tag">第 4 幕 · 下集预告（为什么还要继续学）</div>
          <p class="st-hook-done">${fi("checkCircle", "fi-ok")} <span>${md(hook.summary || "")}</span></p>
          <div class="st-hook-cliff">
            <strong>新的麻烦来了：</strong>${md(hook.cliffhanger || "")}
          </div>
          <div class="st-hook-actions">
            ${prev ? `<button type="button" class="btn btn-ghost btn-sm primer-nav-lesson-btn" data-lesson-id="${esc(prev.id)}">← 回看第 ${prev.order} 课</button>` : `<span></span>`}
            ${
              next
                ? `<button type="button" class="btn btn-primary btn-sm primer-complete-next-btn" data-cur-id="${esc(lesson.id)}" data-next-id="${esc(next.id)}">${fi("play")} ${esc(hook.next_cta || `进入第 ${next.order} 课 →`)}</button>`
                : `<button type="button" class="btn btn-primary btn-sm primer-complete-finish-btn" data-cur-id="${esc(lesson.id)}">${fi("trophy")} 完成本课</button>`
            }
          </div>
        </section>

        <section class="st-optional-drawer">
          <div class="st-optional-hint">以下内容默认折叠，不强迫一次看完——需要复习图解或刷面试题时再点开</div>
          ${
            matchedDiag && deps.renderDiagram
              ? `<details class="st-fold-panel">
                  <summary>${fi("diagrams")} 展开交互式架构全景图解（${esc(matchedDiag.title)}）</summary>
                  <div class="st-fold-body">${deps.renderDiagram(matchedDiag)}</div>
                </details>`
              : ""
          }
          <details class="st-fold-panel">
            <summary>${fi("target")} 展开本课配套真题 / 模板 / 避坑（${linked.questions.length} 题 · ${linked.prompts.length} 模板 · ${linked.pitfalls.length} 避坑）</summary>
            <div class="st-fold-body">
              <div class="primer-asset-tabs" style="margin-bottom:12px;">
                <button type="button" class="btn btn-xs ${activeAssetKind === "questions" ? "btn-primary" : "btn-ghost"} primer-asset-tab-btn" data-asset-kind="questions">${fi("questions")} 面试题 (${linked.questions.length})</button>
                <button type="button" class="btn btn-xs ${activeAssetKind === "prompts" ? "btn-primary" : "btn-ghost"} primer-asset-tab-btn" data-asset-kind="prompts">${fi("prompts")} 调优模板 (${linked.prompts.length})</button>
                <button type="button" class="btn btn-xs ${activeAssetKind === "pitfalls" ? "btn-primary" : "btn-ghost"} primer-asset-tab-btn" data-asset-kind="pitfalls">${fi("pitfalls")} 避坑 (${linked.pitfalls.length})</button>
              </div>
              <div class="primer-asset-list">${linkedHtml}</div>
            </div>
          </details>
          ${
            tutorHtml
              ? `<details class="st-fold-panel">
                  <summary>${fi("message")} 展开 AI 结对导师提问 Prompt</summary>
                  <div class="st-fold-body">${tutorHtml}</div>
                </details>`
              : ""
          }
        </section>
      </article>`;
  }

  function handleClick(target, deps) {
    const stepBtn = target.closest("[data-st-step-lesson]");
    if (stepBtn && !stepBtn.disabled) {
      const lid = stepBtn.dataset.stStepLesson;
      const idx = Number(stepBtn.dataset.stStepIdx);
      if (Number.isFinite(idx) && idx >= 0) {
        uiState.stepByLesson[lid] = idx;
        deps.renderContent?.();
        return true;
      }
    }
    const ioCol = target.closest("[data-st-iocol]");
    if (ioCol) {
      const key = ioCol.dataset.stIocol;
      if (key === "select_all") {
        uiState.ioCalc.cols.select_all = !uiState.ioCalc.cols.select_all;
      } else {
        uiState.ioCalc.cols.select_all = false;
        uiState.ioCalc.cols[key] = !uiState.ioCalc.cols[key];
      }
      deps.renderContent?.();
      return true;
    }
    const ioDays = target.closest("[data-st-iodays]");
    if (ioDays) {
      uiState.ioCalc.days = Number(ioDays.dataset.stIodays) || 30;
      deps.renderContent?.();
      return true;
    }
    const mAtom = target.closest("[data-st-matom]");
    if (mAtom) {
      uiState.metric.atom = mAtom.dataset.stMatom;
      deps.renderContent?.();
      return true;
    }
    const mPeriod = target.closest("[data-st-mperiod]");
    if (mPeriod) {
      uiState.metric.period = mPeriod.dataset.stMperiod;
      deps.renderContent?.();
      return true;
    }
    const mMod = target.closest("[data-st-mmod]");
    if (mMod) {
      uiState.metric.modifier = mMod.dataset.stMmod;
      deps.renderContent?.();
      return true;
    }
    return false;
  }

  window.ForgePrimerStory = {
    renderStoryLesson,
    handleClick,
    renderWidget(type, esc) {
      if (type === "io_calc") return renderIoCalcWidget(esc);
      if (type === "metric_builder") return renderMetricBuilderWidget(esc);
      return "";
    },
  };
})();
