(() => {
  const TREE_STATE_KEY = "bdf_knowledge_tree_v2";
  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");

  const state = loadState();
  let searchText = "";

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(TREE_STATE_KEY) || "{}");
      return {
        bookId: typeof raw.bookId === "string" ? raw.bookId : "",
        chapterId: typeof raw.chapterId === "string" ? raw.chapterId : "",
        done: raw && typeof raw.done === "object" && raw.done ? raw.done : {},
      };
    } catch {
      return { bookId: "", chapterId: "", done: {} };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(TREE_STATE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }

  function openExpandModal(title, contentHtml, extraClass) {
    if (typeof document === "undefined") return;
    closeExpandModal();
    const wrap = document.createElement("div");
    wrap.id = "forgeExpandModal";
    wrap.className = "forge-expand-backdrop";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.innerHTML = `<div class="forge-expand-dialog ${extraClass || ""}">
      <div class="forge-expand-head">
        <strong>${title}</strong>
        <button type="button" class="btn btn-ghost btn-xs" data-expand-close="1">${fi("close")} 关闭 (Esc)</button>
      </div>
      <div class="forge-expand-body">${contentHtml}</div>
    </div>`;
    document.body.appendChild(wrap);
    document.body.style.overflow = "hidden";
  }

  function closeExpandModal() {
    if (typeof document === "undefined") return;
    const old = document.getElementById("forgeExpandModal");
    if (old) old.remove();
    document.body.style.overflow = "";
  }

  if (typeof document !== "undefined") {
    document.addEventListener("click", (ev) => {
      const closeBtn = ev.target && ev.target.closest ? ev.target.closest("[data-expand-close]") : null;
      if (closeBtn || (ev.target && ev.target.id === "forgeExpandModal")) {
        closeExpandModal();
        return;
      }
      if (ev.target && ev.target.closest && ev.target.closest("#forgeExpandModal")) return;
      if (ev.target && ev.target.closest && ev.target.closest("a, button, input, summary")) return;
      const sel = window.getSelection ? String(window.getSelection()).trim() : "";
      if (sel) return;
      const box = ev.target && ev.target.closest ? ev.target.closest("[data-expand-box]") : null;
      if (!box) return;
      const title = box.dataset.expandTitle || "全景详情";
      const bodyEl = box.querySelector("[data-expand-content]");
      if (!bodyEl) return;
      openExpandModal(title, bodyEl.innerHTML, box.dataset.expandClass || "");
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") closeExpandModal();
    });
  }

  function renderDiagram(diag, esc) {
    if (!diag || !Array.isArray(diag.lanes) || !diag.lanes.length) return "";
    const lanesHtml = diag.lanes
      .map((lane, idx) => {
        const nodes = (lane.nodes || [])
          .map(
            (n) => `<div class="eng-topo-node">
              <div class="eng-topo-node-name">${esc(n.name)}</div>
              <div class="eng-topo-node-meta">${esc(n.meta)}</div>
            </div>`
          )
          .join("");
        const arrow = idx < diag.lanes.length - 1 ? `<div class="eng-topo-arrow" aria-hidden="true">→</div>` : "";
        return `<div class="eng-topo-lane eng-tone-${esc(lane.tone || "neutral")}">
          <div class="eng-topo-lane-head">${esc(lane.stage)}</div>
          <div class="eng-topo-nodes">${nodes}</div>
        </div>${arrow}`;
      })
      .join("");
    const title = diag.title || "原理与结构图解";
    return `<div class="eng-topo-wrap is-expandable" data-expand-box="1" data-expand-title="${esc(title)}" data-expand-class="is-wide-topo" title="点击放大查看">
      <div class="eng-topo-title">
        <span class="eng-box-title-l">${fi("layers")} <span>${esc(title)}</span></span>
      </div>
      <div data-expand-content="1">
        <div class="eng-topo-board" data-lanes="${diag.lanes.length}">${lanesHtml}</div>
      </div>
    </div>`;
  }

  function renderTable(tbl, esc) {
    if (!tbl || !Array.isArray(tbl.columns) || !Array.isArray(tbl.rows)) return "";
    const title = tbl.table_title || "机制对比表";
    return `<div class="st-table-card is-expandable" data-expand-box="1" data-expand-title="${esc(title)}" title="点击放大查看">
      ${tbl.table_title ? `<div class="st-table-head"><span class="eng-box-title-l">${fi("database")} <span>${esc(title)}</span></span></div>` : ""}
      <div class="st-table-scroll" data-expand-content="1">
        <table class="st-mini-table">
          <thead><tr>${tbl.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
          <tbody>${tbl.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
    </div>`;
  }

  function renderShelfL1(books, esc) {
    const q = searchText.trim().toLowerCase();
    const totalCh = books.reduce((s, b) => s + (b.chapters?.length || 0), 0);
    const doneCh = books.reduce((s, b) => s + (b.chapters || []).filter((c) => Boolean(state.done[c.id])).length, 0);

    // Cross-book concept search matches
    let searchResHtml = "";
    if (q) {
      const hits = [];
      books.forEach((b) => {
        (b.chapters || []).forEach((ch) => {
          const hay = `${b.title} ${ch.title} ${ch.summary} ${(ch.keywords || []).join(" ")} ${(ch.sections || []).map((x) => x.heading).join(" ")}`.toLowerCase();
          if (hay.includes(q)) hits.push({ book: b, ch });
        });
      });
      searchResHtml = hits.length
        ? `<div class="kb-search-hits">
            <div class="kb-search-hits-head">跨书检索命中 ${hits.length} 个章节（点击直接下钻精读）</div>
            <div class="kb-search-hits-grid">
              ${hits
                .map(
                  ({ book, ch }) => `<button type="button" class="kb-hit-card" data-kt-open-book="${esc(book.id)}" data-kt-open-ch="${esc(ch.id)}">
                    <span class="kb-hit-book">${esc(book.title)} · 第 ${esc(ch.num)} 章</span>
                    <strong>${esc(ch.title)}</strong>
                    <span>${esc(ch.summary)}</span>
                  </button>`
                )
                .join("")}
            </div>
          </div>`
        : `<div class="kb-search-hits"><div class="kb-search-hits-head">未找到包含“${esc(searchText)}”的概念章节</div></div>`;
    }

    // Group standalone books cleanly by category
    const catOrder = [];
    const byCat = new Map();
    books.forEach((b) => {
      const cat = b.category || "核心专题";
      if (!byCat.has(cat)) {
        byCat.set(cat, []);
        catOrder.push(cat);
      }
      byCat.get(cat).push(b);
    });

    const groupsHtml = catOrder
      .map((cat) => {
        const list = byCat.get(cat) || [];
        const cardsHtml = list
          .map((book) => {
            const chs = book.chapters || [];
            const bDone = chs.filter((c) => Boolean(state.done[c.id])).length;
            const bPct = chs.length ? Math.round((bDone / chs.length) * 100) : 0;
            const previewHtml = chs
              .slice(0, 2)
              .map((c) => `<li><span>${esc(c.num)}</span>${esc(c.title)}</li>`)
              .join("");
            return `
              <article class="kb-book-card" data-kt-open-book="${esc(book.id)}" data-kt-open-ch="${esc(chs[0]?.id || "")}" tabindex="0" role="button">
                <div class="kb-book-top">
                  <span class="kb-book-count">${chs.length} 章 · 已学 ${bDone}/${chs.length}</span>
                </div>
                <h3 class="kb-book-name">${esc(book.title)}</h3>
                <p class="kb-book-desc">${esc(book.subtitle || "")}</p>
                <ul class="kb-book-preview">${previewHtml}${chs.length > 2 ? `<li class="kb-book-more">共 ${chs.length} 章完整目录，点击进入本书 →</li>` : ""}</ul>
                <div class="progress-bar" style="width:100%;margin-top:auto;"><div class="progress-fill" style="width:${bPct}%"></div></div>
              </article>`;
          })
          .join("");

        return `
          <section class="kb-shelf-group">
            <div class="kb-shelf-group-head">
              <h3>${esc(cat)}</h3>
              <span>${list.length} 册独立手册</span>
            </div>
            <div class="kb-shelf-grid">${cardsHtml}</div>
          </section>`;
      })
      .join("");

    return `
      <section class="kb-shelf">
        <header class="kb-shelf-hero">
          <div>
            <div class="kb-shelf-eyebrow">${fi("articles")} 知识书架 · 纯概念与组件原理大典（${books.length} 册 · ${totalCh} 章）</div>
            <h2 class="kb-shelf-title">一理论、一组件一本书——讲透底层概念与机制</h2>
            <p class="kb-shelf-sub">按理论、规范与核心组件独立成册，讲透底层概念与机制；工程实战按需单向引用对应章节。</p>
          </div>
          <div class="kb-shelf-tools">
            <div class="kb-shelf-stat">已掌握 <strong>${doneCh}</strong> / ${totalCh} 章</div>
            <input type="search" id="ktFilterInput" class="kt-filter-input kb-shelf-search" value="${esc(searchText)}" placeholder="搜索任意概念或机制（如 Watermark / 拉链表 / DQC）" aria-label="跨书搜索概念" />
          </div>
        </header>
        ${searchResHtml}
        ${groupsHtml}
      </section>`;
  }

  function renderBookReaderL2(books, book, deps) {
    const esc = (s) => (deps.escapeHtml ? deps.escapeHtml(s) : String(s || ""));
    const md = (s) => (deps.renderInlineMarkdown ? deps.renderInlineMarkdown(s) : esc(s));
    const mdBlock = (s) => (window.ForgeCore?.renderMarkdown ? window.ForgeCore.renderMarkdown(s) : `<p>${md(s)}</p>`);

    const chs = Array.isArray(book.chapters) ? book.chapters : [];
    let chIdx = chs.findIndex((c) => c.id === state.chapterId);
    if (chIdx < 0) chIdx = 0;
    const ch = chs[chIdx];
    if (!ch) return renderShelfL1(books, esc);
    state.chapterId = ch.id;

    const bDone = chs.filter((c) => Boolean(state.done[c.id])).length;
    const isDone = Boolean(state.done[ch.id]);
    const prevCh = chIdx > 0 ? chs[chIdx - 1] : null;
    const nextCh = chIdx < chs.length - 1 ? chs[chIdx + 1] : null;

    // Left sidebar ONLY shows THIS single book's TOC + active chapter's sub-section anchors
    const tocHtml = chs
      .map((item) => {
        const active = item.id === ch.id;
        const done = Boolean(state.done[item.id]);
        const subAnchors =
          active && Array.isArray(item.sections) && item.sections.length
            ? `<div class="kt-sub-anchors">
                ${item.sections
                  .map(
                    (sec, si) => `<button type="button" class="kt-sub-link" data-kt-scroll-sec="kt-sec-${si}">${esc(sec.heading)}</button>`
                  )
                  .join("")}
              </div>`
            : "";
        return `<div class="kt-toc-block">
          <button type="button" class="kt-nav-item ${active ? "is-active" : ""}" data-kt-open-book="${esc(book.id)}" data-kt-open-ch="${esc(item.id)}">
            <span class="kt-nav-num">${esc(item.num)}</span>
            <span class="kt-nav-title">${esc(item.title)}</span>
            ${done ? `<span class="kt-nav-check">${fi("check", "fi-ok")}</span>` : ""}
          </button>
          ${subAnchors}
        </div>`;
      })
      .join("");

    const sectionsHtml = (ch.sections || [])
      .map(
        (sec, si) => `<section class="kt-section" id="kt-sec-${si}">
          <h3 class="kt-sec-heading">${esc(sec.heading)}</h3>
          <div class="md-prose">${mdBlock(sec.body)}</div>
        </section>`
      )
      .join("");

    const widgetHtml =
      ch.widget_type && window.ForgePrimerStory?.renderWidget
        ? window.ForgePrimerStory.renderWidget(ch.widget_type, esc)
        : "";

    const rulesHtml =
      Array.isArray(ch.rules) && ch.rules.length
        ? `<section class="kt-rules-box">
            <div class="kt-rules-title">${fi("shield")} 核心设计原则、规范红线与易混辨析</div>
            <ul>${ch.rules.map((r) => `<li>${md(r)}</li>`).join("")}</ul>
          </section>`
        : "";

    return `
      <section class="kb-reader-wrap">
        <div class="kb-reader-topbar">
          <div class="kt-crumb">
            <button type="button" class="btn btn-ghost btn-xs" data-kt-back-shelf="1">← 返回知识书架</button>
            <span>/</span>
            <strong>${esc(book.title)}</strong>
            <span>/</span>
            <span>第 ${esc(ch.num)} 章</span>
          </div>
          <div class="kb-reader-top-right">
            <span class="kt-side-stat">本书进度 ${bDone}/${chs.length} 章</span>
            <button type="button" class="btn ${isDone ? "btn-ghost" : "btn-primary"} btn-xs" data-kt-done-ch="${esc(ch.id)}">
              ${isDone ? `${fi("checkCircle", "fi-ok")} 已掌握本章` : "标记本章已掌握"}
            </button>
          </div>
        </div>

        <div class="kt-shell">
          <aside class="kt-sidebar" aria-label="本书章节目录">
            <div class="kt-side-top">
              <div class="kt-book-cat">${esc(book.category || "独立手册")}</div>
              <div class="kt-book-title" style="padding:4px 0 0;">${esc(book.title)}</div>
            </div>
            <div class="kt-side-scroll">${tocHtml}</div>
          </aside>

          <article class="kt-reader">
            <header class="kt-ch-head">
              <div class="kt-ch-num-pill">第 ${esc(ch.num)} 章</div>
              <h2 class="kt-ch-title">${esc(ch.title)}</h2>
              <p class="kt-ch-summary">${md(ch.summary)}</p>
            </header>

            ${ch.diagram ? renderDiagram(ch.diagram, esc) : ""}
            ${sectionsHtml}
            ${ch.table ? renderTable(ch.table, esc) : ""}
            ${widgetHtml}
            ${rulesHtml}

            <nav class="primer-footer-nav" aria-label="本书章节翻页">
              ${
                prevCh
                  ? `<button type="button" class="btn btn-ghost btn-sm" data-kt-open-book="${esc(book.id)}" data-kt-open-ch="${esc(prevCh.id)}">← 上一章：${esc(prevCh.num)} ${esc(prevCh.title.slice(0, 18))}</button>`
                  : `<button type="button" class="btn btn-ghost btn-sm" data-kt-back-shelf="1">← 返回全部书架</button>`
              }
              ${
                nextCh
                  ? `<button type="button" class="btn btn-primary btn-sm" data-kt-open-book="${esc(book.id)}" data-kt-open-ch="${esc(nextCh.id)}">下一章：${esc(nextCh.num)} ${esc(nextCh.title.slice(0, 18))} →</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" data-kt-back-shelf="1">${fi("check")} 本书读完 · 返回知识书架</button>`
              }
            </nav>
          </article>
        </div>
      </section>`;
  }

  function renderKnowledgeTreeView(books, _kb, deps) {
    const esc = (s) => (deps.escapeHtml ? deps.escapeHtml(s) : String(s || ""));
    if (!Array.isArray(books) || !books.length) {
      return `<div class="empty-state">知识书架加载中...</div>`;
    }
    if (state.bookId) {
      const book = books.find((b) => b.id === state.bookId);
      if (book) return renderBookReaderL2(books, book, deps);
      state.bookId = "";
      state.chapterId = "";
    }
    return renderShelfL1(books, esc);
  }

  function openChapter(bookId, chapterId) {
    state.bookId = bookId || "";
    state.chapterId = chapterId || "";
    saveState();
  }

  function closeBook() {
    state.bookId = "";
    state.chapterId = "";
    saveState();
  }

  function handleClick(target, deps) {
    if (target.closest("[data-kt-back-shelf]")) {
      closeBook();
      deps.renderContent?.();
      window.scrollTo({ top: 0, behavior: "instant" });
      return true;
    }
    const openBtn = target.closest("[data-kt-open-book]");
    if (openBtn) {
      openChapter(openBtn.dataset.ktOpenBook || "", openBtn.dataset.ktOpenCh || "");
      deps.renderContent?.();
      window.scrollTo({ top: 0, behavior: "instant" });
      return true;
    }
    const secBtn = target.closest("[data-kt-scroll-sec]");
    if (secBtn) {
      const el = document.getElementById(secBtn.dataset.ktScrollSec);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return true;
    }
    const doneBtn = target.closest("[data-kt-done-ch]");
    if (doneBtn) {
      const cid = doneBtn.dataset.ktDoneCh;
      if (state.done[cid]) delete state.done[cid];
      else state.done[cid] = true;
      saveState();
      deps.renderContent?.();
      deps.showToast?.(state.done[cid] ? "已标记本章已掌握" : "已取消本章掌握标记");
      return true;
    }
    return false;
  }

  function handleInput(target, deps) {
    if (target && target.id === "ktFilterInput") {
      searchText = target.value || "";
      const pos = target.selectionStart;
      deps.renderContent?.();
      const el = document.getElementById("ktFilterInput");
      if (el) {
        el.focus();
        if (typeof pos === "number") el.setSelectionRange(pos, pos);
      }
      return true;
    }
    return false;
  }

  window.ForgeKnowledgeTree = {
    renderKnowledgeTreeView,
    openChapter,
    closeBook,
    isBookOpen: () => Boolean(state.bookId),
    handleClick,
    handleInput,
  };
})();
