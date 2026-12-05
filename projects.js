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
          .slice(0, 4)
          .map(
            (m) => `
            <div class="proj-metric-pill">
              <span class="proj-metric-label">${esc(m.label)}</span>
              <strong class="proj-metric-delta tabular-num">${esc(m.delta)}</strong>
            </div>`
          )
          .join("");

        const stackHtml = (p.stack_tags || [])
          .slice(0, 5)
          .map((t) => `<span class="badge badge-neutral">${esc(t)}</span>`)
          .join("");

        return `
          <article class="proj-card ${isLocked ? "is-locked" : ""}" data-open-project="${esc(p.id)}" tabindex="0" role="button">
            <div class="proj-card-head">
              <div class="badges">
                <span class="badge badge-green">${esc(p.domain_scene || p.topic)}</span>
                <span class="badge badge-${esc(p.level || "L2")}">${esc(p.level || "L2")}</span>
                ${isLocked ? `<span class="badge badge-locked">${fi("lock")} 密钥解锁</span>` : `<span class="badge">免费公开标杆</span>`}
              </div>
              <span class="stat-sub">${esc(p.topic)}</span>
            </div>
            <h3 class="proj-card-title">${esc(p.title)}</h3>
            <p class="proj-card-sub">${esc(p.subtitle || "")}</p>
            <div class="proj-metrics-grid">${metricsHtml}</div>
            <div class="badges" style="margin-top:4px;">${stackHtml}</div>
            <div class="proj-card-foot">
              <span class="stat-sub">${isLocked ? `${fi("key")} 含架构 ADR + 故障实录 + 简历 STAR + 面试 4 连深挖` : `${fi("target")} 含改造前后对比 + 实验室预设 + 简历话术 + 面试深挖`}</span>
              <button type="button" class="btn btn-primary btn-xs">${isLocked ? `${fi("key")} 解锁实战案 →` : "进入项目作战室 →"}</button>
            </div>
          </article>`;
      })
      .join("");

    return `
      <div class="proj-shell">
        <section class="lab-hero">
          <div>
            <h2>${fi("layers")} 大数据端到端落地项目实战库（STAR-A 架构复盘）</h2>
            <p>告别碎片化背八股：完整还原国内一线大厂离线数仓、25 万 QPS 流批一体湖仓、亿级实时 OLAP 与千节点 FinOps 治理四大标杆项目，直通工程计算器场景预设、线上踩坑实录、简历 STAR 亮点与架构师连环追问。</p>
          </div>
          <div class="badges">
            <span class="badge badge-green">${(projects || []).length} 大标杆端到端项目</span>
            <span class="badge">直通计算器预设</span>
            <span class="badge">含简历 STAR 话术</span>
          </div>
        </section>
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
          <button type="button" class="btn btn-ghost btn-sm" data-proj-back="1">← 返回项目实战库</button>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${preset ? `<button type="button" class="btn btn-primary btn-sm" data-proj-load-preset="${esc(p.id)}">${fi("lab")} ${esc(preset.label || "载入计算器推演此项目")}</button>` : ""}
            ${arch.diagram_id ? `<button type="button" class="btn btn-ghost btn-sm" data-proj-jump-diagram="${esc(arch.diagram_id)}">${fi("diagrams")} 查看动态架构图解</button>` : ""}
          </div>
        </div>

        <article class="card proj-detail-card">
          <div class="badges" style="margin-bottom:8px;">
            <span class="badge badge-green">${esc(p.domain_scene)}</span>
            <span class="badge badge-${esc(p.level || "L2")}">${esc(p.level || "L2")}</span>
            <span class="badge">${esc(p.topic)}</span>
            ${(p.stack_tags || []).map((t) => `<span class="badge badge-neutral">${esc(t)}</span>`).join("")}
          </div>
          <h2 class="drawer-title" style="margin:4px 0 8px;">${esc(p.title)}</h2>
          <p class="section-text">${md(p.background)}</p>

          <div class="proj-kpi-grid">${metricsHtml}</div>

          <div class="section-block">
            <div class="section-heading">${fi("layers")} 架构演进对比（Before → After）</div>
            <div class="pitfall-grid">
              <div class="pitfall-cell">
                <div class="section-heading">${fi("alert", "fi-warn")} 改造前痛点架构</div>
                <p class="section-text">${md(arch.before_pain)}</p>
              </div>
              <div class="pitfall-cell">
                <div class="section-heading">${fi("checkCircle", "fi-ok")} 改造后目标架构</div>
                <p class="section-text">${md(arch.after_design)}</p>
              </div>
            </div>
          </div>

          <div class="section-block">
            <div class="section-heading">${fi("target")} 关键技术取舍（Architecture Decision Records）</div>
            <div class="proj-adr-list">${adrsHtml}</div>
          </div>

          <div class="section-block">
            <div class="section-heading">${fi("pitfalls")} 线上真实踩坑与止血实录</div>
            <div class="proj-war-list">${warStoriesHtml}</div>
          </div>

          <div class="section-block">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <div class="section-heading" style="margin:0;">${fi("trophy")} 高含金量简历 STAR 亮点（可直接参考改写）</div>
              <button type="button" class="btn btn-primary btn-xs" data-proj-copy-resume="${esc(p.id)}">${fi("copy")} 一键复制简历要点</button>
            </div>
            <ul class="bullet-list">${(p.resume_bullets || []).map((b) => `<li>${md(b)}</li>`).join("")}</ul>
          </div>

          <div class="section-block">
            <div class="section-heading">${fi("interview")} 架构面试官 4 连深挖追问剧本</div>
            <div class="proj-drill-list">${drillsHtml}</div>
          </div>

          ${
            linkedChips.length
              ? `<div class="section-block">
                   <div class="section-heading">${fi("graph")} 本项目配套题库、调优模板与避坑清单</div>
                   <div style="display:flex;gap:7px;flex-wrap:wrap;">${linkedChips.join("")}</div>
                 </div>`
              : ""
          }

          <div class="evidence-box">
            <strong>架构参考依据：</strong>${md(p.evidence_quote)}<br/>
            参考出处：${window.ForgePrimer ? window.ForgePrimer.renderSourceLink(p) : `<a href="${esc(p.source_url)}" target="_blank" rel="noopener noreferrer">${esc(p.source_title)} ↗</a>`}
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
