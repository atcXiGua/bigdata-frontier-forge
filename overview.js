(() => {
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");
  const esc = (s) => (window.ForgeCore ? window.ForgeCore.escapeHtml(s) : String(s ?? ""));
  const md = (s) => (window.ForgeCore ? window.ForgeCore.renderInlineMarkdown(s) : esc(s));

  function renderEditorialHero(stats, kb) {
    const issueNum = String((kb.digests || []).length || 1).padStart(2, "0");
    return `
      <section class="ed-hero" aria-label="站点导览">
        <div class="ed-hero-main">
          <span class="ed-eyebrow">BIGDATA ENGINEERING · 大数据工程知识体系</span>
          <h1 class="ed-hero-title">面向大数据研发的<br />结构化知识书架与工程实战</h1>
          <p class="ed-hero-desc">
            前置原理与组件机制沉淀于 ${stats.bookCount} 册独立知识书架（${stats.chapterCount} 章），离线 / 实时 / 湖仓 / 数据治理 4 大战域 ${stats.practiceCount} 篇生产实践与 ${stats.projectCount} 个综合项目聚焦真实选型与落地细节。
          </p>
          <div class="ed-hero-actions">
            <button type="button" class="btn btn-primary" data-overview-nav="primer">${fi("articles")} 进入知识书架 →</button>
            <button type="button" class="btn btn-ghost" data-overview-nav="practice">${fi("target")} 看工程实战</button>
          </div>
        </div>

        <aside class="ed-bookplate" aria-label="书房藏书票与进度">
          <div class="ed-bookplate-head">
            <span>EX LIBRIS · 卷 ${issueNum}</span>
            <span class="ed-bookplate-dot" aria-hidden="true"></span>
          </div>
          <svg viewBox="0 0 240 116" class="ed-bookplate-svg" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <rect x="10" y="10" width="220" height="96" rx="3" stroke="currentColor" stroke-opacity="0.2" stroke-width="1" />
            <polygon points="120,24 172,44 120,64 68,44" stroke="var(--accent)" stroke-width="1.25" />
            <polyline points="68,60 120,80 172,60" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.15" />
            <polyline points="68,74 120,94 172,74" stroke="currentColor" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="3 3" />
            <circle cx="120" cy="44" r="3" fill="var(--accent)" />
          </svg>
          <p class="ed-bookplate-quote">“先用书架把概念与机制学准，再在工程实战里做权衡与落地。”</p>
          <div class="ed-bookplate-stats">
            <div class="ed-bp-stat">
              <span class="ed-bp-num">${stats.bookCount} 册</span>
              <span class="ed-bp-label">知识书架</span>
            </div>
            <div class="ed-bp-stat">
              <span class="ed-bp-num">${stats.practiceCount + stats.projectCount} 篇</span>
              <span class="ed-bp-label">工程实战</span>
            </div>
            <div class="ed-bp-stat">
              <span class="ed-bp-num">${stats.streak} 天</span>
              <span class="ed-bp-label">连续打卡</span>
            </div>
          </div>
        </aside>
      </section>`;
  }

  function renderIntentRouter(stats) {
    return `
      <section class="ed-intent-section" aria-label="按目标快速开始">
        <div class="ed-section-head">
          <h2 class="ed-section-title">按你的当前需求进入</h2>
        </div>
        <div class="ed-intent-grid">
          <article class="ed-intent-card" data-intent="learn">
            <div class="ed-intent-top">
              <span class="ed-intent-step">01 · 补齐原理与规范</span>
              <span class="ed-intent-stat">${stats.bookCount} 册 · ${stats.chapterCount} 章</span>
            </div>
            <h3 class="ed-intent-title">系统查阅底层概念与组件机制</h3>
            <p class="ed-intent-desc">数仓建模、数据治理、Spark、Flink、Paimon、Doris 独立成书，按目录精准查读，不混杂业务噪声。</p>
            <div class="ed-intent-actions">
              <button type="button" class="btn btn-primary btn-xs" data-overview-nav="primer" data-track-intent="learn_primer">${fi("articles")} 打开知识书架</button>
            </div>
          </article>

          <article class="ed-intent-card" data-intent="practice">
            <div class="ed-intent-top">
              <span class="ed-intent-step">02 · 看生产选型与落地</span>
              <span class="ed-intent-stat">${stats.practiceCount} 篇实践 · ${stats.projectCount} 项目</span>
            </div>
            <h3 class="ed-intent-title">离线 / 实时 / 湖仓 / 数据治理实战</h3>
            <p class="ed-intent-desc">聚焦真实业务痛点、A/B/C 方案权衡、拓扑与生产 SQL/DDL 实现细节，概念按需单向查书。</p>
            <div class="ed-intent-actions">
              <button type="button" class="btn btn-primary btn-xs" data-overview-nav="practice" data-track-intent="learn_scenarios">${fi("target")} 进入工程实战</button>
            </div>
          </article>

          <article class="ed-intent-card" data-intent="troubleshoot">
            <div class="ed-intent-top">
              <span class="ed-intent-step">03 · 排障速查与模拟面试</span>
              <span class="ed-intent-stat">${stats.totalAssets} 条速查资产</span>
            </div>
            <h3 class="ed-intent-title">查避坑、调优模板、算参数或模考</h3>
            <p class="ed-intent-desc">遇到倾斜、反压、分桶或账单告警时快速检索模板与计算器；求职冲刺直接进入多轮追问模拟面试。</p>
            <div class="ed-intent-actions">
              <button type="button" class="btn btn-primary btn-xs" data-overview-nav="all" data-track-intent="ops_pitfalls">${fi("all")} 工具与速查</button>
              <button type="button" class="btn btn-ghost btn-xs" data-overview-nav="interview" data-track-intent="interview_mock">${fi("interview")} 模拟面试</button>
            </div>
          </article>
        </div>
      </section>`;
  }

  function renderEditorialModules(stats) {
    return `
      <section class="ed-modules-grid" aria-label="四大核心栏目">
        <button type="button" class="ed-module-card" data-overview-nav="primer">
          <div class="ed-module-top">
            <span>${fi("articles")}</span>
            <span class="ed-module-code">BOOKS</span>
          </div>
          <div>
            <h2 class="ed-module-title">知识书架</h2>
            <div class="ed-module-metric">${stats.bookCount} 册独立手册 · ${stats.chapterCount} 章</div>
          </div>
        </button>

        <button type="button" class="ed-module-card" data-overview-nav="practice">
          <div class="ed-module-top">
            <span>${fi("target")}</span>
            <span class="ed-module-code">PRACTICE</span>
          </div>
          <div>
            <h2 class="ed-module-title">工程实战</h2>
            <div class="ed-module-metric">4 大战域 ${stats.practiceCount} 篇 · ${stats.projectCount} 综合项目</div>
          </div>
        </button>

        <button type="button" class="ed-module-card" data-overview-nav="all">
          <div class="ed-module-top">
            <span>${fi("all")}</span>
            <span class="ed-module-code">TOOLS</span>
          </div>
          <div>
            <h2 class="ed-module-title">工具与速查</h2>
            <div class="ed-module-metric">计算器 · 避坑 · 模板 · 真题 (${stats.totalAssets})</div>
          </div>
        </button>

        <button type="button" class="ed-module-card" data-overview-nav="interview">
          <div class="ed-module-top">
            <span>${fi("interview")}</span>
            <span class="ed-module-code">MOCK</span>
          </div>
          <div>
            <h2 class="ed-module-title">模拟面试</h2>
            <div class="ed-module-metric">${stats.qTotal} 道真题 · 五维追问评估</div>
          </div>
        </button>
      </section>`;
  }

  function renderEditorialRadar(ctx) {
    const { kb, state } = ctx;
    const axes = window.ForgeCore?.computeCompetencyRadar?.(kb, state.progress) || [];
    const avgPct = axes.length ? Math.round(axes.reduce((s, a) => s + a.pct, 0) / axes.length) : 0;

    const rowsHtml = axes
      .map(
        (ax) => `
        <button type="button" class="ed-radar-item" data-radar-topic="${esc(ax.topic)}" title="点击进入「${esc(ax.topic)}」专题">
          <div class="ed-radar-top">
            <span class="ed-radar-name">${esc(ax.topic)}</span>
            <span class="ed-radar-stat">${ax.pct}%</span>
          </div>
          <div class="progress-bar"><div class="progress-fill" style="width:${ax.pct}%"></div></div>
        </button>`
      )
      .join("");

    return `
      <section aria-label="六维大数据能力掌控刻度">
        <div class="ed-section-head">
          <h2 class="ed-section-title">六维能力掌控刻度</h2>
          <span class="ed-section-meta">综合 ${avgPct}% · 点击专题直达</span>
        </div>
        <div class="ed-radar-list">${rowsHtml}</div>
      </section>`;
  }

  function renderDigestSpotlight(digests, ctx) {
    const { state, formatIssueDateShort } = ctx;
    if (!digests.length) return "";
    if (state.selectedDigestIdx >= digests.length) state.selectedDigestIdx = 0;
    const d = digests[state.selectedDigestIdx];
    const trends = (d.top_trends || []).slice(0, 3);
    const qs = (d.must_practice_questions || []).slice(0, 3);

    const trendPills = trends
      .map(
        (t) =>
          `<button type="button" class="badge digest-filter-subtag-btn" data-subtag="${esc(t.tag)}"># ${esc(t.tag)}</button>`
      )
      .join("");

    const rowsHtml = qs
      .map(
        (q, idx) => `
        <button type="button" class="ed-index-row digest-open-drawer-btn" data-target-tab="questions" data-target-id="${esc(q.id)}">
          <span class="ed-index-num">0${idx + 1}</span>
          <span class="ed-index-text">${esc(q.title)}</span>
          <span class="ed-index-tag">${esc(q.difficulty || "L2")} →</span>
        </button>`
      )
      .join("");

    return `
      <section aria-label="前沿周报精粹速览">
        <div class="ed-section-head">
          <h2 class="ed-section-title">前沿周报 · ${esc(d.issue_label)}</h2>
          <span class="ed-section-meta">${esc(formatIssueDateShort(d))} · ${d.counts?.articles || 0} 篇信源</span>
        </div>
        <h3 class="ed-digest-headline">${esc(d.headline)}</h3>
        <p class="ed-digest-summary">${md(d.summary)}</p>
        ${trendPills ? `<div class="ed-trends-pills">${trendPills}</div>` : ""}
        <div class="ed-index-rows">${rowsHtml}</div>
        <div class="ed-digest-footer">
          <button type="button" class="btn btn-ghost btn-xs digest-toggle-full-btn">
            ${fi("digest")} ${state.digestExpanded ? "收起完整周报 ↑" : `展开完整周报与往期 (${digests.length} 期) ↓`}
          </button>
          <button type="button" class="btn btn-ghost btn-xs share-digest-btn" data-digest-id="${esc(d.id)}">${fi("share")} 分享本期</button>
        </div>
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
                <span class="badge">${esc(q.vendor)}</span>
                <span class="badge">${esc(q.topic)}</span>
                <span class="badge">${esc(q.difficulty)}</span>
              </div>
            </div>
            <div class="digest-q-actions">
              <button type="button" class="btn btn-primary btn-xs digest-mock-btn" data-qid="${esc(q.id)}">${fi("interview")} 模拟面试</button>
              <button type="button" class="btn btn-ghost btn-xs digest-open-drawer-btn" data-target-tab="questions" data-target-id="${esc(q.id)}">${fi("eye")} 精读</button>
            </div>
          </div>
          <p class="section-text" style="margin-top: 8px; font-size: 0.85rem; color: var(--text-muted);">${md(q.scenario_preview)}</p>
        </div>`
      )
      .join("");

    const pitfallBoxHtml = pf
      ? `<div class="digest-pick-box digest-pick-pitfall">
           <div class="digest-pick-head">
             <span class="section-heading" style="margin:0;">${fi("pitfalls")} 本期精选生产避坑</span>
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
             <button type="button" class="btn btn-ghost btn-xs digest-open-drawer-btn" data-target-tab="pitfalls" data-target-id="${esc(pf.id)}">${pf.locked ? `${fi("key")} 解锁查看 →` : "查看完整避坑 →"}</button>
           </div>
         </div>`
      : "";

    const promptBoxHtml = pr
      ? `<div class="digest-pick-box digest-pick-prompt">
           <div class="digest-pick-head">
             <span class="section-heading" style="margin:0;">${fi("prompts")} 本期精选调优模板</span>
             <span class="badge">${esc(pr.topic || "调优模板")}</span>
           </div>
           <h3 class="digest-pick-title">${esc(pr.title)}</h3>
           ${
             pr.locked
               ? `<p class="section-text" style="font-size:0.85rem; color: var(--text-muted);">${fi("lock")} 高阶调优模板已加密，点击解锁后即可打开参数化工作台一键生成代码。</p>`
               : `<p class="section-text" style="font-size:0.85rem;"><strong>适用场景：</strong>${md(pr.use_case || "")}</p>
                  <pre class="prompt-pre digest-prompt-pre">${window.ForgeCore?.highlightVars?.(pr.template || "") || esc(pr.template || "")}</pre>`
           }
           <div class="digest-pick-footer">
             <button type="button" class="btn btn-primary btn-xs digest-copy-prompt-btn" data-prompt-id="${esc(pr.id)}">${pr.locked ? `${fi("key")} 解锁并复制` : `${fi("copy")} 一键复制模板`}</button>
             <button type="button" class="btn btn-ghost btn-xs digest-open-drawer-btn" data-target-tab="prompts" data-target-id="${esc(pr.id)}">${pr.locked ? `${fi("key")} 解锁详情 →` : "参数工作台 →"}</button>
           </div>
         </div>`
      : "";

    const diagramsStripHtml = diagrams.length
      ? `<div class="section-block">
           <div class="section-heading">${fi("diagrams")} 本期配套交互动态图解</div>
           <div class="digest-diagrams-row">
             ${diagrams.map((dg) => `<button type="button" class="btn btn-ghost btn-xs digest-jump-diagram-btn" data-diagram-id="${esc(dg.id)}">${fi("diagrams")} ${esc(dg.title)} →</button>`).join("")}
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
              <span class="badge">${esc(formatIssueDateShort(d))}</span>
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
          <div class="section-heading">${fi("trend")} 本期 Top 3 核心趋势</div>
          <div class="digest-trends-grid">${trendsHtml}</div>
        </div>
        <div class="section-block">
          <div class="section-heading">${fi("questions")} 本期必刷 3 题</div>
          <div class="digest-q-list">${questionsHtml}</div>
        </div>
        <div class="digest-picks-grid">${pitfallBoxHtml}${promptBoxHtml}</div>
        ${diagramsStripHtml}
        <div class="section-block">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div class="section-heading" style="margin:0;">${fi("articles")} 本期精选原文（${previewArticles.length} / ${articles.length} 篇）</div>
            <button type="button" class="btn btn-ghost btn-xs goto-articles-hub-btn" data-week="${esc(d.week_key)}">查看全部原文 →</button>
          </div>
          <div class="digest-articles-list">${articlesHtml}</div>
        </div>
      </article>`;
  }

  function renderExpandedDigestSection(digests, ctx) {
    const { state, formatIssueDateShort } = ctx;
    if (!state.digestExpanded || !digests.length) return "";
    if (state.selectedDigestIdx >= digests.length) state.selectedDigestIdx = 0;
    const d = digests[state.selectedDigestIdx];

    const selectOptionsHtml = digests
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
              <span class="stat-sub">${item.counts?.articles || 0} 篇</span>
              <button type="button" class="btn btn-ghost btn-xs">阅读 →</button>
            </div>
          </div>`
        )
        .join("");
      return `<div class="ed-full-digest-wrap">${switcherHtml}<div class="index-list">${archiveRows}</div></div>`;
    }

    return `<div class="ed-full-digest-wrap">${switcherHtml}${renderSingleDigestCard(d, ctx)}</div>`;
  }

  function renderOverview(ctx) {
    const { kb, state, isLifecycleAllowed, filterListForTab } = ctx;
    const activeQs = kb.questions.filter(isLifecycleAllowed);
    const qTotal = activeQs.length;
    const masteredCount = activeQs.filter((q) => state.progress.questions[q.id] === "mastered").length;
    const checkedCount = kb.pitfalls.filter((k) => Boolean(state.progress.pitfalls[k.id])).length;
    const streak = window.ForgeCore?.getStudyStreak?.() || 0;
    const bookCount = (kb.knowledge_tree || []).length || 7;
    const chapterCount = (kb.knowledge_tree || []).reduce((n, b) => n + (b.chapters || []).length, 0) || 27;
    const practiceCount = (kb.practices || []).length || 8;
    const projectCount = (kb.projects || []).length || 7;
    const totalAssets = kb.questions.length + kb.prompts.length + kb.pitfalls.length + (kb.diagrams || []).length;

    const stats = {
      qTotal,
      masteredCount,
      checkedCount,
      pitfallCount: kb.pitfalls.length,
      streak,
      bookCount,
      chapterCount,
      practiceCount,
      projectCount,
      totalAssets,
    };

    const digests = filterListForTab("overview");
    return `
      ${renderEditorialHero(stats, kb)}
      ${renderIntentRouter(stats)}
      ${renderEditorialModules(stats)}
      <div class="ed-lower-band">
        ${renderDigestSpotlight(digests, ctx)}
        ${renderEditorialRadar(ctx)}
      </div>
      ${renderExpandedDigestSection(digests, ctx)}`;
  }

  window.ForgeOverview = {
    renderOverview,
    renderCommandCenter: renderEditorialRadar,
  };
})();
