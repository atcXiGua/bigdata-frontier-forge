(() => {
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");

  const DOMAINS = [
    { id: "offline", label: "离线数仓" },
    { id: "realtime", label: "实时数仓" },
    { id: "lakehouse", label: "湖仓一体" },
    { id: "governance", label: "平台与数据治理" },
    { id: "projects", label: "端到端综合项目" },
  ];

  const ui = {
    domainId: "offline",
    practiceIdByDomain: {},
    detailTabByPractice: {},
    filterText: "",
    levelFilter: "ALL",
  };

  const LVL_RANK = { L0: 0, L1: 1, L2: 2, L3: 3 };

  function applySideFilter(wrap) {
    if (!wrap) return;
    const q = ui.filterText.trim().toLowerCase();
    const lv = ui.levelFilter || "ALL";
    let shown = 0;
    wrap.querySelectorAll(".prac-side-item").forEach((btn) => {
      const hay = (btn.dataset.pracHay || "").toLowerCase();
      const itemLv = btn.dataset.pracLevel || "L2";
      const ok = (!q || hay.includes(q)) && (lv === "ALL" || itemLv === lv);
      btn.style.display = ok ? "" : "none";
      if (ok) shown += 1;
    });
    const empty = wrap.querySelector(".prac-side-empty");
    if (empty) empty.style.display = shown === 0 ? "block" : "none";
  }

  if (typeof document !== "undefined") {
    document.addEventListener("input", (ev) => {
      const inp = ev.target && ev.target.id === "pracFilterInput" ? ev.target : null;
      if (!inp) return;
      ui.filterText = inp.value || "";
      applySideFilter(inp.closest(".prac-sidebar"));
    });
  }

  function renderDataTable(tbl, esc) {
    if (!tbl || !Array.isArray(tbl.columns) || !Array.isArray(tbl.rows)) return "";
    const rowTones = Array.isArray(tbl.row_tones) ? tbl.row_tones : [];
    const rowNotes = Array.isArray(tbl.row_notes) ? tbl.row_notes : [];
    const hasNotes = rowNotes.some(Boolean);
    const ths = tbl.columns.map((c) => `<th>${esc(c)}</th>`).join("");
    const trs = tbl.rows
      .map((row, ri) => {
        const tone = rowTones[ri] || "";
        const note = rowNotes[ri] || "";
        const tds = row.map((v) => `<td>${esc(v)}</td>`).join("");
        const noteTd = hasNotes
          ? `<td class="st-row-note">${note ? `<span class="st-note-pill st-tone-${esc(tone || "neutral")}">${esc(note)}</span>` : ""}</td>`
          : "";
        return `<tr class="${tone ? `st-row-${esc(tone)}` : ""}">${tds}${noteTd}</tr>`;
      })
      .join("");
    const title = tbl.table_title || "数据与问题诊断表";
    return `<div class="st-table-card is-expandable" data-expand-box="1" data-expand-title="${esc(title)}" title="点击放大查看">
      ${tbl.table_title ? `<div class="st-table-head"><span class="eng-box-title-l">${fi("database")} <span>${esc(title)}</span></span></div>` : ""}
      <div class="st-table-scroll" data-expand-content="1">
        <table class="st-mini-table">
          <thead><tr>${ths}${hasNotes ? "<th>诊断说明</th>" : ""}</tr></thead>
          <tbody>${trs}</tbody>
        </table>
      </div>
    </div>`;
  }

  function renderTopology(topo, esc) {
    if (!topo || !Array.isArray(topo.lanes) || !topo.lanes.length) return "";
    const lanesHtml = topo.lanes
      .map((lane, idx) => {
        const nodesHtml = (lane.nodes || [])
          .map(
            (n) => `<div class="eng-topo-node">
              <div class="eng-topo-node-name">${esc(n.name)}</div>
              <div class="eng-topo-node-meta">${esc(n.meta)}</div>
            </div>`
          )
          .join("");
        const arrow = idx < topo.lanes.length - 1 ? `<div class="eng-topo-arrow" aria-hidden="true">→</div>` : "";
        return `<div class="eng-topo-lane eng-tone-${esc(lane.tone || "neutral")}">
          <div class="eng-topo-lane-head">${esc(lane.stage)}</div>
          <div class="eng-topo-nodes">${nodesHtml}</div>
        </div>${arrow}`;
      })
      .join("");
    const title = topo.title || "生产落地方案结构拓扑";
    return `<div class="eng-topo-wrap is-expandable" data-expand-box="1" data-expand-title="${esc(title)}" data-expand-class="is-wide-topo" title="点击放大查看">
      <div class="eng-topo-title">
        <span class="eng-box-title-l">${fi("layers")} <span>${esc(title)}</span></span>
      </div>
      <div data-expand-content="1">
        <div class="eng-topo-board" data-lanes="${topo.lanes.length}">${lanesHtml}</div>
      </div>
    </div>`;
  }

  function renderOptionsTable(options, esc, md) {
    if (!Array.isArray(options) || !options.length) return "";
    const rows = [
      { label: "采用结论", fn: (o) => `<span class="st-note-pill st-tone-${esc(o.tone || "neutral")}">${esc(o.verdict || "")}</span>` },
      { label: "核心做法", fn: (o) => md(o.design || "") },
      { label: "存储代价", fn: (o) => esc(o.storage || "") },
      { label: "查询 / 计算", fn: (o) => esc(o.query_cost || "") },
      { label: "维护 / 回刷", fn: (o) => esc(o.maint_cost || "") },
      { label: "边界与风险", fn: (o) => md(o.boundary || "") },
    ];
    const ths = options
      .map((o) => `<th class="${o.tone === "ok" ? "prac-col-ok" : ""}">${esc(o.name || "")}</th>`)
      .join("");
    const trs = rows
      .map(
        (r) => `<tr>
          <th class="prac-dim-col">${r.label}</th>
          ${options.map((o) => `<td class="${o.tone === "ok" ? "prac-col-ok" : ""}">${r.fn(o)}</td>`).join("")}
        </tr>`
      )
      .join("");
    const title = `可选方案多维对比（${options.length} 套方案）`;
    return `<div class="st-table-card is-expandable" data-expand-box="1" data-expand-title="${esc(title)}" title="点击放大查看">
      <div class="st-table-scroll" data-expand-content="1">
        <table class="st-mini-table prac-compare-table">
          <thead><tr><th class="prac-dim-col">对比维度</th>${ths}</tr></thead>
          <tbody>${trs}</tbody>
        </table>
      </div>
    </div>`;
  }

  function renderPracticeArticle(item, deps) {
    const esc = (s) => (deps.escapeHtml ? deps.escapeHtml(s) : String(s || ""));
    const md = (s) => (deps.renderInlineMarkdown ? deps.renderInlineMarkdown(s) : esc(s));
    const pp = item.pain_points || {};
    const imp = item.implementation || {};
    const details = Array.isArray(imp.details) ? imp.details : [];
    const curDetIdx = Math.min(Math.max(0, ui.detailTabByPractice[item.id] || 0), Math.max(0, details.length - 1));
    const curDet = details[curDetIdx] || null;
    const out = item.outcomes || {};

    const constraintsHtml = (item.constraints || [])
      .map((c) => `<div class="eng-constraint-pill"><span>${esc(c.label)}</span><strong>${esc(c.value)}</strong></div>`)
      .join("");

    const bookRefsHtml =
      Array.isArray(item.book_refs) && item.book_refs.length
        ? `<div class="eng-tree-refs">
            <span class="eng-tree-refs-label">${fi("articles")} 涉及前置基础概念，点即直查知识书架：</span>
            <div class="eng-tree-refs-list">
              ${item.book_refs
                .map(
                  (r) => `<button type="button" class="eng-tree-chip" data-jump-tree-book="${esc(r.book_id)}" data-jump-tree-ch="${esc(r.chapter_id)}">${fi("compass")} ${esc(r.label)} →</button>`
                )
                .join("")}
            </div>
          </div>`
        : "";

    const painItemsHtml = (pp.items || [])
      .map(
        (p) => `<div class="prac-pain-item">
          <h4>${esc(p.title)}</h4>
          <p>${md(p.detail)}</p>
        </div>`
      )
      .join("");

    const optsHtml = renderOptionsTable(item.options || [], esc, md);

    const detTabsHtml = details
      .map(
        (d, i) => `<button type="button" class="st-step-tab ${i === curDetIdx ? "is-active" : ""}" data-prac-det-id="${esc(item.id)}" data-prac-det-idx="${i}">
          <span class="st-step-num">${i + 1}</span>
          <span>${esc(d.tab)}</span>
        </button>`
      )
      .join("");

    const detBodyHtml = curDet
      ? `<div class="st-step-stage">
          <h4 class="st-step-title" style="margin-bottom:10px;">${esc(curDet.headline)}</h4>
          <ul class="eng-point-list">${(curDet.points || []).map((pt) => `<li>${md(pt)}</li>`).join("")}</ul>
          ${curDet.table ? renderDataTable(curDet.table, esc) : ""}
          ${
            curDet.sql
              ? `<details class="st-sql-fold">
                  <summary>${fi("code")} 展开生产级 SQL / DDL 与配置模板（${curDet.sql.split("\n").length} 行）</summary>
                  <div class="eng-sql-subhead">
                    <span>${esc(curDet.sql_title || "生产实现模板")}</span>
                    <button type="button" class="btn btn-ghost btn-xs" data-prac-copy-id="${esc(item.id)}" data-prac-copy-idx="${curDetIdx}">${fi("copy")} 复制代码</button>
                  </div>
                  <div class="is-expandable" data-expand-box="1" data-expand-title="${esc(curDet.sql_title || "生产实现模板")}" title="点击放大查看">
                    <div data-expand-content="1"><pre class="st-sql-pre"><code>${esc(curDet.sql)}</code></pre></div>
                  </div>
                  ${
                    Array.isArray(curDet.ops_notes) && curDet.ops_notes.length
                      ? `<div class="eng-ops-box"><strong>上线前核验要点：</strong><ul>${curDet.ops_notes.map((x) => `<li>${md(x)}</li>`).join("")}</ul></div>`
                      : ""
                  }
                </details>`
              : ""
          }
        </div>`
      : "";

    const metrics = Array.isArray(out.metrics) ? out.metrics : [];
    const metricsHtml = metrics.length
      ? `<div class="st-table-card is-expandable" data-expand-box="1" data-expand-title="改造落地实测效果" title="点击放大查看">
          <div class="st-table-scroll" data-expand-content="1">
            <table class="st-mini-table prac-outcome-table">
              <thead><tr><th class="prac-dim-col">考核维度</th><th class="prac-val-col">实测落地效果</th><th>对应说明与口径</th></tr></thead>
              <tbody>
                ${metrics
                  .map(
                    (m) => `<tr>
                      <th class="prac-dim-col">${esc(m.label)}</th>
                      <td class="prac-val-col"><strong>${esc(m.value)}</strong></td>
                      <td>${esc(m.note || "")}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>`
      : "";

    const boundsHtml = (out.boundaries || [])
      .map((b) => `<li>${md(b)}</li>`)
      .join("");

    const tagsHtml = Array.isArray(item.tags) && item.tags.length
      ? item.tags.slice(0, 4).map((t) => `<span class="badge badge-neutral">${esc(t)}</span>`).join("")
      : "";
    const srcUrl = String(item.source_url || "").trim();
    const srcTitle = String(item.source_title || "").trim();
    const sourceHtml = srcTitle
      ? `<div class="prac-source-bar">
          ${fi("link")} <span>案例原文出处：</span>
          ${
            srcUrl.startsWith("http://") || srcUrl.startsWith("https://")
              ? `<a href="${esc(srcUrl)}" target="_blank" rel="noopener noreferrer">${esc(srcTitle)}</a>`
              : `<span>${esc(srcTitle)}</span>`
          }
        </div>`
      : "";

    return `
      <article class="primer-reader st-reader eng-reader">
        <header class="st-hero eng-hero">
          <div class="eng-hero-top">
            <span class="badge badge-${esc(item.level || "L2")}">${esc(item.level || "L2")}</span>
            <span class="eng-role-hint">${esc(item.domain_label)}</span>
            ${tagsHtml ? `<span class="eng-meta-sep" aria-hidden="true">|</span>${tagsHtml}` : ""}
          </div>
          <h2 class="st-title">${esc(item.title)}</h2>
          <p class="st-bridge">${md(item.subtitle || "")}</p>
          ${sourceHtml}
          ${constraintsHtml ? `<div class="eng-constraints-bar">${constraintsHtml}</div>` : ""}
          ${bookRefsHtml}
        </header>

        <section class="st-act">
          <div class="st-act-tag">第 1 节 · 业务背景与核心痛点</div>
          <p class="st-act-lead">${md(pp.intro || "")}</p>
          <div class="prac-pain-grid">${painItemsHtml}</div>
          ${pp.table ? renderDataTable(pp.table, esc) : ""}
        </section>

        <section class="st-act">
          <div class="st-act-tag">第 2 节 · 可选方案与具体权衡</div>
          ${optsHtml}
        </section>

        <section class="st-act">
          <div class="st-act-tag">第 3 节 · 最终落地方案与关键细节</div>
          <p class="st-act-lead">${md(imp.summary || "")}</p>
          ${renderTopology(imp.topology, esc)}
          <div class="eng-det-divider">关键生产落地细节（按需切换，完整代码折叠收起）</div>
          <div class="st-step-tabs eng-det-tabs" role="tablist">${detTabsHtml}</div>
          ${detBodyHtml}
        </section>

        <section class="st-act">
          <div class="st-act-tag">第 4 节 · 落地效果与适用边界</div>
          ${metricsHtml}
          ${boundsHtml ? `<div class="prac-bound-box"><strong>什么情况下不要照搬这套方案：</strong><ul>${boundsHtml}</ul></div>` : ""}
        </section>
      </article>`;
  }

  function renderPracticeHub(kb, deps) {
    const esc = (s) => (deps.escapeHtml ? deps.escapeHtml(s) : String(s || ""));
    const practices = Array.isArray(kb.practices) ? kb.practices : [];

    const domainBar = `
      <div class="prac-domain-bar" role="tablist" aria-label="工程实战战域切换">
        ${DOMAINS.map((d) => {
          const cnt = d.id === "projects" ? (kb.projects?.length || 0) : practices.filter((p) => p.domain_id === d.id).length;
          return `<button type="button" class="prac-dom-pill ${ui.domainId === d.id ? "is-active" : ""}" data-prac-domain="${esc(d.id)}">
            <span>${esc(d.label)}</span>
            <span class="prac-dom-cnt">${cnt}</span>
          </button>`;
        }).join("")}
      </div>`;

    if (ui.domainId === "projects") {
      const projHtml = window.ForgeProjects?.renderProjectsView ? window.ForgeProjects.renderProjectsView(kb.projects || []) : "";
      return `<section class="prac-shell">${domainBar}${projHtml}</section>`;
    }

    const list = practices
      .filter((p) => p.domain_id === ui.domainId)
      .sort((a, b) => ((LVL_RANK[a.level] ?? 9) - (LVL_RANK[b.level] ?? 9)) || ((a.order || 99) - (b.order || 99)));
    if (!list.length) {
      return `<section class="prac-shell">${domainBar}<div class="empty-state">该战域生产实战案例正在加载中...</div></section>`;
    }

    let activeId = ui.practiceIdByDomain[ui.domainId];
    let activeIdx = list.findIndex((x) => x.id === activeId);
    if (activeIdx < 0) activeIdx = 0;
    const activeItem = list[activeIdx];
    ui.practiceIdByDomain[ui.domainId] = activeItem.id;
    const domMeta = DOMAINS.find((d) => d.id === ui.domainId) || { label: "工程实战" };
    const q = ui.filterText.trim().toLowerCase();
    const lv = ui.levelFilter || "ALL";
    const lvChips = ["ALL", "L0", "L1", "L2", "L3"]
      .map((k) => {
        const label = k === "ALL" ? "全部" : k;
        return `<button type="button" class="prac-lv-chip ${lv === k ? "is-active" : ""}" data-prac-level-filter="${k}">${label}</button>`;
      })
      .join("");

    const sideItemsHtml = list
      .map((p, idx) => {
        const num = String(idx + 1).padStart(2, "0");
        const tagLine = Array.isArray(p.tags) && p.tags.length ? p.tags.slice(0, 3).join(" · ") : "";
        const itemLv = p.level || "L2";
        const hay = `${p.title || ""} ${p.subtitle || ""} ${itemLv} ${(p.tags || []).join(" ")} ${p.source_title || ""}`;
        const hidden = (q && !hay.toLowerCase().includes(q)) || (lv !== "ALL" && itemLv !== lv);
        const hiddenStyle = hidden ? ' style="display:none;"' : "";
        return `<button type="button" class="prac-side-item ${p.id === activeItem.id ? "is-active" : ""}" data-prac-select="${esc(p.id)}" data-prac-level="${esc(itemLv)}" data-prac-hay="${esc(hay)}"${hiddenStyle}>
          <div class="prac-side-meta">
            <span class="prac-side-num">${num}</span>
            <span class="badge badge-${esc(itemLv)}">${esc(itemLv)}</span>
          </div>
          <div class="prac-side-title">${esc(p.title)}</div>
          ${tagLine ? `<div class="prac-side-tags">${esc(tagLine)}</div>` : ""}
        </button>`;
      })
      .join("");

    const prevItem = activeIdx > 0 ? list[activeIdx - 1] : null;
    const nextItem = activeIdx < list.length - 1 ? list[activeIdx + 1] : null;
    const pagerHtml =
      prevItem || nextItem
        ? `<nav class="prac-pager" aria-label="案例上下篇切换">
            ${
              prevItem
                ? `<button type="button" class="prac-pager-btn" data-prac-select="${esc(prevItem.id)}"><span>← 上一篇</span><strong>${esc(prevItem.title)}</strong></button>`
                : `<div></div>`
            }
            ${
              nextItem
                ? `<button type="button" class="prac-pager-btn is-next" data-prac-select="${esc(nextItem.id)}"><span>下一篇 →</span><strong>${esc(nextItem.title)}</strong></button>`
                : `<div></div>`
            }
          </nav>`
        : "";

    return `<section class="prac-shell">
      ${domainBar}
      <div class="prac-layout">
        <aside class="prac-sidebar" aria-label="当前领域实战案例目录">
          <div class="prac-side-head">
            <div class="prac-side-head-row">
              <strong>${esc(domMeta.label)}</strong>
              <span>${list.length} 篇实战</span>
            </div>
            <input type="search" id="pracFilterInput" class="prac-side-filter" value="${esc(ui.filterText)}" placeholder="筛选案例标题或技术词..." aria-label="筛选当前领域实战案例" />
            <div class="prac-lv-bar" role="group" aria-label="按难度筛选">${lvChips}</div>
          </div>
          <div class="prac-side-list">
            ${sideItemsHtml}
            <div class="prac-side-empty" style="display:none;">当前领域无匹配案例</div>
          </div>
        </aside>
        <div class="prac-main">
          ${renderPracticeArticle(activeItem, deps)}
          ${pagerHtml}
        </div>
      </div>
    </section>`;
  }

  function handleClick(target, deps, kb, labApi) {
    const domBtn = target.closest("[data-prac-domain]");
    if (domBtn) {
      ui.domainId = domBtn.dataset.pracDomain || "offline";
      ui.filterText = "";
      ui.levelFilter = "ALL";
      deps.renderContent?.();
      window.scrollTo({ top: 0, behavior: "instant" });
      return true;
    }
    const lvBtn = target.closest("[data-prac-level-filter]");
    if (lvBtn) {
      ui.levelFilter = lvBtn.dataset.pracLevelFilter || "ALL";
      const wrap = lvBtn.closest(".prac-sidebar");
      if (wrap) {
        wrap.querySelectorAll("[data-prac-level-filter]").forEach((b) => b.classList.toggle("is-active", b === lvBtn));
        applySideFilter(wrap);
      }
      return true;
    }
    const selBtn = target.closest("[data-prac-select]");
    if (selBtn) {
      ui.practiceIdByDomain[ui.domainId] = selBtn.dataset.pracSelect;
      deps.renderContent?.();
      window.scrollTo({ top: 0, behavior: "instant" });
      return true;
    }
    const detBtn = target.closest("[data-prac-det-id]");
    if (detBtn) {
      const pid = detBtn.dataset.pracDetId;
      const idx = Number(detBtn.dataset.pracDetIdx);
      if (Number.isFinite(idx) && idx >= 0) {
        ui.detailTabByPractice[pid] = idx;
        deps.renderContent?.();
        return true;
      }
    }
    const copyBtn = target.closest("[data-prac-copy-id]");
    if (copyBtn) {
      const pid = copyBtn.dataset.pracCopyId;
      const idx = Number(copyBtn.dataset.pracCopyIdx);
      const item = (kb?.practices || []).find((x) => x.id === pid);
      const sql = item?.implementation?.details?.[idx]?.sql;
      if (sql) labApi?.copyPlainText?.(sql, deps.showToast, "已复制生产级 SQL / 配置模板");
      return true;
    }
    if (ui.domainId === "projects" && window.ForgeProjects?.handleClick?.(target)) {
      return true;
    }
    return false;
  }

  function renderToolboxQuickStrip() {
    const tools = [
      { id: "spark", name: "Spark 倾斜与内存计算器", desc: "估算 Shuffle 并行度、单核内存与 Overhead" },
      { id: "flink", name: "Flink 反压与状态测算", desc: "测算 RocksDB 体积、并发与 Checkpoint 带宽" },
      { id: "lakehouse", name: "Doris 黄金分桶与 FinOps", desc: "精准算 Tablet 数量、压缩比与冷热分层账单" },
      { id: "matrix", name: "OLAP / 湖仓引擎选型矩阵", desc: "Paimon / Iceberg / Doris / StarRocks / CK 横评" },
    ];
    return `<section class="tb-calc-strip" aria-label="高频工程计算器快捷入口">
      <div class="tb-calc-head"><span>${fi("calculator")} 高频工程计算器（按需直达）</span><button type="button" class="btn btn-ghost btn-xs" data-overview-nav="lab">进入完整实验室 →</button></div>
      <div class="tb-calc-grid">
        ${tools
          .map(
            (t) => `<button type="button" class="tb-calc-card" data-open-lab="${t.id}">
              <strong>${t.name}</strong>
              <span>${t.desc}</span>
            </button>`
          )
          .join("")}
      </div>
    </section>`;
  }

  function renderInterviewHub(kb, deps) {
    const esc = (s) => (deps.escapeHtml ? deps.escapeHtml(s) : String(s || ""));
    const qs = (kb.questions || []).filter((q) => !q.locked);
    const featured = qs.filter((q) => q.level === "L2" || q.level === "L3").slice(0, 6);
    return `<section class="iv-hub">
      <header class="st-hero">
        <div class="eng-hero-top">
          <span class="st-series-pill">${fi("interview")} AI 模拟面试官 · 多轮深挖与防注水 5 维评估</span>
          <span class="eng-role-hint">题库共 ${qs.length} 道一线大厂真题</span>
        </div>
        <h2 class="st-title">模拟面试工作台</h2>
        <p class="st-bridge">内置美团 / 字节 / 阿里 / 腾讯资深大数据架构师人设，支持 1~3 轮压力追问、5 维固定权重（原理/架构/权衡/量化/应变）客观打分、Hire 定级参考与 7 天提分清单。</p>
        <div class="iv-hub-actions">
          <button type="button" class="btn btn-primary btn-sm" data-iv-random="1">${fi("play")} 随机抽取高频真题开面</button>
          <button type="button" class="btn btn-ghost btn-sm" data-iv-archive="1">${fi("articles")} 查看历史面试档案</button>
          <button type="button" class="btn btn-ghost btn-sm" data-iv-config="1">${fi("settings")} 配置 BYOK 大模型 Key</button>
        </div>
      </header>
      <section class="st-act">
        <div class="st-act-tag">高频架构深挖真题 · 点选立即进入沉浸面试间</div>
        <div class="iv-pick-grid">
          ${featured
            .map(
              (q) => `<button type="button" class="iv-pick-card" data-iv-qid="${esc(q.id)}">
                <div class="iv-pick-meta"><span class="badge badge-${esc(q.level || "L2")}">${esc(q.level || "L2")}</span><span>${esc(q.topic)}</span></div>
                <strong>${esc(q.title)}</strong>
                <p>${esc(q.plain_summary || "")}</p>
              </button>`
            )
            .join("")}
        </div>
      </section>
    </section>`;
  }

  function handleGlobalClick(target, ctx) {
    const jumpTreeBtn = target.closest("[data-jump-tree-ch]");
    if (jumpTreeBtn) {
      window.ForgeKnowledgeTree?.openChapter?.(jumpTreeBtn.dataset.jumpTreeBook || "", jumpTreeBtn.dataset.jumpTreeCh || "");
      ctx.switchTab?.("primer");
      return true;
    }
    if (ctx.tab === "practice" && handleClick(target, ctx, ctx.kb, window.ForgeAcademyLab)) return true;
    if (target.closest("[data-iv-random]")) { ctx.triggerRandomQuiz?.(); return true; }
    if (target.closest("[data-iv-archive]")) { window.ForgeInterview?.openArchiveModal?.(); return true; }
    if (target.closest("[data-iv-config]")) { window.ForgeInterview?.openSettingsModal?.(); return true; }
    const ivQBtn = target.closest("[data-iv-qid]");
    if (ivQBtn) { window.ForgeInterview?.openStudio?.(ivQBtn.dataset.ivQid); return true; }
    return false;
  }

  window.ForgePracticeView = {
    renderPracticeHub,
    renderToolboxQuickStrip,
    renderInterviewHub,
    handleClick,
    handleGlobalClick,
    setDomain(domainId) {
      if (DOMAINS.some((d) => d.id === domainId)) ui.domainId = domainId;
    },
  };
  // Backward compatibility alias
  window.ForgePrimerEng = {
    renderPlaybookLesson: () => "",
    handleClick: () => false,
  };
})();
