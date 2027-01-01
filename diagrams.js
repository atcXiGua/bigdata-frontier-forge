(() => {
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");
  const esc = (s) => (window.ForgeCore ? window.ForgeCore.escapeHtml(s) : String(s ?? ""));
  const md = (s) => (window.ForgeCore ? window.ForgeCore.renderInlineMarkdown(s) : esc(s));

  let playTimer = null;

  function getRuntime(state, d) {
    if (!state.diagramState[d.id]) {
      state.diagramState[d.id] = { step: 0, inspectedNodeId: null, playing: true };
    }
    return state.diagramState[d.id];
  }

  function renderDetailInner(d, rt) {
    const stage = d.stages[rt.step] || d.stages[0];
    const inspectedNode = rt.inspectedNodeId ? d.nodes.find((n) => n.id === rt.inspectedNodeId) : null;
    if (inspectedNode) {
      return `
        <div class="diagram-detail-head">
          <span class="badge">${esc(inspectedNode.badge)}</span>
          <button type="button" class="btn btn-ghost btn-xs diagram-back-stage-btn">返回当前步骤 (${rt.step + 1}/${d.stages.length})</button>
        </div>
        <h3 style="margin: 6px 0 8px;">${esc(inspectedNode.title)}</h3>
        <p class="section-text">${md(inspectedNode.summary)}</p>
        <div class="pitfall-grid" style="margin-top: 12px;">
          <div class="pitfall-cell">
            <div class="section-heading">${fi("bulb")} 典型示例</div>
            <p class="section-text">${md(inspectedNode.example)}</p>
          </div>
          <div class="pitfall-cell">
            <div class="section-heading">${fi("alert", "fi-warn")} 架构红线</div>
            <p class="section-text">${md(inspectedNode.redline)}</p>
          </div>
        </div>`;
    }
    return `
      <div class="diagram-detail-head">
        <span class="badge">阶段 ${rt.step + 1} / ${d.stages.length} · ${esc(stage.title)}</span>
        <span class="stat-sub">提示：可直接点击上方任意节点查看详解</span>
      </div>
      <p class="section-text" style="margin-top: 8px;">${md(stage.desc)}</p>
      <div class="pitfall-grid" style="margin-top: 12px;">
        <div class="pitfall-cell">
          <div class="section-heading">${fi("wrench")} 工程要点</div>
          <p class="section-text">${md(stage.engineering_point)}</p>
        </div>
        <div class="pitfall-cell">
          <div class="section-heading">${fi("overview")} 实测案例</div>
          <p class="section-text">${md(stage.case_study)}</p>
        </div>
      </div>`;
  }

  function renderRelatedStrip(d, kb) {
    if (!window.ForgeCore?.findRelatedAssets) return "";
    const related = window.ForgeCore.findRelatedAssets(d, kb, 3).filter((x) => x._kind !== "diagrams");
    if (!related.length) return "";
    const kindLabel = { questions: "题库", prompts: "模板", pitfalls: "避坑" };
    return `
      <div class="diagram-related-strip">
        <span class="stat-sub">${fi("graph")} 联动精读：</span>
        ${related
          .map(
            (r) =>
              `<button type="button" class="btn btn-ghost btn-xs digest-open-drawer-btn" data-target-tab="${esc(r._kind)}" data-target-id="${esc(r.id)}">[${esc(kindLabel[r._kind] || "资产")}] ${esc(r.title.slice(0, 26))}${r.title.length > 26 ? "..." : ""}</button>`
          )
          .join("")}
      </div>`;
  }

  function renderDiagrams(items, state, kb) {
    return items
      .map((d) => {
        if (d.locked && window.ForgeVault?.renderLockedDiagramCard) return window.ForgeVault.renderLockedDiagramCard(d);
        const rt = getRuntime(state, d);
        const stage = d.stages[rt.step] || d.stages[0];
        const inspectedNode = rt.inspectedNodeId ? d.nodes.find((n) => n.id === rt.inspectedNodeId) : null;

        const edgePillsSvg = [];
        const edgesSvg = d.edges
          .map((e) => {
            const active = !inspectedNode && stage.active_edges.includes(e.id);
            const marker = active ? "url(#arrow-active)" : "url(#arrow-muted)";
            if (e.pill) {
              edgePillsSvg.push(
                `<g class="edge-pill-group ${active ? "is-active" : ""}" data-edge-pill="${esc(e.id)}">
                   <rect class="edge-pill-bg" x="${e.pill.x}" y="${e.pill.y}" width="${e.pill.w}" height="22" rx="11"></rect>
                   <text class="edge-pill-text" x="${e.pill.x + e.pill.w / 2}" y="${e.pill.y + 14.5}">${esc(e.pill.text)}</text>
                 </g>`
              );
            }
            const packetHtml = active
              ? `<circle class="diagram-packet" data-packet-edge="${esc(e.id)}" r="4"><animateMotion dur="1.8s" repeatCount="indefinite" path="${e.d}" /></circle>`
              : "";
            return `<path class="flow-edge ${active ? "is-active" : ""}" data-edge-id="${esc(e.id)}" d="${e.d}" marker-end="${marker}"></path>${packetHtml}`;
          })
          .join("");

        const nodesSvg = d.nodes
          .map((n) => {
            const isInspected = inspectedNode && inspectedNode.id === n.id;
            const isActive = !inspectedNode && stage.active_nodes.includes(n.id);
            const cx = n.x + n.w / 2;
            const cy = n.y + n.h / 2;
            const cls = [
              "mem-node",
              n.kind === "engine" ? "is-engine" : "",
              isActive ? "is-active" : "",
              isInspected ? "is-inspected" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const textLines = n.sub2
              ? `<text class="node-title" x="${cx}" y="${cy - 14}">${esc(n.label)}</text>
                 <text class="node-sub" x="${cx}" y="${cy + 6}">${esc(n.sub)}</text>
                 <text class="node-sub" x="${cx}" y="${cy + 24}">${esc(n.sub2)}</text>`
              : `<text class="node-title" x="${cx}" y="${cy - 4}">${esc(n.label)}</text>
                 <text class="node-sub" x="${cx}" y="${cy + 14}">${esc(n.sub)}</text>`;
            return `<g class="${cls}" data-node-id="${esc(n.id)}" role="button" tabindex="0">
                      <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${n.rx}"></rect>
                      ${textLines}
                    </g>`;
          })
          .join("");

        return `
        <article id="card-${esc(d.id)}" class="card diagram-card" data-diagram-id="${esc(d.id)}">
          <div class="card-header">
            <div>
              <h2 class="card-title">${esc(d.title)}</h2>
              <div class="badges">
                <span class="badge badge-vendor-${esc(d.vendor_id || "community")}">${esc(d.vendor)}</span>
                <span class="badge">${esc(d.topic)}</span>
                <span class="badge badge-green">交互动态流转图解</span>
              </div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <button type="button" class="btn btn-ghost btn-sm share-diagram-btn" data-diagram-id="${esc(d.id)}">${fi("share")} 分享</button>
              <button type="button" class="btn btn-primary btn-sm diagram-play-btn">${rt.playing ? `${fi("pause")} 暂停演示` : `${fi("play")} 自动播放`}</button>
            </div>
          </div>
          <p class="stat-mini-desc">${esc(d.subtitle)}</p>

          <div class="diagram-stage-wrap">
            <svg class="diagram-svg" viewBox="${esc(d.viewBox || "0 0 680 416")}" role="img" aria-label="${esc(d.title)}">
              <defs>
                <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8"></path>
                </marker>
                <marker id="arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"></path>
                </marker>
              </defs>
              ${edgesSvg}
              ${nodesSvg}
              ${edgePillsSvg.join("")}
            </svg>
          </div>

          <div class="diagram-controls">
            <div class="diagram-nav-left">
              <button type="button" class="btn btn-xs diagram-prev-btn">← 上一步</button>
              <span class="stat-sub diagram-step-counter"><strong>${rt.step + 1} / ${d.stages.length}</strong></span>
              <button type="button" class="btn btn-xs diagram-next-btn">下一步 →</button>
            </div>
            <div class="step-dots">
              ${d.stages
                .map(
                  (st, i) =>
                    `<button type="button" class="step-dot ${i === rt.step && !inspectedNode ? "active" : ""}" data-step="${i}" title="${esc(st.title)}"></button>`
                )
                .join("")}
            </div>
          </div>

          <div class="diagram-detail-panel">${renderDetailInner(d, rt)}</div>

          <div class="evidence-box">
            来源：${window.ForgePrimer ? window.ForgePrimer.renderSourceLink(d) : `<a href="${esc(d.source_url)}" target="_blank" rel="noopener noreferrer">${esc(d.source_title)} ↗</a>`}
          </div>
          ${renderRelatedStrip(d, kb)}
        </article>`;
      })
      .join("");
  }

  function updateCardInPlace(card, d, state) {
    const rt = getRuntime(state, d);
    const stage = d.stages[rt.step] || d.stages[0];
    const inspectedNode = rt.inspectedNodeId ? d.nodes.find((n) => n.id === rt.inspectedNodeId) : null;
    const svgEl = card.querySelector(".diagram-svg");

    if (svgEl) {
      svgEl.querySelectorAll(".diagram-packet").forEach((el) => el.remove());
    }

    card.querySelectorAll(".flow-edge").forEach((el) => {
      const edgeId = el.dataset.edgeId;
      const active = !inspectedNode && stage.active_edges.includes(edgeId);
      el.classList.toggle("is-active", active);
      el.setAttribute("marker-end", active ? "url(#arrow-active)" : "url(#arrow-muted)");
      if (active && svgEl) {
        const edgeObj = d.edges.find((x) => x.id === edgeId);
        if (edgeObj) {
          const ns = "http://www.w3.org/2000/svg";
          const circle = document.createElementNS(ns, "circle");
          circle.setAttribute("class", "diagram-packet");
          circle.setAttribute("r", "4");
          const anim = document.createElementNS(ns, "animateMotion");
          anim.setAttribute("dur", "1.8s");
          anim.setAttribute("repeatCount", "indefinite");
          anim.setAttribute("path", edgeObj.d);
          circle.appendChild(anim);
          el.insertAdjacentElement("afterend", circle);
        }
      }
    });
    card.querySelectorAll(".edge-pill-group").forEach((el) => {
      const active = !inspectedNode && stage.active_edges.includes(el.dataset.edgePill);
      el.classList.toggle("is-active", active);
    });
    card.querySelectorAll(".mem-node").forEach((el) => {
      const nid = el.dataset.nodeId;
      el.classList.toggle("is-inspected", Boolean(inspectedNode && inspectedNode.id === nid));
      el.classList.toggle("is-active", !inspectedNode && stage.active_nodes.includes(nid));
    });
    const counter = card.querySelector(".diagram-step-counter");
    if (counter) counter.innerHTML = `<strong>${rt.step + 1} / ${d.stages.length}</strong>`;
    const playBtn = card.querySelector(".diagram-play-btn");
    if (playBtn) playBtn.innerHTML = rt.playing ? `${fi("pause")} 暂停演示` : `${fi("play")} 自动播放`;
    card.querySelectorAll(".step-dot").forEach((dot) => {
      dot.classList.toggle("active", Number(dot.dataset.step) === rt.step && !inspectedNode);
    });
    const panel = card.querySelector(".diagram-detail-panel");
    if (panel) panel.innerHTML = renderDetailInner(d, rt);
  }

  function syncAutoPlay(state, kb) {
    clearInterval(playTimer);
    playTimer = null;
    if (state.tab !== "diagrams" && state.tab !== "primer") return;
    const activePlay = kb.diagrams.some((d) => {
      if (d.locked || !Array.isArray(d.stages) || !d.stages.length) return false;
      const rt = getRuntime(state, d);
      return rt.playing && !rt.inspectedNodeId;
    });
    if (!activePlay) return;
    playTimer = setInterval(() => {
      if (state.tab !== "diagrams" && state.tab !== "primer") return;
      for (const d of kb.diagrams) {
        if (d.locked || !Array.isArray(d.stages) || d.stages.length <= 1) continue;
        const rt = getRuntime(state, d);
        if (rt.playing && !rt.inspectedNodeId) {
          rt.step = (rt.step + 1) % d.stages.length;
          const card = document.querySelector(`.diagram-card[data-diagram-id="${CSS.escape(d.id)}"]`);
          if (card) updateCardInPlace(card, d, state);
        }
      }
    }, 3400);
  }

  window.ForgeDiagrams = {
    getRuntime,
    renderDiagrams,
    updateCardInPlace,
    syncAutoPlay,
  };
})();
