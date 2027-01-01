(() => {
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUrl(rawUrl) {
    const u = String(rawUrl || "").trim();
    if (!u) return "";
    if (/^(?:https?:\/\/|\/|\.\/|\.\.\/|#)/i.test(u)) return u;
    return "";
  }

  function formatInlineEmphasis(escapedStr) {
    return escapedStr
      .replace(/\*\*\*(?!\s)([^\n*]+?)(?<!\s)\*\*\*/g, "<strong><em>$1</em></strong>")
      .replace(/\*\*(?!\s)([^\n*]+?(?:\*(?!\*)[^\n*]*?)*)(?<!\s)\*\*/g, "<strong>$1</strong>")
      .replace(/~~(?!\s)([^\n~]+?)(?<!\s)~~/g, "<del>$1</del>")
      .replace(/(?<!\*)\*(?!\s)([^\n*]+?)(?<!\s)\*(?!\*)/g, "<em>$1</em>")
      .replace(/(^|[\s（(「【])_(?!\s)([^\n_]+?)(?<!\s)_(?=[\s，。；：、）)」】!?,.]|$)/g, "$1<em>$2</em>");
  }

  function renderInlineMarkdown(str, opts = {}) {
    const raw = String(str ?? "");
    if (!raw) return "";
    const tokens = [];
    const stash = (html) => {
      const idx = tokens.length;
      tokens.push(html);
      return `\uE000MDTOK${idx}\uE001`;
    };

    // 1. Protect inline code spans first so *, _, ~, $, [], () inside code are never corrupted
    let s = raw.replace(/``([^`\n]+(?:`[^`\n]+)*)``|`([^`\n]+)`/g, (_, dbl, sgl) => {
      const code = dbl !== undefined ? dbl : sgl;
      return stash(`<code class="inline-code">${escapeHtml(code)}</code>`);
    });

    // 2. Protect markdown links [label](url) with strict URL sanitization
    if (!opts.noLinks) {
      s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (full, label, url, title) => {
        const safe = sanitizeUrl(url);
        if (!safe) return full;
        const isExt = /^https?:\/\//i.test(safe);
        const labelHtml = formatInlineEmphasis(escapeHtml(label));
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        const extAttrs = isExt ? ' target="_blank" rel="noopener noreferrer"' : "";
        return stash(`<a class="md-link" href="${escapeHtml(safe)}"${titleAttr}${extAttrs}>${labelHtml}</a>`);
      });
    }

    // 3. Protect lightweight inline math variables like $N$, $O(n \log n)$ without breaking currency ($100)
    s = s.replace(/(?<![\\$\d])\$(?!\s)([A-Za-z][A-Za-z0-9_^{}()+\-*/.,\s]{0,28})(?<!\s)\$(?!\d)/g, (_, expr) => {
      return stash(`<var class="md-math">${escapeHtml(expr)}</var>`);
    });

    // 4. Escape remaining HTML and apply inline formatting
    s = formatInlineEmphasis(escapeHtml(s));

    // 5. Restore protected tokens (2 passes in case a link label contained an inline code token)
    for (let pass = 0; pass < 2; pass++) {
      if (!s.includes("\uE000MDTOK")) break;
      s = s.replace(/\uE000MDTOK(\d+)\uE001/g, (_, idx) => tokens[Number(idx)] ?? "");
    }
    return s;
  }

  function renderInlinePreview(str) {
    const raw = String(str ?? "").replace(/\r\n?/g, "\n");
    if (!raw.trim()) return "";
    const cleaned = raw
      .replace(/```[a-zA-Z0-9_+-]*\n?([\s\S]*?)```/g, " $1 ")
      .split("\n")
      .map((ln) => ln.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.）)]\s*)/, "").trim())
      .filter(Boolean)
      .join(" ");
    return renderInlineMarkdown(cleaned, { noLinks: true });
  }

  const SQL_KW = new Set([
    "SELECT", "FROM", "WHERE", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "FULL", "ON", "AS",
    "INSERT", "OVERWRITE", "INTO", "TABLE", "CREATE", "ALTER", "DROP", "PARTITIONED", "BY", "DISTRIBUTED",
    "HASH", "BUCKETS", "PROPERTIES", "WITH", "UNION", "ALL", "GROUP", "ORDER", "HAVING", "OVER",
    "CASE", "WHEN", "THEN", "ELSE", "END", "AND", "OR", "NOT", "IN", "IS", "NULL", "BETWEEN",
    "SET", "PRIMARY", "KEY", "ENFORCED", "AGGREGATE", "UNIQUE", "DUPLICATE", "RANGE", "VALUES",
    "COMMENT", "DEFAULT", "FOR", "SYSTEM_TIME", "OF", "BIGINT", "INT", "STRING", "VARCHAR",
    "DATE", "TIMESTAMP", "DECIMAL", "BITMAP", "BITMAP_UNION", "SUM", "COUNT", "DISTINCT", "LIMIT",
    "MATERIALIZED", "VIEW", "REFRESH", "ASYNC", "CATALOG", "DATABASE", "USE", "EXPLAIN", "WATERMARK",
  ]);

  const CODE_KW = new Set([
    "def", "class", "return", "import", "from", "as", "if", "elif", "else", "for", "while", "try",
    "except", "finally", "with", "lambda", "yield", "async", "await", "True", "False", "None",
    "public", "private", "protected", "static", "final", "void", "new", "extends", "implements",
    "const", "let", "var", "function", "true", "false", "null", "export", "default", "case", "switch",
    "break", "continue", "throw", "catch", "package", "val", "object", "trait", "match",
  ]);

  function highlightCode(rawText, langHint = "") {
    const text = String(rawText || "");
    const lines = text.split("\n");
    const lang = String(langHint || "").toLowerCase();
    const isCodeLang = ["py", "python", "java", "scala", "js", "javascript", "ts", "typescript", "go", "rust"].includes(lang);
    const isJsonLang = lang === "json" || lang === "jsonc";
    const tokenRe = /(\{\{[^}]+\}\}|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g;

    return lines
      .map((line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("--") || trimmed.startsWith("#") || trimmed.startsWith("//")) {
          return `<span class="tok-cmt">${escapeHtml(line)}</span>`;
        }
        let prefixHtml = "";
        let rest = line;
        if (lang === "yaml" || lang === "yml" || lang === "conf" || lang === "properties" || lang === "ini" || (!lang && /^[a-zA-Z0-9_.-]+\s*[:=]/.test(trimmed))) {
          const m = line.match(/^(\s*[a-zA-Z0-9_.-]+)(\s*[:=])([\s\S]*)$/);
          if (m) {
            prefixHtml = `<span class="tok-key">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}`;
            rest = m[3];
          }
        } else if (isJsonLang) {
          const m = line.match(/^(\s*"(?:\\.|[^"\\])*")(\s*:)([\s\S]*)$/);
          if (m) {
            prefixHtml = `<span class="tok-key">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}`;
            rest = m[3];
          }
        }
        let out = "";
        let last = 0;
        let match;
        tokenRe.lastIndex = 0;
        while ((match = tokenRe.exec(rest)) !== null) {
          if (match.index > last) out += escapeHtml(rest.slice(last, match.index));
          const tok = match[0];
          if (tok.startsWith("{{") && tok.endsWith("}}")) {
            out += `<span class="tok-var">${escapeHtml(tok)}</span>`;
          } else if (tok.startsWith("'") || tok.startsWith('"')) {
            const inner = escapeHtml(tok).replace(/\{\{([^}]+)\}\}/g, '<span class="tok-var">{{$1}}</span>');
            out += `<span class="tok-str">${inner}</span>`;
          } else if (/^\d/.test(tok)) {
            out += `<span class="tok-num">${escapeHtml(tok)}</span>`;
          } else if (isCodeLang ? CODE_KW.has(tok) : SQL_KW.has(tok.toUpperCase())) {
            out += `<span class="tok-kw">${escapeHtml(tok)}</span>`;
          } else {
            out += escapeHtml(tok);
          }
          last = tokenRe.lastIndex;
        }
        if (last < rest.length) out += escapeHtml(rest.slice(last));
        return prefixHtml + out;
      })
      .join("\n");
  }

  function renderCodeBlock(codeText, langHint = "") {
    const lang = String(langHint || "").trim();
    const label = (lang || "code").toUpperCase();
    return `<div class="rich-code-wrap"><div class="rich-code-head"><span class="rich-code-lang">${escapeHtml(label)}</span><button type="button" class="md-code-copy-btn" data-md-copy="1" aria-label="复制代码块">复制</button></div><pre class="rich-code-pre"><code>${highlightCode(codeText, lang)}</code></pre></div>`;
  }

  function isFenceStart(line) {
    const m = line.match(/^\s*(`{3,}|~{3,})\s*([a-zA-Z0-9_.+-]*)\s*$/);
    return m ? { char: m[1][0], len: m[1].length, lang: m[2] || "" } : null;
  }

  function isTableSep(line) {
    if (!line || !line.includes("-")) return false;
    return /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line) ||
      /^\s*\|\s*:?-{3,}:?\s*\|\s*$/.test(line);
  }

  function splitTableRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) trimmed = trimmed.slice(0, -1);
    const cells = [];
    let cur = "";
    let inCode = false;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === "\\" && trimmed[i + 1] === "|") {
        cur += "|";
        i++;
        continue;
      }
      if (ch === "`") {
        inCode = !inCode;
        cur += ch;
        continue;
      }
      if (ch === "|" && !inCode) {
        cells.push(cur.trim());
        cur = "";
        continue;
      }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  }

  function matchListItem(line) {
    const rawLead = (line.match(/^(\s*)/) || ["", ""])[1];
    const indent = rawLead.replace(/\t/g, "  ").length;
    const rest = line.slice(rawLead.length);
    const taskM = rest.match(/^[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (taskM) {
      return { indent, type: "ul", start: 1, task: taskM[1].toLowerCase() === "x" ? "done" : "todo", content: taskM[2] };
    }
    const ulM = rest.match(/^[-*+]\s+(.+)$/);
    if (ulM) return { indent, type: "ul", start: 1, task: null, content: ulM[1] };
    const olM = rest.match(/^(\d+)(?:\.\s+|\)\s+|）\s*)(.+)$/);
    if (olM) return { indent, type: "ol", start: Number(olM[1]) || 1, task: null, content: olM[2] };
    return null;
  }

  function isBlockStarter(lines, idx) {
    const line = lines[idx];
    if (line === undefined) return true;
    const trimmed = line.trim();
    if (!trimmed) return true;
    if (isFenceStart(line) || /^\s*#{1,6}\s+/.test(line)) return true;
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line) || /^\s*>\s?/.test(line)) return true;
    if (matchListItem(line)) return true;
    if (trimmed.includes("|") && idx + 1 < lines.length && isTableSep(lines[idx + 1])) return true;
    return false;
  }

  function renderMarkdown(str, opts = {}) {
    const raw = String(str ?? "").replace(/\r\n?/g, "\n");
    if (!raw.trim()) return "";
    const lines = raw.split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) { i++; continue; }

      const fence = isFenceStart(line);
      if (fence) {
        i++;
        const codeLines = [];
        const closeRe = new RegExp(`^\\s*${fence.char}{${fence.len},}\\s*$`);
        while (i < lines.length && !closeRe.test(lines[i])) { codeLines.push(lines[i]); i++; }
        if (i < lines.length) i++;
        out.push(renderCodeBlock(codeLines.join("\n"), fence.lang));
        continue;
      }

      const hMatch = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*$/);
      if (hMatch) {
        const lvl = hMatch[1].length;
        const tag = lvl <= 2 ? "h3" : lvl === 3 ? "h4" : "h5";
        const cls = lvl === 1 ? "md-h md-h1" : lvl === 2 ? "md-h md-h2" : lvl === 3 ? "md-h md-h3" : "md-h md-h4";
        out.push(`<${tag} class="${cls}">${renderInlineMarkdown(hMatch[2])}</${tag}>`);
        i++;
        continue;
      }

      if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
        out.push('<hr class="md-hr" />');
        i++;
        continue;
      }

      if (/^\s*>\s?/.test(line)) {
        const qLines = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qLines.push(lines[i].replace(/^\s*>\s?/, ""));
          i++;
        }
        out.push(`<blockquote class="md-quote">${renderMarkdown(qLines.join("\n"), { nested: true })}</blockquote>`);
        continue;
      }

      if (trimmed.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const headers = splitTableRow(line);
        const aligns = splitTableRow(lines[i + 1]).map((c) => {
          const t = c.trim();
          if (t.startsWith(":") && t.endsWith(":")) return "center";
          if (t.endsWith(":")) return "right";
          return "left";
        });
        i += 2;
        const rows = [];
        while (i < lines.length) {
          const rowLine = lines[i];
          if (!rowLine.trim() || !rowLine.includes("|") || isFenceStart(rowLine) || /^\s*#{1,6}\s+/.test(rowLine)) break;
          rows.push(splitTableRow(rowLine));
          i++;
        }
        const thHtml = headers.map((h, idx) => `<th style="text-align:${aligns[idx] || "left"}">${renderInlineMarkdown(h)}</th>`).join("");
        const tbHtml = rows
          .map((r) => `<tr>${headers.map((_, idx) => `<td style="text-align:${aligns[idx] || "left"}">${renderInlineMarkdown(r[idx] ?? "")}</td>`).join("")}</tr>`)
          .join("");
        out.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${thHtml}</tr></thead><tbody>${tbHtml}</tbody></table></div>`);
        continue;
      }

      if (matchListItem(line)) {
        const stack = [];
        const listBuf = [];
        const closeFrame = () => {
          const top = stack.pop();
          if (!top) return;
          if (top.liOpen) listBuf.push("</li>");
          listBuf.push(`</${top.type}>`);
        };
        const openFrame = (item) => {
          const startAttr = item.type === "ol" && item.start > 1 ? ` start="${item.start}"` : "";
          const cls = item.type === "ol" ? "md-list md-ol" : "md-list md-ul";
          listBuf.push(`<${item.type} class="${cls}"${startAttr}>`);
          stack.push({ type: item.type, indent: item.indent, liOpen: false });
        };

        while (i < lines.length) {
          const cur = lines[i];
          if (!cur.trim()) {
            let j = i + 1;
            while (j < lines.length && !lines[j].trim()) j++;
            if (j < lines.length && (matchListItem(lines[j]) || /^\s{2,}/.test(lines[j]))) { i++; continue; }
            break;
          }
          const item = matchListItem(cur);
          if (item) {
            if (!stack.length) {
              openFrame(item);
            } else {
              let top = stack[stack.length - 1];
              if (item.indent > top.indent) {
                openFrame(item);
              } else {
                while (stack.length > 1 && item.indent < stack[stack.length - 1].indent) closeFrame();
                top = stack[stack.length - 1];
                if (item.type !== top.type) {
                  closeFrame();
                  openFrame(item);
                } else if (top.liOpen) {
                  listBuf.push("</li>");
                  top.liOpen = false;
                }
              }
            }
            const curTop = stack[stack.length - 1];
            const liCls = item.task ? ` class="md-task-item is-${item.task}"` : "";
            const box = item.task ? `<span class="md-task-box" aria-hidden="true">${item.task === "done" ? "x" : ""}</span>` : "";
            listBuf.push(`<li${liCls}>${box}${renderInlineMarkdown(item.content)}`);
            curTop.liOpen = true;
            i++;
            continue;
          }
          const innerFence = isFenceStart(cur);
          if (innerFence && stack.length && /^\s{2,}/.test(cur)) {
            const leadLen = (cur.match(/^(\s*)/) || ["", ""])[1].length;
            i++;
            const codeLines = [];
            const closeRe = new RegExp(`^\\s*${innerFence.char}{${innerFence.len},}\\s*$`);
            while (i < lines.length && !closeRe.test(lines[i])) {
              codeLines.push(lines[i].slice(0, leadLen).trim() === "" ? lines[i].slice(leadLen) : lines[i]);
              i++;
            }
            if (i < lines.length) i++;
            listBuf.push(renderCodeBlock(codeLines.join("\n"), innerFence.lang));
            continue;
          }
          if (stack.length && /^\s{2,}/.test(cur) && !isBlockStarter(lines, i)) {
            listBuf.push(`<br />${renderInlineMarkdown(cur.trim())}`);
            i++;
            continue;
          }
          break;
        }
        while (stack.length) closeFrame();
        out.push(listBuf.join(""));
        continue;
      }

      const paraLines = [];
      while (i < lines.length) {
        if (paraLines.length > 0 && isBlockStarter(lines, i)) break;
        paraLines.push(renderInlineMarkdown(lines[i].trim()));
        i++;
      }
      if (paraLines.length) out.push(`<p class="md-p">${paraLines.join("<br />")}</p>`);
    }

    const html = out.join("");
    return opts.nested ? html : `<div class="md-prose">${html}</div>`;
  }

  if (typeof document !== "undefined" && !window.__forgeMdCopyBound) {
    window.__forgeMdCopyBound = true;
    document.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest ? e.target.closest("[data-md-copy]") : null;
      if (!btn) return;
      const wrap = btn.closest(".rich-code-wrap");
      const codeEl = wrap ? wrap.querySelector("pre code") : null;
      if (!codeEl) return;
      e.stopPropagation();
      const text = codeEl.textContent || "";
      if (window.ForgeCore?.copyTextToClipboard) {
        window.ForgeCore.copyTextToClipboard(text, "已复制代码块");
      } else if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      const orig = btn.textContent;
      btn.textContent = "已复制";
      btn.classList.add("is-copied");
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => {
        btn.textContent = orig || "复制";
        btn.classList.remove("is-copied");
      }, 1500);
    });
  }

  window.ForgeMarkdown = {
    escapeHtml,
    renderInlineMarkdown,
    renderInlinePreview,
    renderMarkdown,
    renderRichMarkdown: renderMarkdown,
    renderCodeBlock,
    highlightCode,
    highlightVars: (templateText) => highlightCode(templateText, ""),
  };
})();
