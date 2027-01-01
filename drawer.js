(() => {
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");
  const esc = (s) => (window.ForgeCore ? window.ForgeCore.escapeHtml(s) : String(s ?? ""));
  const md = (s) => (window.ForgeCore ? window.ForgeCore.renderInlineMarkdown(s) : esc(s));
  const richMd = (s) => (window.ForgeCore ? window.ForgeCore.renderRichMarkdown(s) : md(s));
  const hl = (code, lang) => (window.ForgeCore ? window.ForgeCore.highlightCode(code, lang) : esc(code));

  // Per-template live variable values map: { [promptId]: { [varName]: value } }
  const liveVarValues = {};

  function getRenderedTemplateText(item) {
    const vals = liveVarValues[item.id] || {};
    return String(item.template || "").replace(/\{\{([^}]+)\}\}/g, (full, rawName) => {
      const key = rawName.trim();
      const v = vals[key];
      return v && String(v).trim() ? String(v).trim() : full;
    });
  }

  function fillTemplateDefaults(item) {
    const map = {};
    (item.variables || []).forEach((v) => {
      const def = window.ForgeCore?.inferVariableDefault?.(v.name, v.description) || "";
      if (def) map[v.name] = def;
    });
    liveVarValues[item.id] = map;
  }

  function resetTemplateVars(item) {
    liveVarValues[item.id] = {};
  }

  function setTemplateVar(promptId, varName, value) {
    if (!liveVarValues[promptId]) liveVarValues[promptId] = {};
    liveVarValues[promptId][varName] = value;
  }

  function renderRelatedGraphHtml(item, kb) {
    if (!window.ForgeCore?.findRelatedAssets) return "";
    const related = window.ForgeCore.findRelatedAssets(item, kb, 4);
    if (!related.length) return "";
    const kindLabels = { questions: "题库", prompts: "调优模板", pitfalls: "避坑指南", diagrams: "交互图解" };
    return `
      <div class="section-block">
        <div class="section-heading">${fi("graph")} 关联知识图谱（同专题与能力标签联动）</div>
        <div class="related-graph-grid">
          ${related
            .map(
              (r) => `
            <div class="related-graph-card" data-related-kind="${esc(r._kind)}" data-related-id="${esc(r.id)}">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="badge">${esc(kindLabels[r._kind] || "资产")}</span>
                ${r.level ? `<span class="badge badge-neutral">${esc(r.level)}</span>` : ""}
              </div>
              <div class="related-graph-title">${esc(r.title)}</div>
            </div>`
            )
            .join("")}
        </div>
      </div>`;
  }

  function renderDrawer(ctx) {
    const { state, kb, TRACK_LABELS, SEVERITY_LABELS, getDrawerItem, filterListForTab, closeDrawer } = ctx;
    if (!state.drawer.open) return;
    const { tab: tabKey, id } = state.drawer;
    const item = getDrawerItem(tabKey, id);
    if (!item) {
      closeDrawer();
      return;
    }

    const list = filterListForTab(tabKey);
    const curIdx = list.findIndex((x) => x.id === id);
    const posText = curIdx >= 0 ? `${curIdx + 1} / ${list.length}` : "";

    const headerEl = document.getElementById("readerDrawerHeader");
    const bodyEl = document.getElementById("readerDrawerBody");
    const footerEl = document.getElementById("readerDrawerFooter");

    let primaryBtnHtml = "";
    if (tabKey === "questions") {
      primaryBtnHtml = `<button type="button" class="btn btn-primary btn-xs drawer-mock-btn">${fi("interview")} 沉浸模拟面试</button>`;
    } else if (tabKey === "prompts") {
      primaryBtnHtml = `<button type="button" class="btn btn-primary btn-xs drawer-copy-prompt-btn">${fi("copy")} 复制当前成品代码</button>`;
    }

    const isBookmarked = Boolean(window.ForgePlatform?.isBookmarked?.(item.id));
    if (headerEl) {
      headerEl.innerHTML = `
        <div class="drawer-nav-group">
          <button type="button" class="btn btn-ghost btn-xs drawer-prev-btn" ${list.length <= 1 ? "disabled" : ""}>← 上一条</button>
          <span class="stat-sub">${esc(posText)}</span>
          <button type="button" class="btn btn-ghost btn-xs drawer-next-btn" ${list.length <= 1 ? "disabled" : ""}>下一条 →</button>
        </div>
        <div class="drawer-nav-group">
          <button type="button" class="btn btn-ghost btn-xs drawer-bookmark-btn ${isBookmarked ? "btn-bookmark-active" : ""}" title="本地收藏此条目">${isBookmarked ? `${fi("starFilled", "fi-star-active")} 已收藏` : `${fi("star")} 收藏`}</button>
          <button type="button" class="btn btn-ghost btn-xs drawer-share-btn" title="复制直达链接与推荐文案">${fi("share")} 分享</button>
          ${primaryBtnHtml}
          <button type="button" class="btn btn-ghost btn-xs drawer-close-btn">← 返回</button>
        </div>`;
    }

    const subTagsHtml = (item.sub_tags || [])
      .map((t) => `<button type="button" class="badge badge-subtag drawer-subtag-btn" data-subtag="${esc(t)}"># ${esc(t)}</button>`)
      .join("");

    let lifecycleHtml = "";
    if (item.lifecycle === "superseded") {
      lifecycleHtml = `<div class="lifecycle-banner">${fi("alert", "fi-warn")} <strong>代际更新提示：</strong>该条目已标记为已被新范式取代${item.lifecycle_note ? `（${esc(item.lifecycle_note)}）` : ""}。</div>`;
    } else if (item.lifecycle === "archived") {
      lifecycleHtml = `<div class="lifecycle-banner">${fi("archive")} <strong>历史归档条目：</strong>仅作技术演进参考。</div>`;
    }
    const classicBadgeHtml = item.lifecycle === "classic" ? `<span class="badge badge-classic">${fi("star")} 常青经典</span>` : "";
    const plainSummaryHtml = item.plain_summary
      ? `<div class="plain-summary-banner"><span class="plain-summary-label">${fi("bulb")} 一句话看懂</span><div class="plain-summary-body">${md(item.plain_summary)}</div></div>`
      : "";

    let contentHtml = "";
    if (tabKey === "questions") {
      const summary = window.ForgeInterview?.getQuestionSummary?.(item.id);
      const scoreBadge =
        summary && summary.attemptsCount > 0
          ? `<span class="badge badge-green">模拟最高 ${summary.bestScore ?? "--"} 分 (${summary.attemptsCount}次)</span>`
          : "";
      const srMap = window.ForgeCore?.loadSrMap?.() || {};
      const srInfo = srMap[item.id];
      const srNote = srInfo
        ? `已复习 ${srInfo.srCount} 次 · 下次间隔 ${srInfo.srIntervalDays} 天`
        : "按记忆曲线自评掌握度，自动排入每日复习队列";

      contentHtml = `
        ${lifecycleHtml}
        <h2 class="drawer-title">${md(item.title)}</h2>
        <div class="badges" style="margin-bottom: 14px;">
          <span class="badge badge-vendor-${esc(item.vendor_id || "community")}">${esc(item.vendor)}</span>
          <span class="badge">${esc(item.topic)}</span>
          <span class="badge badge-neutral">${esc(TRACK_LABELS[item.track] || item.track)}</span>
          <span class="badge badge-neutral">${esc(item.difficulty)}</span>
          ${classicBadgeHtml}
          ${scoreBadge}
          ${subTagsHtml}
        </div>
        ${plainSummaryHtml}
        <div class="section-block">
          <div class="section-heading">实战 / 面试场景</div>
          <div class="section-text">${richMd(item.scenario)}</div>
        </div>
        ${window.ForgeInterview?.renderCardStripHtml ? window.ForgeInterview.renderCardStripHtml(item) : ""}
        <div class="sr-rating-bar">
          <div>
            <div style="font-size:12.5px;font-weight:700;">${fi("repeat")} 间隔重复自评调度</div>
            <div class="stat-sub">${esc(srNote)}</div>
          </div>
          <div class="sr-rating-btns">
            <button type="button" class="sr-btn is-again ${srInfo?.srRating === "again" ? "active" : ""}" data-sr-rate="again">再练一次 (1天)</button>
            <button type="button" class="sr-btn is-hard ${srInfo?.srRating === "hard" ? "active" : ""}" data-sr-rate="hard">有点模糊 (3天)</button>
            <button type="button" class="sr-btn is-good ${srInfo?.srRating === "good" ? "active" : ""}" data-sr-rate="good">已吃透 (拉长间隔)</button>
          </div>
        </div>
        <div style="margin-top: 10px;">
          <button type="button" class="btn btn-ghost btn-xs drawer-toggle-answer-btn">
            ${state.drawer.showAnswer ? `${fi("eyeOff")} 隐藏参考解析（自测模式）` : `${fi("eye")} 展开参考高分解析`}
          </button>
        </div>
        ${
          state.drawer.showAnswer
            ? `<div class="section-block">
                 <div class="section-heading">参考高分回答</div>
                 <div class="section-text">${richMd(item.reference_answer)}</div>
               </div>
               <div class="section-block">
                 <div class="section-heading">核心采分点</div>
                 <ul class="bullet-list">${(item.key_points || []).map((pt) => `<li>${md(pt)}</li>`).join("")}</ul>
               </div>
               <div class="section-block">
                 <div class="section-heading">面试官 / 架构评审连环追问</div>
                 <ul class="bullet-list">${(item.follow_up_questions || []).map((fq) => `<li>${md(fq)}</li>`).join("")}</ul>
               </div>
               <div class="section-block">
                 <div class="section-heading">常见踩坑答法</div>
                 <div class="section-text">${richMd(item.common_mistakes)}</div>
               </div>`
            : ""
        }
        <div class="evidence-box">
          <strong>原文溯源：</strong>${md(item.evidence_quote)}<br/>
          来源：${window.ForgePrimer ? window.ForgePrimer.renderSourceLink(item) : `<a href="${esc(item.source_url)}" target="_blank" rel="noopener noreferrer">${esc(item.source_title)} ↗</a>`}
        </div>`;
    } else if (tabKey === "prompts") {
      const vals = liveVarValues[item.id] || {};
      const renderedCode = getRenderedTemplateText(item);
      const varsList = item.variables || [];

      const studioHtml = varsList.length
        ? `
          <div class="var-studio-box">
            <div class="var-studio-head">
              <div>
                <strong style="font-size:13px;">${fi("sliders")} 交互式参数工作台（实时生成可执行代码）</strong>
                <div class="var-studio-hint">修改下方参数，下方 SQL/YAML 模板即时替换，可直接复制上线。</div>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-ghost btn-xs drawer-fill-defaults-btn">一键填入示例值</button>
                <button type="button" class="btn btn-ghost btn-xs drawer-reset-vars-btn">重置占位符</button>
              </div>
            </div>
            <div class="var-studio-grid">
              ${varsList
                .map(
                  (v) => `
                <div class="var-studio-field">
                  <label for="var-${esc(v.name)}">{{${esc(v.name)}}}</label>
                  <input id="var-${esc(v.name)}" type="text" data-live-var="${esc(v.name)}" value="${esc(vals[v.name] || "")}" placeholder="${esc(window.ForgeCore?.inferVariableDefault?.(v.name, v.description) || v.name)}" />
                  <span class="var-studio-hint">${esc(v.description)}</span>
                </div>`
                )
                .join("")}
            </div>
          </div>`
        : "";

      contentHtml = `
        ${lifecycleHtml}
        <h2 class="drawer-title">${md(item.title)}</h2>
        <div class="badges" style="margin-bottom: 14px;">
          <span class="badge badge-vendor-${esc(item.vendor_id || "community")}">${esc(item.vendor)}</span>
          <span class="badge">${esc(item.topic)}</span>
          <span class="badge badge-neutral">角色：${esc(item.role)}</span>
          ${classicBadgeHtml}
          ${subTagsHtml}
        </div>
        ${plainSummaryHtml}
        <div class="section-block">
          <div class="section-heading">适用场景</div>
          <div class="section-text">${richMd(item.use_case)}</div>
        </div>
        ${studioHtml}
        <div class="section-block">
          <div class="section-heading">实时渲染成品模板</div>
          <div class="rich-code-wrap" style="margin:6px 0 0;">
            <div class="rich-code-head">
              <span>PRODUCTION TEMPLATE PREVIEW</span>
              <button type="button" class="btn btn-ghost btn-xs drawer-copy-prompt-btn">${fi("copy")} 复制成品</button>
            </div>
            <pre id="drawerLiveTemplatePre" class="rich-code-pre"><code>${hl(renderedCode, "")}</code></pre>
          </div>
        </div>
        <div class="pitfall-grid">
          <div class="pitfall-cell">
            <div class="section-heading">${fi("alert", "fi-err")} 常见反例</div>
            <div class="section-text">${richMd(item.anti_pattern)}</div>
          </div>
          <div class="pitfall-cell">
            <div class="section-heading">${fi("target")} 调优建议</div>
            <div class="section-text">${richMd(item.tuning_tips)}</div>
          </div>
        </div>
        <div class="evidence-box">
          <strong>方法论溯源：</strong>${md(item.evidence_quote)}<br/>
          来源：${window.ForgePrimer ? window.ForgePrimer.renderSourceLink(item) : `<a href="${esc(item.source_url)}" target="_blank" rel="noopener noreferrer">${esc(item.source_title)} ↗</a>`}
        </div>`;
    } else {
      contentHtml = `
        ${lifecycleHtml}
        <h2 class="drawer-title">${md(item.title)}</h2>
        <div class="badges" style="margin-bottom: 14px;">
          <span class="badge badge-${esc(item.severity)}">${esc(SEVERITY_LABELS[item.severity] || item.severity)}</span>
          <span class="badge badge-vendor-${esc(item.vendor_id || "community")}">${esc(item.vendor)}</span>
          <span class="badge">${esc(item.topic)}</span>
          ${classicBadgeHtml}
          ${subTagsHtml}
        </div>
        ${plainSummaryHtml}
        <div class="pitfall-grid">
          <div class="pitfall-cell">
            <div class="section-heading">${fi("alert", "fi-err")} 线上 / 落地现象</div>
            <div class="section-text">${richMd(item.symptom)}</div>
          </div>
          <div class="pitfall-cell">
            <div class="section-heading">${fi("search")} 底层根因</div>
            <div class="section-text">${richMd(item.root_cause)}</div>
          </div>
          <div class="pitfall-cell">
            <div class="section-heading">${fi("close", "fi-err")} 踩坑做法</div>
            <div class="section-text">${richMd(item.bad_practice)}</div>
          </div>
          <div class="pitfall-cell">
            <div class="section-heading">${fi("layers")} 架构级解法</div>
            <div class="section-text">${richMd(item.architectural_fix)}</div>
          </div>
        </div>
        <div class="section-block">
          <div class="section-heading">${fi("checkCircle", "fi-ok")} 确定性验收锚点</div>
          <div class="section-text">${richMd(item.verification_anchor)}</div>
        </div>
        <div class="evidence-box">
          <strong>案例溯源：</strong>${md(item.evidence_quote)}<br/>
          来源：${window.ForgePrimer ? window.ForgePrimer.renderSourceLink(item) : `<a href="${esc(item.source_url)}" target="_blank" rel="noopener noreferrer">${esc(item.source_title)} ↗</a>`}
        </div>`;
    }

    const relatedHtml = renderRelatedGraphHtml(item, kb);
    const savedNote = window.ForgePlatform?.getNote?.(item.id) || "";
    const noteAndFeedbackHtml = `
      <div class="drawer-note-box">
        <div class="drawer-note-head">
          <span class="section-heading" style="margin:0;">${fi("note")} 我的个人工程笔记（本地自动保存）</span>
          <span id="drawerNoteStatus" class="stat-sub">${savedNote ? "已保存" : "可记录面试心得或实战踩坑"}</span>
        </div>
        <textarea id="drawerNoteInput" class="drawer-note-input" placeholder="记下你对这条知识的提炼、项目参数对比或追问思路...">${esc(savedNote)}</textarea>
        <div class="drawer-feedback-row">
          <span class="stat-sub">发现勘误、有更好的实践或想补充案例？</span>
          <button type="button" class="btn btn-ghost btn-xs drawer-feedback-btn">${fi("message")} 纠错 / 补充反馈</button>
        </div>
      </div>`;

    if (bodyEl) {
      bodyEl.innerHTML = `${contentHtml}${relatedHtml}${noteAndFeedbackHtml}`;
      if (tabKey === "questions" && window.ForgeInterview?.bindCard) {
        window.ForgeInterview.bindCard(bodyEl, item);
      }
    }

    if (footerEl) {
      if (tabKey === "questions") {
        const st = state.progress.questions[item.id] || "";
        footerEl.innerHTML = `
          <div class="status-group">
            <button type="button" class="status-btn ${st === "mastered" ? "active-mastered" : ""}" data-drawer-qstatus="mastered">${fi("checkCircle", "fi-ok")} 已掌握</button>
            <button type="button" class="status-btn ${st === "review" ? "active-review" : ""}" data-drawer-qstatus="review">${fi("reset")} 需复习</button>
            <button type="button" class="status-btn ${st === "hard" ? "active-hard" : ""}" data-drawer-qstatus="hard">${fi("alert", "fi-warn")} 不会/重点</button>
          </div>
          <span class="stat-sub">ID: ${esc(item.id)}</span>`;
      } else if (tabKey === "pitfalls") {
        const checked = Boolean(state.progress.pitfalls[item.id]);
        footerEl.innerHTML = `
          <label class="toggle-inline">
            <input type="checkbox" id="drawerPitfallCheck" ${checked ? "checked" : ""} />
            <span>${checked ? `${fi("checkCircle", "fi-ok")} 已排查 / 内化` : "标记为已排查"}</span>
          </label>
          <span class="stat-sub">ID: ${esc(item.id)}</span>`;
      } else {
        footerEl.innerHTML = `
          <span class="stat-sub">填写上方变量可实时生成生产代码并一键复制</span>
          <span class="stat-sub">ID: ${esc(item.id)}</span>`;
      }
    }
  }

  function updateLiveTemplatePreview(item) {
    const pre = document.getElementById("drawerLiveTemplatePre");
    if (!pre || !item) return;
    const codeEl = pre.querySelector("code");
    if (codeEl) codeEl.innerHTML = hl(getRenderedTemplateText(item), "");
  }

  window.ForgeDrawer = {
    renderDrawer,
    getRenderedTemplateText,
    fillTemplateDefaults,
    resetTemplateVars,
    setTemplateVar,
    updateLiveTemplatePreview,
  };
})();
