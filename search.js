(() => {
  // Bilingual BigData synonym expansion + unified tab filtering across KB, Projects, Primer & Scenarios
  const SYNONYM_GROUPS = [
    ["skew", "倾斜", "salting", "加盐", "热点"],
    ["backpressure", "反压", "背压", "阻塞"],
    ["watermark", "水位线", "水位", "迟到", "乱序", "lateness", "sideoutput"],
    ["checkpoint", "快照", "rocksdb", "ttl", "状态"],
    ["cdc", "changelog", "回撤", "upsert", "幂等", "idempotent", "debezium"],
    ["compaction", "小文件", "合并", "rewrite_data_files", "iceberg", "paimon"],
    ["mv", "物化视图", "materialized", "bitmap", "去重", "roaringbitmap"],
    ["olap", "starrocks", "doris", "分桶", "bucket", "前缀索引"],
  ];

  function tokenizeQuery(rawQuery) {
    return String(rawQuery || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
  }

  function getTokenVariants(token) {
    const t = String(token || "").toLowerCase();
    if (!t) return [];
    for (const grp of SYNONYM_GROUPS) {
      if (grp.some((w) => w === t || (t.length >= 2 && w.includes(t)))) {
        return Array.from(new Set([t, ...grp]));
      }
    }
    return [t];
  }

  function highlightText(text, rawQuery) {
    const { escapeHtml } = window.ForgeCore;
    const safe = escapeHtml(text);
    const tokens = tokenizeQuery(rawQuery).filter((t) => t.length >= 2);
    if (!tokens.length) return safe;
    const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(${escaped.join("|")})`, "gi");
    return safe.replace(re, '<mark class="search-hit">$1</mark>');
  }

  function filterAndRankByQuery(list, rawQuery) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return list;
    const tokens = tokenizeQuery(q);
    const scored = [];
    for (const item of list || []) {
      const hay = (item._searchText || `${item.title || ""} ${item.source_title || ""} ${item.topic || ""}`).toLowerCase();
      if (!tokens.every((t) => getTokenVariants(t).some((v) => hay.includes(v)))) continue;
      const titleL = String(item.title || item.source_title || "").toLowerCase();
      const tagsL = (item.sub_tags || []).join(" ").toLowerCase();
      let score = 10;
      for (const tok of tokens) {
        if (titleL.includes(tok)) score += 30;
        if (tagsL.includes(tok)) score += 18;
        if (String(item.topic || "").toLowerCase().includes(tok)) score += 12;
        if (String(item.vendor || "").toLowerCase().includes(tok)) score += 10;
      }
      scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((x) => x.item);
  }

  function filterListForTab(tabKey) {
    const { kb, state, getAllAssets, isLifecycleAllowed } = window.ForgeCore;
    const q = (state.query || "").trim();

    if (tabKey === "lab") {
      return [{ id: "spark" }, { id: "flink" }, { id: "lakehouse" }, { id: "matrix" }];
    }
    if (tabKey === "projects") {
      const ql = q.toLowerCase();
      return (kb.projects || []).filter((p) => {
        if (state.topic !== "all" && p.topic !== state.topic) return false;
        if (state.level !== "all" && p.level !== state.level) return false;
        return !ql || `${p.title} ${p.subtitle} ${p.domain_scene} ${p.topic} ${(p.stack_tags || []).join(" ")}`.toLowerCase().includes(ql);
      });
    }
    if (tabKey === "overview") {
      return filterAndRankByQuery(kb.digests || [], q);
    }
    if (tabKey === "primer") {
      const ql = q.toLowerCase();
      return (kb.lessons || []).filter((l) => !ql || `${l.title} ${l.subtitle} ${l.one_liner} ${l.topic}`.toLowerCase().includes(ql));
    }
    if (tabKey === "scenarios") {
      const tokens = tokenizeQuery(q);
      const nodeMap = new Map((kb.knowledge_nodes || []).map((n) => [n.id, n]));
      return (kb.scenario_paths || []).filter((p) => {
        if (state.topic !== "all" && p.topic !== state.topic) return false;
        if (!tokens.length) return true;
        const scText = (p.scenarios || [])
          .map((s) => {
            const stTxt = (s.flow_steps || [])
              .map((st, idx) => {
                const merged = window.ForgeScenariosLab?.getMergedEdgeCases?.(s, idx)?.merged || st.edge_cases || [];
                const ecTxt = merged.map((ec) => `${ec.tag} ${ec.question} ${ec.tldr} ${ec.patch || ""}`).join(" ");
                return `${st.label} ${st.detail || ""} ${st.how_to_steps || ""} ${st.code_or_config || ""} ${ecTxt}`;
              })
              .join(" ");
            const ndTxt = (s.knowledge_links || [])
              .map((lk) => {
                const n = nodeMap.get(lk.node_id);
                const kts = (n?.key_terms || []).map((t) => `${t.term} ${t.tech || ""} ${t.plain}`).join(" ");
                return `${lk.angle} ${lk.why_needed || ""} ${n?.title || ""} ${n?.summary || ""} ${kts}`;
              })
              .join(" ");
            return `${s.title} ${s.business_pain} ${s.solution_blueprint || ""} ${s.common_trap || ""} ${s.mini_lab?.title || ""} ${stTxt} ${ndTxt}`;
          })
          .join(" ");
        const hay = `${p.title} ${p.subtitle || ""} ${p.summary || ""} ${p.topic} ${scText}`.toLowerCase();
        return tokens.every((t) => getTokenVariants(t).some((v) => hay.includes(v)));
      });
    }
    if (tabKey === "articles") {
      const base = (kb.articles || []).filter((a) => {
        if (state.vendor !== "all" && a.vendor_id !== state.vendor) return false;
        if (state.topic !== "all" && !(a.topics || []).includes(state.topic)) return false;
        if (state.level !== "all" && a.level !== state.level) return false;
        if (state.subTag !== "all" && !(a.sub_tags || []).includes(state.subTag)) return false;
        if (state.week !== "all" && a.week_key !== state.week) return false;
        return true;
      });
      return filterAndRankByQuery(base, q);
    }

    const list = tabKey === "all" ? getAllAssets() : kb[tabKey] || [];
    const base = list.filter((item) => {
      if (!isLifecycleAllowed(item)) return false;
      if (tabKey === "all" && state.allKind !== "all" && item._kind !== state.allKind) return false;
      if (state.vendor !== "all" && item.vendor_id !== state.vendor) return false;
      if (state.article !== "all" && item.source_title !== state.article) return false;
      if (state.topic !== "all" && item.topic !== state.topic) return false;
      if (state.level !== "all" && item.level !== state.level) return false;
      if (state.subTag !== "all" && !(item.sub_tags || []).includes(state.subTag)) return false;
      if (state.week !== "all" && item.week_key && item.week_key !== state.week) return false;
      if (state.onlyBookmarked && !window.ForgePlatform?.isBookmarked?.(item.id)) return false;
      if (tabKey !== "prompts" && tabKey !== "diagrams" && tabKey !== "all" && state.track !== "all" && item.track !== state.track) return false;
      if (tabKey === "questions" && state.sub !== "all" && item.difficulty !== state.sub) return false;
      if (tabKey === "pitfalls" && state.sub !== "all" && item.severity !== state.sub) return false;
      if (tabKey === "questions" && state.onlyUnmastered && state.progress.questions[item.id] === "mastered") return false;
      return true;
    });
    return filterAndRankByQuery(base, q);
  }

  window.ForgeSearch = {
    tokenizeQuery,
    getTokenVariants,
    highlightText,
    filterAndRankByQuery,
    filterListForTab,
  };
})();
