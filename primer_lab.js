(() => {
  const STAGES = [
    {
      id: "S0",
      badge: "Stage 0 · 零基础通识",
      short: "S0 通识",
      title: "零基础大数据与数仓通识（0 门槛）",
      desc: "用国内电商真实场景吃透 OLTP vs OLAP、ODS/DWD/DWS/ADS 数仓分层、批计算/流计算与湖仓一体全景。",
      level: "L0",
    },
    {
      id: "S1",
      badge: "Stage 1 · 离线数仓与 Spark",
      short: "S1 离线数仓",
      title: "离线数仓建模与 Spark SQL 实战",
      desc: "吃透 Kimball 维度建模、拉链表、Spark 倾斜与小文件治理，跑通国内电商 v0.1 离线数仓链路。",
      level: "L1",
      capstoneId: "lesson-05-capstone-v01-dw",
      capstoneLabel: "v0.1 离线数仓",
    },
    {
      id: "S2",
      badge: "Stage 2 · Flink 实时计算",
      short: "S2 Flink 实时",
      title: "Flink 实时数仓、状态后端与反压调优",
      desc: "攻克 Checkpoint 与 RocksDB 调优、Watermark 乱序处理、维表/双流 Join 与反压排查，交付 v0.2 实时指标链路。",
      level: "L2",
      capstoneId: "lesson-08-capstone-v02-flink",
      capstoneLabel: "v0.2 实时链路",
    },
    {
      id: "S3",
      badge: "Stage 3 · 湖仓一体与 OLAP",
      short: "S3 湖仓与 OLAP",
      title: "Paimon/Iceberg 湖仓一体与 Doris/StarRocks 加速",
      desc: "打通 CDC 实时入湖、LSM Compaction 优化、Doris/StarRocks 分桶与物化视图改写，迭代至 v0.3 流批一体湖仓。",
      level: "L2",
      capstoneId: "lesson-10-capstone-v03-lakehouse",
      capstoneLabel: "v0.3 湖仓一体",
    },
    {
      id: "S4",
      badge: "Stage 4 · 平台架构与数据治理",
      short: "S4 平台与治理",
      title: "存算分离、FinOps 降本与企业级数据治理",
      desc: "落地存算分离与多活容灾、OneData 指标口径治理、全链路字段血缘与 DQC 稽核，打包 v1.0 大厂架构作品集。",
      level: "L3",
      capstoneId: "lesson-12-capstone-v10-governance",
      capstoneLabel: "v1.0 平台与治理",
    },
  ];

  const fi = (name, cls) => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");

  const TRACKS = [
    {
      id: "beginner",
      icon: "stage_S0",
      label: "我是纯小白（从 S0 起步）",
      hint: "推荐零基础/转行数据开发同学：先通关 S0 大数据与数仓通识，再按 S1→S4 递进落地 v1.0 湖仓与治理架构。",
      startStage: "S0",
      stages: ["S0", "S1", "S2", "S3", "S4"],
    },
    {
      id: "coder",
      icon: "code",
      label: "我会写 SQL/数仓（直达 S2 Flink 实时）",
      hint: "推荐有离线数仓或后端基础同学：直切 S2 Flink 实时计算、S3 湖仓与 OLAP、S4 平台降本与治理。",
      startStage: "S2",
      stages: ["S2", "S3", "S4"],
    },
    {
      id: "sprint",
      icon: "target",
      label: "冲刺大厂架构面试（直达 S4 平台与治理）",
      hint: "推荐已有数仓/实时经验同学：聚焦存算分离、FinOps 降本、数据治理与大厂架构师深挖模拟面试。",
      startStage: "S4",
      stages: ["S4"],
    },
  ];

  function joinLines(val) {
    if (Array.isArray(val)) return val.join("\n");
    return String(val || "");
  }

  function copyPlainText(text, showToast, okMsg) {
    const str = joinLines(text);
    if (!str) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(str)
        .then(() => showToast?.(okMsg || "已复制到剪贴板"))
        .catch(() => fallbackCopy(str, showToast, okMsg));
      return;
    }
    fallbackCopy(str, showToast, okMsg);
  }

  function fallbackCopy(text, showToast, okMsg) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showToast?.(okMsg || "已复制到剪贴板");
    } catch {
      showToast?.("复制失败，请手动选中复制");
    }
  }

  function renderLessonTypeTag(lesson, esc) {
    if (lesson.playbook) {
      return `<span class="academy-type-pill is-capstone">${fi("target")} 生产决策课</span>`;
    }
    if (lesson.lesson_type === "capstone") {
      return `<span class="academy-type-pill is-capstone">${fi("trophy")} ${esc(lesson.capstone_tag || "阶段里程碑")}</span>`;
    }
    if (lesson.lesson_type === "lab") {
      return `<span class="academy-type-pill is-lab">${fi("code")} 代码实验</span>`;
    }
    return `<span class="academy-type-pill is-concept">${fi("articles")} 通识科普</span>`;
  }

  function renderStageGroups(lessons, pState, curTrack, esc) {
    const visibleStages = STAGES.filter((s) => pState.stageFilter === "ALL" || s.id === pState.stageFilter);
    return visibleStages
      .map((stage) => {
        const list = lessons.filter((l) => (l.stage || "S0") === stage.id);
        if (!list.length) return "";
        const stDone = list.filter((l) => Boolean(pState.completed[l.id])).length;
        const inTrack = (curTrack.stages || []).includes(stage.id);
        const cardsHtml = list
          .map((lesson) => {
            const done = Boolean(pState.completed[lesson.id]);
            const isLocked = Boolean(lesson.locked);
            const lvl = lesson.level || "L0";
            return `
              <article class="primer-lesson-card ${done ? "is-done" : ""} ${isLocked ? "is-locked" : ""} ${lesson.lesson_type === "capstone" ? "is-capstone-card" : ""}" data-open-lesson="${esc(lesson.id)}" tabindex="0" role="button">
                <div class="primer-card-top">
                  <span class="primer-order-pill">第 ${lesson.order} 课 · ${lesson.reading_minutes || 5} 分钟</span>
                  <span class="primer-status-pill ${isLocked ? "is-locked" : done ? "done" : ""}">${isLocked ? `${fi("lock")} 密钥解锁` : done ? `${fi("check", "fi-ok")} 已学完` : `${fi("play")} 开始学`}</span>
                </div>
                <div class="academy-card-tags">
                  ${renderLessonTypeTag(lesson, esc)}
                  <span class="badge badge-${esc(lvl)}">${esc(lvl)}</span>
                  ${isLocked ? `<span class="badge badge-locked">${fi("lock")} 加密</span>` : ""}
                </div>
                <h3 class="primer-card-title"><span class="primer-emoji">${fi(lesson.emoji || "academy")}</span><span>${esc(lesson.title)}</span></h3>
                <p class="primer-card-sub">${esc(lesson.subtitle || "")}</p>
                <div class="primer-card-oneliner">${isLocked ? `${fi("lock")} 高阶实战课件已加密 · 点击输入密钥本地解码` : `${fi("bulb")} ${esc(lesson.one_liner)}`}</div>
                <div class="primer-card-foot">
                  <span class="badge">${esc(lesson.topic)}</span>
                  <span class="primer-linked-counts">${isLocked ? `${fi("key")} 解锁含代码实验 + AI 导师` : lesson.code_lab ? `${fi("terminal")} 含可运行代码 + AI 导师` : `${fi("flask")} 含 10 秒测验 + 配套题`}</span>
                </div>
              </article>`;
          })
          .join("");

        return `
          <section class="academy-stage-group ${inTrack ? "" : "is-optional-stage"}">
            <div class="academy-stage-head">
              <div>
                <div class="academy-stage-meta-row">
                  <span class="academy-stage-badge">${window.ForgeIcons ? window.ForgeIcons.stage(stage.id) : ""} ${esc(stage.badge)}</span>
                  <span class="badge badge-${esc(stage.level)}">${esc(stage.level)}</span>
                  ${!inTrack ? `<span class="academy-skip-note">当前起点可选跳过</span>` : ""}
                </div>
                <h3 class="academy-stage-title">${esc(stage.title)}</h3>
                <p class="academy-stage-desc">${esc(stage.desc)}</p>
              </div>
              <div class="academy-stage-prog"><strong>${stDone}/${list.length}</strong><span>已完成</span></div>
            </div>
            <div class="primer-grid">${cardsHtml}</div>
          </section>`;
      })
      .join("");
  }

  function renderCodeLab(lesson, checkedMap, esc, md) {
    const lab = lesson.code_lab;
    const codeText = joinLines(lab?.code);
    if (!lab || !codeText) return "";
    const outText = joinLines(lab.expected_output);
    const tasks = Array.isArray(lab.lab_tasks) ? lab.lab_tasks : [];
    const doneTasks = tasks.filter((_, i) => Boolean(checkedMap[`${lesson.id}:${i}`])).length;

    const tasksHtml = tasks
      .map((t, i) => {
        const checked = Boolean(checkedMap[`${lesson.id}:${i}`]);
        return `
          <button type="button" class="academy-task-item ${checked ? "is-checked" : ""}" data-check-lesson="${esc(lesson.id)}" data-check-idx="${i}" aria-pressed="${checked ? "true" : "false"}">
            <span class="academy-task-box" aria-hidden="true">${checked ? fi("checkCircle", "fi-ok") : "○"}</span>
            <span class="academy-task-text">${md(t)}</span>
          </button>`;
      })
      .join("");

    const troubleList = Array.isArray(lab.troubleshoot) ? lab.troubleshoot : [];
    const troubleHtml = troubleList.length
      ? `
        <div class="academy-trouble-box">
          <div class="academy-sub-head">${fi("wrench")} 新手常见翻车排错卡</div>
          <div class="academy-trouble-list">
            ${troubleList
              .map(
                (tr) => `
                <div class="academy-trouble-item">
                  <div class="academy-trouble-q">${fi("alert", "fi-err")} ${md(tr.issue || "")}</div>
                  <div class="academy-trouble-a">${fi("check", "fi-ok")} ${md(tr.fix || "")}</div>
                </div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

    const outHtml = outText
      ? `
        <div class="academy-output-wrap">
          <div class="academy-sub-head">${fi("terminal")} 预期终端运行输出（跑出类似结果即成功）</div>
          <pre class="academy-output-pre"><code>${esc(outText)}</code></pre>
        </div>`
      : "";

    return `
      <section class="primer-section academy-lab-box">
        <div class="academy-lab-head">
          <div>
            <div class="primer-box-label">${fi("code")} 动手 SQL / 配置实战实验（复制即用）</div>
            <h3 class="primer-sec-title" style="margin:4px 0 0;">${esc(lab.title)}</h3>
          </div>
          <div class="academy-lab-actions">
            ${lab.filename ? `<span class="academy-file-pill">${fi("note")} ${esc(lab.filename)}</span>` : ""}
            <button type="button" class="btn btn-primary btn-xs academy-copy-code-btn" data-lesson-id="${esc(lesson.id)}">${fi("copy")} 一键复制代码</button>
          </div>
        </div>
        <pre class="academy-code-pre"><code class="lang-${esc(lab.language || "python")}">${esc(codeText)}</code></pre>
        ${outHtml}
        ${
          tasks.length
            ? `
          <div class="academy-tasks-wrap">
            <div class="academy-tasks-head">
              <span class="academy-sub-head" style="margin:0;">${fi("checkCircle", "fi-ok")} 本课动手微任务 & 验收清单</span>
              <span class="count-pill">${doneTasks}/${tasks.length} 已完成</span>
            </div>
            <div class="academy-task-list">${tasksHtml}</div>
          </div>`
            : ""
        }
        ${troubleHtml}
      </section>`;
  }

  function renderTutorCard(lesson, esc) {
    const promptText = String(lesson.ai_tutor_prompt || "").trim();
    if (!promptText) return "";
    return `
      <section class="primer-section academy-tutor-box">
        <div class="academy-tutor-head">
          <div>
            <div class="primer-box-label">${fi("ai")} AI 结对导师实战卡（零后端一对一带练）</div>
            <p class="stat-sub" style="margin:4px 0 0;">一键复制后直接粘贴到 Cursor / DeepSeek / Claude / ChatGPT，立刻获得苏格拉底式排错与大厂 Code Review。</p>
          </div>
          <button type="button" class="btn btn-primary btn-xs academy-copy-tutor-btn" data-lesson-id="${esc(lesson.id)}">${fi("copy")} 复制 AI 导师 Prompt</button>
        </div>
        <blockquote class="academy-tutor-quote">${esc(promptText)}</blockquote>
      </section>`;
  }

  function matchRelatedAssets(lesson, kb) {
    const src = String(lesson.source_url || "").trim();
    if (src) {
      const directQ = (kb.questions || []).filter((x) => x.source_url === src);
      const directP = (kb.prompts || []).filter((x) => x.source_url === src);
      const directK = (kb.pitfalls || []).filter((x) => x.source_url === src);
      if (directQ.length || directP.length || directK.length) {
        return { questions: directQ, prompts: directP, pitfalls: directK, mode: "direct" };
      }
    }
    const levels = new Set(lesson.practice_levels || [lesson.level || "L1"]);
    const kws = (lesson.practice_keywords || []).map((k) => String(k).toLowerCase()).filter(Boolean);
    const topic = lesson.topic || "";
    const scoreItem = (item) => {
      let s = item.topic === topic ? 5 : 0;
      if (levels.has(item.level || item.difficulty || "")) s += 3;
      const hay = `${item.title || ""} ${(item.sub_tags || []).join(" ")} ${item.scenario || item.use_case || item.symptom || ""}`.toLowerCase();
      kws.forEach((kw) => {
        if (hay.includes(kw)) s += 2;
      });
      return s;
    };
    const pickTop = (arr, limit) =>
      (arr || [])
        .map((it) => ({ it, s: scoreItem(it) }))
        .filter((x) => x.s >= 4)
        .sort((a, b) => b.s - a.s)
        .slice(0, limit)
        .map((x) => x.it);

    return {
      questions: pickTop(kb.questions, 5),
      prompts: pickTop(kb.prompts, 4),
      pitfalls: pickTop(kb.pitfalls, 4),
      mode: "smart",
    };
  }

  function renderLinkedAssetCards(linked, activeAssetKind, esc) {
    const list = linked[activeAssetKind] || [];
    if (!list.length) return `<div class="empty-state" style="padding:20px;">本课该分类暂无匹配条目</div>`;
    return list
      .map((item) => {
        const isLocked = Boolean(item.locked);
        const preview = isLocked
          ? "高阶实战内容已加密 · 点击输入密钥解码查看详情"
          : activeAssetKind === "questions"
            ? item.scenario
            : activeAssetKind === "prompts"
              ? item.use_case
              : item.symptom;
        const lvl = item.level || item.difficulty || "";
        const mockBtn =
          activeAssetKind === "questions" && !isLocked
            ? `<button type="button" class="btn btn-ghost btn-xs primer-mock-q-btn" data-qid="${esc(item.id)}">${fi("interview")} 模拟练这题</button>`
            : "";
        return `
          <div class="primer-asset-row ${isLocked ? "is-locked" : ""}" data-open-drawer-tab="${esc(activeAssetKind)}" data-open-drawer-id="${esc(item.id)}">
            <div class="primer-asset-main">
              <div class="primer-asset-title">${lvl ? `<span class="badge badge-${esc(lvl)}" style="margin-right:6px;">${esc(lvl)}</span>` : ""}${isLocked ? `<span class="badge badge-locked" style="margin-right:6px;">${fi("lock")} 加密</span>` : ""}${esc(item.title)}</div>
              <div class="primer-asset-preview">${esc((preview || "").slice(0, 95))}${(preview || "").length > 95 ? "..." : ""}</div>
            </div>
            <div class="primer-asset-actions">${mockBtn}<button type="button" class="btn btn-primary btn-xs">${isLocked ? `${fi("key")} 解锁 →` : "查看详解 →"}</button></div>
          </div>`;
      })
      .join("");
  }

  window.ForgeAcademyLab = {
    STAGES,
    TRACKS,
    joinLines,
    copyPlainText,
    renderLessonTypeTag,
    renderStageGroups,
    renderCodeLab,
    renderTutorCard,
    matchRelatedAssets,
    renderLinkedAssetCards,
  };
})();
