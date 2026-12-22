(() => {
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");
  const esc = (s) => (window.ForgeCore ? window.ForgeCore.escapeHtml(s) : String(s ?? ""));
  const md = (s) => (window.ForgeCore ? window.ForgeCore.renderInlineMarkdown(s) : esc(s));

  function buildRadarSvg(axes) {
    const n = axes.length || 6;
    const cx = 120;
    const cy = 112;
    const maxR = 76;
    const angleFor = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;

    const ringPolys = [0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const pts = [];
        for (let i = 0; i < n; i++) {
          const a = angleFor(i);
          pts.push(`${(cx + Math.cos(a) * maxR * ratio).toFixed(1)},${(cy + Math.sin(a) * maxR * ratio).toFixed(1)}`);
        }
        return `<polygon class="radar-ring" points="${pts.join(" ")}"></polygon>`;
      })
      .join("");

    const axisLines = axes
      .map((ax, i) => {
        const a = angleFor(i);
        const x2 = (cx + Math.cos(a) * maxR).toFixed(1);
        const y2 = (cy + Math.sin(a) * maxR).toFixed(1);
        const lx = (cx + Math.cos(a) * (maxR + 22)).toFixed(1);
        const ly = (cy + Math.sin(a) * (maxR + 18) + 4).toFixed(1);
        return `
          <line class="radar-axis" x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}"></line>
          <text class="radar-label" data-radar-topic="${esc(ax.topic)}" x="${lx}" y="${ly}" text-anchor="middle">${esc(ax.shortLabel)}</text>`;
      })
      .join("");

    const dataPts = axes.map((ax, i) => {
      const a = angleFor(i);
      const r = Math.max(10, (ax.pct / 100) * maxR);
      return {
        x: (cx + Math.cos(a) * r).toFixed(1),
        y: (cy + Math.sin(a) * r).toFixed(1),
      };
    });

    const polyStr = dataPts.map((p) => `${p.x},${p.y}`).join(" ");
    const dotsHtml = dataPts.map((p) => `<circle class="radar-dot" cx="${p.x}" cy="${p.y}" r="3.4"></circle>`).join("");

    return `
      <svg class="radar-svg" viewBox="0 0 240 224" role="img" aria-label="大数据六大能力维度掌握度雷达图">
        ${ringPolys}
        ${axisLines}
        <polygon class="radar-area" points="${polyStr}"></polygon>
        ${dotsHtml}
      </svg>`;
  }

  function renderCommandCenter(ctx) {
    const { kb, state } = ctx;
    const axes = window.ForgeCore?.computeCompetencyRadar?.(kb, state.progress) || [];
    const streak = window.ForgeCore?.getStudyStreak?.() || 0;
    const tel = window.ForgeCore?.loadTelemetry?.() || { reviewsDoneToday: 0 };
    const dueQueue = window.ForgeCore?.getDueReviewQueue?.(kb.questions, state.progress, 4) || [];
    const avgPct = axes.length ? Math.round(axes.reduce((s, a) => s + a.pct, 0) / axes.length) : 0;

    const legendRows = axes
      .map(
        (ax) => `
        <div class="radar-legend-row" data-radar-topic="${esc(ax.topic)}" title="点击进入「${esc(ax.topic)}」专题">
          <span>${esc(ax.shortLabel)}</span>
          <div style="display:flex;align-items:center;gap:8px;">
            <div class="radar-bar-track"><div class="radar-bar-fill" style="width:${ax.pct}%"></div></div>
            <strong class="tabular-num" style="min-width:34px;text-align:right;">${ax.pct}%</strong>
          </div>
        </div>`
      )
      .join("");

    const queueHtml = dueQueue.length
      ? dueQueue
          .map(
            (entry) => `
          <div class="review-queue-item digest-open-drawer-btn" data-target-tab="questions" data-target-id="${esc(entry.q.id)}">
            <div>
              <div class="review-queue-title">${esc(entry.q.title)}</div>
              <div class="review-queue-meta">
                <span class="badge">${esc(entry.q.topic)}</span>
                <span class="badge badge-neutral">${esc(entry.q.difficulty || "L2")}</span>
                <span>${esc(entry.reason)}</span>
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-xs">开刷 →</button>
          </div>`
          )
          .join("")
      : `<div class="empty-state" style="padding:18px;">全部可刷题已掌握！试试「随机抽题模拟面试」挑战深度追问。</div>`;

    return `
      <section class="cc-grid" aria-label="能力雷达与每日复习中枢">
        <div class="cc-panel">
          <div class="cc-panel-head">
            <div>
              <h2 class="cc-panel-title">${fi("radar")} 六维大数据能力雷达</h2>
              <p class="cc-panel-sub">综合题库掌握、避坑排查与实战学院完课实时更新（点击维度直达专题）</p>
            </div>
            <span class="badge badge-green tabular-num">综合 ${avgPct}%</span>
          </div>
          <div class="radar-wrap">
            ${buildRadarSvg(axes)}
            <div class="radar-legend">${legendRows}</div>
          </div>
        </div>

        <div class="cc-panel">
          <div class="cc-panel-head">
            <div>
              <h2 class="cc-panel-title">${fi("repeat")} 今日间隔复习与攻克队列</h2>
              <p class="cc-panel-sub">自动优先推送艾宾浩斯到期题、标记难点与高频大厂实战题</p>
            </div>
            <div class="backup-bar">
              <button type="button" class="btn btn-ghost btn-xs" id="exportProgressBackupBtn" title="导出本地进度、笔记与面试档案 JSON">${fi("exportIcon")} 导出备份</button>
              <button type="button" class="btn btn-ghost btn-xs" id="importProgressBackupBtn" title="从 JSON 备份恢复学习进度">${fi("importIcon")} 恢复</button>
              <input type="file" id="importProgressFileInput" accept=".json" class="hidden" />
            </div>
          </div>
          <div class="cc-metrics-strip">
            <div class="cc-mini-stat">
              <div class="cc-mini-stat-label">连续打卡天数</div>
              <div class="cc-mini-stat-val">${streak} 天</div>
            </div>
            <div class="cc-mini-stat">
              <div class="cc-mini-stat-label">今日已完成复盘</div>
              <div class="cc-mini-stat-val">${tel.reviewsDoneToday || 0} 题</div>
            </div>
            <div class="cc-mini-stat">
              <div class="cc-mini-stat-label">六大专题图解覆盖</div>
              <div class="cc-mini-stat-val">${(kb.diagrams || []).length} / 6</div>
            </div>
          </div>
          <div class="review-queue-list">${queueHtml}</div>
        </div>
      </section>

      <section class="lab-shortcut-strip" aria-label="大数据工程计算器快捷入口">
        <button type="button" class="lab-shortcut-card" data-open-lab="spark">
          <span class="lab-shortcut-head"><span>${fi("cpu")} Spark 调优计算器</span><span>→</span></span>
          <span class="lab-shortcut-desc">算准 Executor 内存配比、AQE 分区与倾斜风险，一键出 spark-submit</span>
        </button>
        <button type="button" class="lab-shortcut-card" data-open-lab="flink">
          <span class="lab-shortcut-head"><span>${fi("bolt")} Flink 反压模拟器</span><span>→</span></span>
          <span class="lab-shortcut-desc">实时推演 RocksDB 状态占用、CP 耗时与 DAG 算子 Busy 反压定位</span>
        </button>
        <button type="button" class="lab-shortcut-card" data-open-lab="lakehouse">
          <span class="lab-shortcut-head"><span>${fi("database")} 湖仓分桶与 FinOps</span><span>→</span></span>
          <span class="lab-shortcut-desc">Doris 1~10GB 黄金分桶测算、HDFS EC vs OSS 降本对比与 DDL 生成</span>
        </button>
        <button type="button" class="lab-shortcut-card" data-open-lab="matrix">
          <span class="lab-shortcut-head"><span>${fi("target")} 架构选型决策矩阵</span><span>→</span></span>
          <span class="lab-shortcut-desc">勾选业务约束，动态对比 Doris/StarRocks/CK 与 Paimon/Iceberg/Hudi</span>
        </button>
      </section>`;
  }

  function renderSingleDigestCard(d, ctx) {
    const { SEVERITY_LABELS, resolveDigestPitfall, resolveDigestPrompt, formatIssueDateShort } = ctx;
    const counts = d.counts || {};
    const trends = d.top_trends || [];
    const qs = d.must_practice_questions || [];
    const pf = resolveDigestPitfall(d);
    const pr = resolveDigestPrompt(d);
    const articles = d.articles || [];
    const diagrams = d.featured_diagrams || [];

    const vendorBadges = (d.vendor_breakdown || [])
      .map((v) => `<span class="badge badge-vendor-${esc(v.id)}">${esc(v.label)} (${v.count})</span>`)
      .join("");

    const trendsHtml = trends
      .map(
        (t) => `
        <div class="digest-trend-item">
          <div class="digest-trend-head">
            <span class="digest-rank-pill">趋势 0${t.rank}</span>
            <button type="button" class="badge badge-subtag digest-filter-subtag-btn" data-subtag="${esc(t.tag)}"># ${esc(t.tag)} (${t.asset_count})</button>
          </div>
          <p class="digest-trend-insight">${md(t.insight)}</p>
          <div class="digest-trend-meta">信源：${esc((t.vendors || []).join(" / "))}</div>
        </div>`
      )
      .join("");

    const questionsHtml = qs
      .map(
        (q, idx) => `
        <div class="digest-q-item">
          <div class="digest-q-top">
            <div>
              <div class="digest-q-title">
                <span class="digest-q-num">Q${idx + 1}</span>
                <span>${esc(q.title)}</span>
              </div>
              <div class="badges" style="margin-top: 6px;">
                <span class="badge badge-vendor-${esc(q.vendor_id || "community")}">${esc(q.vendor)}</span>
                <span class="badge">${esc(q.topic)}</span>
                <span class="badge badge-neutral">${esc(q.difficulty)}</span>
              </div>
            </div>
            <div class="digest-q-actions">
              <button type="button" class="btn btn-primary btn-xs digest-mock-btn" data-qid="${esc(q.id)}">${fi("interview")} 沉浸模拟面试</button>
              <button type="button" class="btn btn-ghost btn-xs digest-open-drawer-btn" data-target-tab="questions" data-target-id="${esc(q.id)}">${fi("eye")} 抽屉精读</button>
            </div>
          </div>
          <p class="section-text" style="margin-top: 8px; font-size: 0.85rem; color: var(--text-muted);">${md(q.scenario_preview)}</p>
        </div>`
      )
      .join("");

    const pitfallBoxHtml = pf
      ? `<div class="digest-pick-box digest-pick-pitfall">
           <div class="digest-pick-head">
             <span class="section-heading" style="margin:0;">${fi("pitfalls")} 本周最值得收藏的 1 条避坑</span>
             <span class="badge badge-${esc(pf.severity || "high")}">${esc(pf.severity_label || SEVERITY_LABELS[pf.severity] || pf.severity)}</span>
           </div>
           <h3 class="digest-pick-title">${esc(pf.title)}</h3>
           ${
             pf.locked
               ? `<p class="section-text" style="font-size:0.85rem; color: var(--text-muted);">${fi("lock")} 高阶避坑详情已加密，点击下方按钮输入密钥本地解码查看完整现象、根因与架构解法。</p>`
               : `<p class="section-text" style="font-size:0.85rem;"><strong>现象：</strong>${md(pf.symptom || "")}</p>
                  <p class="section-text" style="margin-top:6px; font-size:0.85rem;"><strong>解法：</strong>${md(pf.architectural_fix || "")}</p>`
           }
           <div class="digest-pick-footer">
             ${pf.source_url ? `<a href="${esc(pf.source_url)}" target="_blank" rel="noopener noreferrer" class="digest-source-link">${esc(pf.source_title || "")} ↗</a>` : `<span class="stat-sub">${esc(pf.source_title || "")}</span>`}
             <button type="button" class="btn btn-ghost btn-xs digest-open-drawer-btn" data-target-tab="pitfalls" data-target-id="${esc(pf.id)}">${pf.locked ? `${fi("key")} 密钥解锁查看 →` : "查看完整避坑 →"}</button>
           </div>
         </div>`
      : "";

    const promptBoxHtml = pr
      ? `<div class="digest-pick-box digest-pick-prompt">
           <div class="digest-pick-head">
             <span class="section-heading" style="margin:0;">${fi("prompts")} 本周最值得收藏的 1 套调优模板</span>
             <span class="badge badge-neutral">${esc(pr.topic || "调优模板")}</span>
           </div>
           <h3 class="digest-pick-title">${esc(pr.title)}</h3>
           ${
             pr.locked
               ? `<p class="section-text" style="font-size:0.85rem; color: var(--text-muted);">${fi("lock")} 高阶调优模板已加密，点击解锁后即可打开参数化工作台一键生成代码。</p>`
               : `<p class="section-text" style="font-size:0.85rem;"><strong>适用场景：</strong>${md(pr.use_case || "")}</p>
                  <pre class="prompt-pre digest-prompt-pre">${window.ForgeCore?.highlightVars?.(pr.template || "") || esc(pr.template || "")}</pre>`
           }
           <div class="digest-pick-footer">
             <button type="button" class="btn btn-primary btn-xs digest-copy-prompt-btn" data-prompt-id="${esc(pr.id)}">${pr.locked ? `${fi("key")} 解锁并复制模板` : `${fi("copy")} 一键复制模板`}</button>
             <button type="button" class="btn btn-ghost btn-xs digest-open-drawer-btn" data-target-tab="prompts" data-target-id="${esc(pr.id)}">${pr.locked ? `${fi("key")} 解锁详情 →` : "参数工作台 →"}</button>
           </div>
         </div>`
      : "";

    const diagramsStripHtml = diagrams.length
      ? `<div class="section-block">
           <div class="section-heading">${fi("diagrams")} 本周配套交互动态图解</div>
           <div class="digest-diagrams-row">
             ${diagrams
               .map(
                 (dg) =>
                   `<button type="button" class="btn btn-ghost btn-xs digest-jump-diagram-btn" data-diagram-id="${esc(dg.id)}">${fi("diagrams")} ${esc(dg.title)} →</button>`
               )
               .join("")}
           </div>
         </div>`
      : "";

    const previewArticles = articles.slice(0, 6);
    const articlesHtml = previewArticles
      .map(
        (a) => `
        <div class="digest-article-row">
          <div class="digest-article-main">
            <span class="vendor-dot dot-${esc(a.vendor_id || "community")}"></span>
            <a href="${esc(a.source_url)}" target="_blank" rel="noopener noreferrer" class="digest-article-link">${esc(a.source_title)} ↗</a>
          </div>
          <div class="digest-article-right">
            <span class="stat-sub">${a.counts.questions}题 / ${a.counts.prompts}模板 / ${a.counts.pitfalls}坑</span>
            <button type="button" class="btn btn-ghost btn-xs digest-filter-article-btn" data-article="${esc(a.source_title)}">${fi("search")} 精读</button>
          </div>
        </div>`
      )
      .join("");

    return `
      <article id="card-${esc(d.id)}" class="card digest-card" data-digest-id="${esc(d.id)}">
        <div class="digest-hero">
          <div class="digest-hero-top">
            <div class="badges">
              <span class="badge digest-issue-badge">${fi("digest")} ${esc(d.issue_label)}</span>
              <span class="badge badge-neutral">${esc(formatIssueDateShort(d))}</span>
              ${vendorBadges}
            </div>
          </div>
          <h2 class="digest-headline">${esc(d.headline)}</h2>
          <p class="section-text" style="font-size:0.88rem;">${md(d.summary)}</p>
          ${d.editor_note ? `<div class="evidence-box" style="margin-top:10px;"><strong>编者按：</strong>${md(d.editor_note)}</div>` : ""}
          <div class="digest-kpi-row">
            <div class="digest-kpi"><span class="digest-kpi-num">${counts.articles || 0}</span><span class="digest-kpi-label">收录原文</span></div>
            <div class="digest-kpi"><span class="digest-kpi-num">${counts.questions || 0}</span><span class="digest-kpi-label">场景题库</span></div>
            <div class="digest-kpi"><span class="digest-kpi-num">${counts.prompts || 0}</span><span class="digest-kpi-label">调优模板</span></div>
            <div class="digest-kpi"><span class="digest-kpi-num">${counts.pitfalls || 0}</span><span class="digest-kpi-label">生产避坑</span></div>
            <div class="digest-kpi"><span class="digest-kpi-num">${counts.diagrams || 0}</span><span class="digest-kpi-label">交互图解</span></div>
          </div>
        </div>

        <div class="section-block">
          <div class="section-heading">${fi("trend")} 本周 Top 3 核心趋势</div>
          <div class="digest-trends-grid">${trendsHtml}</div>
        </div>

        <div class="section-block">
          <div class="section-heading">${fi("questions")} 本周必刷 3 题</div>
          <div class="digest-q-list">${questionsHtml}</div>
        </div>

        <div class="digest-picks-grid">
          ${pitfallBoxHtml}
          ${promptBoxHtml}
        </div>

        ${diagramsStripHtml}

        <div class="section-block">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div class="section-heading" style="margin:0;">${fi("articles")} 本周精选原文（展示 ${previewArticles.length} / 共 ${articles.length} 篇）</div>
            <button type="button" class="btn btn-ghost btn-xs goto-articles-hub-btn" data-week="${esc(d.week_key)}">查看全部 ${articles.length} 篇原文归档 →</button>
          </div>
          <div class="digest-articles-list">${articlesHtml}</div>
        </div>
      </article>`;
  }

  function renderOverview(ctx) {
    const { kb, state, isLifecycleAllowed, filterListForTab, formatIssueDateShort, formatIssueMonthDay } = ctx;
    const activeQs = kb.questions.filter(isLifecycleAllowed);
    const qTotal = activeQs.length;
    const masteredCount = activeQs.filter((q) => state.progress.questions[q.id] === "mastered").length;
    const pct = qTotal ? Math.round((masteredCount / qTotal) * 100) : 0;
    const checkedCount = kb.pitfalls.filter((k) => Boolean(state.progress.pitfalls[k.id])).length;
    const mockStats = window.ForgeInterview?.getStats?.() || { totalAttempts: 0, attemptedQuestions: 0, avgScore: null };
    const avgText = mockStats.avgScore !== null && mockStats.avgScore !== undefined ? `${mockStats.avgScore} 分` : "--";
    const mockLine =
      mockStats.attemptedQuestions > 0
        ? `已练 ${mockStats.attemptedQuestions} 题 · 作答 ${mockStats.totalAttempts} 次 · 均分 ${avgText}`
        : `模拟作答 ${mockStats.totalAttempts} 次 · 均分 --`;

    const statsHtml = `
      <section class="stats-grid" aria-label="学习进度概览">
        <div class="stat-card">
          <div class="stat-label">行业场景题库</div>
          <div class="stat-row">
            <span id="statQuestions" class="stat-value tabular-num">${qTotal}</span>
            <span id="masteryBadge" class="stat-sub">已掌握 ${masteredCount}/${qTotal} (${pct}%)</span>
          </div>
          <div class="progress-bar"><div id="masteryFill" class="progress-fill" style="width: ${pct}%"></div></div>
        </div>
        <div class="stat-card">
          <div class="stat-label">调优与模板库</div>
          <div class="stat-row">
            <span id="statPrompts" class="stat-value tabular-num">${kb.prompts.length}</span>
            <span class="stat-sub">交互填参一键生成</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">生产避坑指南</div>
          <div class="stat-row">
            <span id="statPitfalls" class="stat-value tabular-num">${kb.pitfalls.length}</span>
            <span id="checkedPitfalls" class="stat-sub">已排查 ${checkedCount}/${kb.pitfalls.length} 条</span>
          </div>
        </div>
        <div class="stat-card stat-card-accent">
          <div class="stat-label">大厂大数据模拟面试</div>
          <div id="mockStatsLine" class="stat-mini-desc">${esc(mockLine)}</div>
          <button type="button" class="btn btn-primary btn-xs overview-random-quiz-btn">${fi("dice")} 随机抽题自测</button>
        </div>
      </section>
      ${renderCommandCenter(ctx)}
      ${window.ForgePrimer?.renderOverviewBanner?.() || ""}`;

    const digests = filterListForTab("overview");
    if (!digests.length) {
      return `${statsHtml}<div class="empty-state">暂无匹配的前沿周报期号。</div>`;
    }

    if (state.selectedDigestIdx >= digests.length) state.selectedDigestIdx = 0;
    const d = digests[state.selectedDigestIdx];

    const byYear = new Map();
    digests.forEach((item, idx) => {
      const yr = item.year || String(item.week_key || "").slice(0, 4) || "其他";
      if (!byYear.has(yr)) byYear.set(yr, []);
      byYear.get(yr).push({ item, idx });
    });

    const selectOptionsHtml =
      byYear.size > 1
        ? Array.from(byYear.entries())
            .map(
              ([yr, list]) =>
                `<optgroup label="${esc(yr)} 年">${list
                  .map(
                    ({ item, idx }) =>
                      `<option value="${idx}" ${idx === state.selectedDigestIdx ? "selected" : ""}>${esc(item.issue_label)} · ${esc(formatIssueMonthDay(item))}（${item.counts?.articles || 0} 篇）</option>`
                  )
                  .join("")}</optgroup>`
            )
            .join("")
        : digests
            .map(
              (item, idx) =>
                `<option value="${idx}" ${idx === state.selectedDigestIdx ? "selected" : ""}>${esc(item.issue_label)} · ${esc(formatIssueDateShort(item))}（${item.counts?.articles || 0} 篇）</option>`
            )
            .join("");

    const switcherHtml = `
      <div class="digest-switcher-bar">
        <div class="digest-switcher-left">
          <button type="button" class="btn btn-ghost btn-xs digest-prev-issue-btn" ${state.selectedDigestIdx >= digests.length - 1 ? "disabled" : ""}>← 上一期</button>
          <select id="digestIssueSelect" class="digest-issue-select" aria-label="选择前沿周报期号">${selectOptionsHtml}</select>
          <button type="button" class="btn btn-ghost btn-xs digest-next-issue-btn" ${state.selectedDigestIdx <= 0 ? "disabled" : ""}>下一期 →</button>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-xs ${state.digestViewMode === "single" ? "btn-primary" : "btn-ghost"} digest-mode-btn" data-mode="single">${fi("digest")} 本期详览</button>
          <button type="button" class="btn btn-xs ${state.digestViewMode === "archive" ? "btn-primary" : "btn-ghost"} digest-mode-btn" data-mode="archive">${fi("archive")} 往期归档 (${digests.length})</button>
          <button type="button" class="btn btn-xs btn-ghost share-digest-btn" data-digest-id="${esc(d.id)}">${fi("share")} 分享本期</button>
        </div>
      </div>`;

    if (state.digestViewMode === "archive") {
      const archiveRows = digests
        .map(
          (item, idx) => `
          <div class="index-row digest-archive-pick" data-issue-idx="${idx}">
            <div class="index-row-main">
              <div class="index-row-title-line">
                <span class="badge digest-issue-badge">${esc(item.issue_label)}</span>
                <span class="index-row-title">${esc(item.headline)}</span>
              </div>
              <div class="index-row-desc">${esc(formatIssueDateShort(item))} · ${(item.top_trends || []).map((t) => "#" + t.tag).join(" · ")}</div>
            </div>
            <div class="index-row-actions">
              <span class="stat-sub">${item.counts?.articles || 0}篇 / ${item.counts?.total_assets || 0}资产</span>
              <button type="button" class="btn btn-ghost btn-xs">查看本期 →</button>
            </div>
          </div>`
        )
        .join("");
      return `${statsHtml}${switcherHtml}<div class="index-list">${archiveRows}</div>`;
    }

    return `${statsHtml}${switcherHtml}${renderSingleDigestCard(d, ctx)}`;
  }

  window.ForgeOverview = {
    renderOverview,
    renderCommandCenter,
  };
})();
