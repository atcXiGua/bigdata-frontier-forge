(() => {
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");
  const esc = (s) => (window.ForgeCore ? window.ForgeCore.escapeHtml(s) : String(s ?? ""));
  const md = (s) => (window.ForgeCore ? window.ForgeCore.renderInlineMarkdown(s) : esc(s));

  let activeProjectId = null;
  const openDrillIdxMap = {};
  let deps = {
    getKb: () => ({}),
    onOpenDrawer: null,
    onJumpDiagram: null,
    onLoadLabPreset: null,
    onCopy: null,
    onRender: null,
  };

  function init(options = {}) {
    deps = { ...deps, ...options };
  }

  function resetActiveProject() {
    activeProjectId = null;
  }

  function openProject(id) {
    const kb = deps.getKb() || {};
    const proj = (kb.projects || []).find((p) => p.id === id);
    if (!proj) return;
    if (proj.locked) {
      window.ForgeVault?.openModal?.({
        item: proj,
        onUnlock: () => {
          activeProjectId = id;
          deps.onRender?.();
        },
      });
      return;
    }
    activeProjectId = id;
    deps.onRender?.();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderHub(projects) {
    const cardsHtml = (projects || [])
      .map((p) => {
        const isLocked = Boolean(p.locked);
        const metricsHtml = (p.scale_metrics || [])
          .slice(0, 3)
          .map(
            (m) => `
            <div class="proj-metric-pill">
              <span class="proj-metric-label">${esc(m.label)}</span>
              <strong class="proj-metric-delta tabular-num">${esc(m.delta)}</strong>
            </div>`
          )
          .join("");

        const stackHtml = (p.stack_tags || [])
          .slice(0, 4)
          .map((t) => `<span class="badge badge-neutral">${esc(t)}</span>`)
          .join("");

        return `
          <article class="proj-card ${isLocked ? "is-locked" : ""}" data-open-project="${esc(p.id)}" tabindex="0" role="button">
            <div class="proj-card-head">
              <div class="badges">
                <span class="badge badge-${esc(p.level || "L2")}">${esc(p.level || "L2")}</span>
                ${stackHtml}
              </div>
              <span class="stat-sub">${esc(p.domain_scene || p.topic)}</span>
            </div>
            <h3 class="proj-card-title">${esc(p.title)}</h3>
            <p class="proj-card-sub">${esc(p.subtitle || "")}</p>
            <div class="proj-metrics-grid">${metricsHtml}</div>
            <div class="proj-card-foot" style="justify-content:flex-end;">
              <button type="button" class="btn btn-ghost btn-xs">${isLocked ? `${fi("key")} 解锁查看 →` : "查看详情 →"}</button>
            </div>
          </article>`;
      })
      .join("");

    return `
      <div class="proj-shell">
        <div class="proj-hub-grid">${cardsHtml}</div>
      </div>`;
  }

  function renderDetail(p) {
    const kb = deps.getKb() || {};
    const arch = p.architecture_evolution || {};
    const preset = p.lab_preset || null;
    const metricsHtml = (p.scale_metrics || [])
      .map(
        (m) => `
        <div class="proj-kpi-box">
          <div class="proj-kpi-label">${esc(m.label)}</div>
          <div class="proj-kpi-delta tabular-num">${esc(m.delta)}</div>
          <div class="proj-kpi-ba">${esc(m.before)} → <strong>${esc(m.after)}</strong></div>
        </div>`
      )
      .join("");

    const adrsHtml = (p.adr_decisions || [])
      .map(
        (a, i) => `
        <div class="proj-adr-card">
          <div class="proj-adr-head"><span class="badge">ADR-0${i + 1}</span><strong>${esc(a.decision)}</strong></div>
          <div class="stat-sub" style="margin:6px 0;">对比备选：<code>${esc(a.alternatives)}</code></div>
          <p class="section-text">${md(a.rationale)}</p>
        </div>`
      )
      .join("");

    const warStoriesHtml = (p.incident_war_stories || [])
      .map(
        (w) => `
        <div class="proj-war-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong>${fi("alert", "fi-err")} ${esc(w.title)}</strong>
            ${w.linked_pitfall_id ? `<button type="button" class="btn btn-ghost btn-xs" data-proj-open-kind="pitfalls" data-proj-open-id="${esc(w.linked_pitfall_id)}">查看配套避坑详解 →</button>` : ""}
          </div>
          <p class="section-text" style="margin-top:6px;"><strong>故障现象：</strong>${md(w.symptom)}</p>
          <p class="section-text" style="margin-top:5px;"><strong>止血与根治：</strong>${md(w.fix)}</p>
        </div>`
      )
      .join("");

    const drillsHtml = (p.interviewer_drills || [])
      .map((d, idx) => {
        const key = `${p.id}:${idx}`;
        const isOpen = Boolean(openDrillIdxMap[key]);
        return `
          <div class="proj-drill-item">
            <button type="button" class="proj-drill-q" data-proj-toggle-drill="${esc(key)}" aria-expanded="${isOpen}">
              <span><span class="badge badge-neutral" style="margin-right:6px;">追问 ${idx + 1}</span>${esc(d.q)}</span>
              <span class="stat-sub">${isOpen ? "收起 ▴" : "看破题思路 ▾"}</span>
            </button>
            ${isOpen ? `<div class="proj-drill-a"><strong>高分破题思路：</strong>${md(d.high_score_hint)}</div>` : ""}
          </div>`;
      })
      .join("");

    const linked = p.linked_assets || {};
    const linkedChips = [];
    const lookup = {
      questions: new Map((kb.questions || []).map((x) => [x.id, x])),
      prompts: new Map((kb.prompts || []).map((x) => [x.id, x])),
      pitfalls: new Map((kb.pitfalls || []).map((x) => [x.id, x])),
    };
    const kindNames = { questions: "题库", prompts: "调优模板", pitfalls: "避坑" };
    ["questions", "prompts", "pitfalls"].forEach((kind) => {
      (linked[kind] || []).forEach((lid) => {
        const obj = lookup[kind].get(lid);
        if (obj) {
          linkedChips.push(
            `<button type="button" class="btn btn-ghost btn-xs" data-proj-open-kind="${kind}" data-proj-open-id="${esc(obj.id)}">[${kindNames[kind]}] ${esc(obj.title.slice(0, 30))}${obj.title.length > 30 ? "..." : ""}</button>`
          );
        }
      });
    });

    return `
      <div class="proj-shell">
        <div class="proj-detail-toolbar">
          <button type="button" class="btn btn-ghost btn-sm" data-proj-back="1">← 返回综合项目列表</button>
        </div>

        <article class="card proj-detail-card">
          <div class="badges" style="margin-bottom:8px;">
            <span class="badge badge-${esc(p.level || "L2")}">${esc(p.level || "L2")}</span>
            ${(p.stack_tags || []).slice(0, 5).map((t) => `<span class="badge badge-neutral">${esc(t)}</span>`).join("")}
          </div>
          <h2 class="drawer-title" style="margin:4px 0 8px;">${esc(p.title)}</h2>
          <p class="section-text">${md(p.background)}</p>

          <div class="proj-kpi-grid">${metricsHtml}</div>

          <div class="section-block">
            <div class="section-heading">${fi("layers")} 改造前后架构对比</div>
            <div class="pitfall-grid">
              <div class="pitfall-cell">
                <div class="section-heading">${fi("alert", "fi-warn")} 改造前痛点</div>
                <p class="section-text">${md(arch.before_pain)}</p>
              </div>
              <div class="pitfall-cell">
                <div class="section-heading">${fi("checkCircle", "fi-ok")} 改造后方案</div>
                <p class="section-text">${md(arch.after_design)}</p>
              </div>
            </div>
          </div>

          <div class="section-block">
            <div class="section-heading">${fi("target")} 关键技术选型与取舍</div>
            <div class="proj-adr-list">${adrsHtml}</div>
          </div>

          <div class="section-block">
            <div class="section-heading">${fi("pitfalls")} 线上故障与处理</div>
            <div class="proj-war-list">${warStoriesHtml}</div>
          </div>

          <div class="section-block">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <div class="section-heading" style="margin:0;">${fi("articles")} 项目核心要点复盘</div>
              <button type="button" class="btn btn-ghost btn-xs" data-proj-copy-resume="${esc(p.id)}">${fi("copy")} 复制要点</button>
            </div>
            <ul class="bullet-list">${(p.resume_bullets || []).map((b) => `<li>${md(b)}</li>`).join("")}</ul>
          </div>

          <div class="section-block">
            <div class="section-heading">${fi("interview")} 常见深挖问题</div>
            <div class="proj-drill-list">${drillsHtml}</div>
          </div>

          ${
            linkedChips.length
              ? `<details class="st-sql-fold" style="margin-top:14px;">
                   <summary>${fi("graph")} 相关题库、调优模板与避坑参考（${linkedChips.length} 条，按需展开）</summary>
                   <div style="display:flex;gap:7px;flex-wrap:wrap;padding:12px;">${linkedChips.join("")}</div>
                 </details>`
              : ""
          }

          <div class="evidence-box">
            <strong>参考依据：</strong>${md(p.evidence_quote)}<br/>
            出处：${window.ForgePrimer ? window.ForgePrimer.renderSourceLink(p) : `<a href="${esc(p.source_url)}" target="_blank" rel="noopener noreferrer">${esc(p.source_title)} ↗</a>`}
          </div>
        </article>
      </div>`;
  }

  function renderProjectsView(items) {
    if (activeProjectId) {
      const kb = deps.getKb() || {};
      const found = (kb.projects || []).find((p) => p.id === activeProjectId);
      if (found && !found.locked) return renderDetail(found);
      activeProjectId = null;
    }
    return renderHub(items);
  }

  function handleClick(target) {
    const kb = deps.getKb() || {};
    const openCard = target.closest?.("[data-open-project]");
    if (openCard) {
      openProject(openCard.dataset.openProject);
      return true;
    }
    if (target.closest?.("[data-proj-back]")) {
      activeProjectId = null;
      deps.onRender?.();
      window.scrollTo({ top: 0, behavior: "instant" });
      return true;
    }
    const presetBtn = target.closest?.("[data-proj-load-preset]");
    if (presetBtn) {
      const proj = (kb.projects || []).find((p) => p.id === presetBtn.dataset.projLoadPreset);
      if (proj?.lab_preset) {
        deps.onLoadLabPreset?.(proj.lab_preset, proj.title);
      }
      return true;
    }
    const diagBtn = target.closest?.("[data-proj-jump-diagram]");
    if (diagBtn) {
      deps.onJumpDiagram?.(diagBtn.dataset.projJumpDiagram);
      return true;
    }
    const openAssetBtn = target.closest?.("[data-proj-open-id]");
    if (openAssetBtn) {
      deps.onOpenDrawer?.(openAssetBtn.dataset.projOpenKind, openAssetBtn.dataset.projOpenId);
      return true;
    }
    const copyResBtn = target.closest?.("[data-proj-copy-resume]");
    if (copyResBtn) {
      const proj = (kb.projects || []).find((p) => p.id === copyResBtn.dataset.projCopyResume);
      if (proj?.resume_bullets?.length) {
        const text = `【${proj.title}】\n` + proj.resume_bullets.map((b) => `- ${b}`).join("\n");
        deps.onCopy?.(text, "已复制项目 STAR 简历亮点到剪贴板");
      }
      return true;
    }
    const drillBtn = target.closest?.("[data-proj-toggle-drill]");
    if (drillBtn) {
      const k = drillBtn.dataset.projToggleDrill;
      openDrillIdxMap[k] = !openDrillIdxMap[k];
      deps.onRender?.();
      return true;
    }
    return false;
  }

  window.ForgeProjects = {
    init,
    openProject,
    resetActiveProject,
    renderProjectsView,
    handleClick,
  };
})();
