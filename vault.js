(() => {
  // Zero-dependency client-side vault decryption (PBKDF2-SHA256 + AES-256-CTR + HMAC-SHA256)
  // Unlocks encrypted L2/L3 details locally in browser Web Crypto API without any backend.

  const STORAGE_KEY = "bdf_vault_passphrase_v1";
  const SLOT_DOMAIN = new TextEncoder().encode("BDF-SLOT-V1|");
  const VAULT_DOMAIN = new TextEncoder().encode("BDF-VAULT-V1|");

  let deps = {};
  let vaultEnvelope = null;
  let unlocked = false;
  let modalMounted = false;
  let modalOpen = false;
  let pendingAction = null;
  let currentContext = null;

  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const fi = (name, cls = "") => (window.ForgeIcons ? window.ForgeIcons.svg(name, cls) : "");

  function b64ToBytes(b64) {
    const bin = atob(String(b64 || ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  function concatBytes(...chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  async function deriveKekPair(passphrase, saltBytes, iterations) {
    const subtle = window.crypto?.subtle;
    if (!subtle) {
      throw new Error("SECURE_CONTEXT_REQUIRED");
    }
    const baseKey = await subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveBits"]);
    const bits = await subtle.deriveBits(
      { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
      baseKey,
      512
    );
    const bytes = new Uint8Array(bits);
    return { encKey: bytes.slice(0, 32), macKey: bytes.slice(32, 64) };
  }

  async function verifyHmac(macKeyBytes, dataBytes, expectedTagBytes) {
    const subtle = window.crypto.subtle;
    const key = await subtle.importKey("raw", macKeyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    return subtle.verify("HMAC", key, expectedTagBytes, dataBytes);
  }

  async function aesCtrDecrypt(encKeyBytes, ivBytes, cipherBytes) {
    const subtle = window.crypto.subtle;
    const key = await subtle.importKey("raw", encKeyBytes, { name: "AES-CTR" }, false, ["decrypt"]);
    const buf = await subtle.decrypt({ name: "AES-CTR", counter: ivBytes, length: 64 }, key, cipherBytes);
    return new Uint8Array(buf);
  }

  async function decryptEnvelope(env, rawPassphrase) {
    const passphrase = String(rawPassphrase || "").trim();
    if (!passphrase) throw new Error("EMPTY_KEY");
    const slots = Array.isArray(env?.slots) ? env.slots : [];
    if (!slots.length) throw new Error("NO_SLOTS");

    const iterations = Number(env.iter) || 120000;
    let dekBundle = null;

    for (const slot of slots) {
      const salt = b64ToBytes(slot.salt);
      const slotIv = b64ToBytes(slot.iv);
      const wrapped = b64ToBytes(slot.wrapped);
      const expectedMac = b64ToBytes(slot.mac);
      const { encKey, macKey } = await deriveKekPair(passphrase, salt, iterations);
      const authData = concatBytes(SLOT_DOMAIN, salt, slotIv, wrapped);
      const ok = await verifyHmac(macKey, authData, expectedMac);
      if (ok) {
        dekBundle = await aesCtrDecrypt(encKey, slotIv, wrapped);
        break;
      }
    }

    if (!dekBundle || dekBundle.length !== 64) {
      throw new Error("INVALID_KEY");
    }

    const dekEnc = dekBundle.slice(0, 32);
    const dekMac = dekBundle.slice(32, 64);
    const vaultIv = b64ToBytes(env.iv);
    const ct = b64ToBytes(env.ct);
    const expectedVaultMac = b64ToBytes(env.mac);
    const vaultAuthData = concatBytes(VAULT_DOMAIN, vaultIv, ct);
    const payloadOk = await verifyHmac(dekMac, vaultAuthData, expectedVaultMac);
    if (!payloadOk) {
      throw new Error("INTEGRITY_FAILED");
    }

    const plainBytes = await aesCtrDecrypt(dekEnc, vaultIv, ct);
    return JSON.parse(new TextDecoder("utf-8").decode(plainBytes));
  }

  function applyDecryptedToKb(payload) {
    const kb = deps.getKb?.();
    if (!kb || !payload || typeof payload !== "object") return;

    for (const kind of ["questions", "prompts", "pitfalls", "diagrams", "lessons", "projects"]) {
      const map = payload[kind];
      const list = kb[kind];
      if (!map || !Array.isArray(list)) continue;
      for (const item of list) {
        const secret = map[item.id];
        if (secret && typeof secret === "object") {
          Object.assign(item, secret);
          delete item.locked;
        }
      }
    }

    const digestQs = payload.digest_questions;
    if (digestQs && Array.isArray(kb.digests)) {
      for (const d of kb.digests) {
        if (!Array.isArray(d.must_practice_questions)) continue;
        for (const q of d.must_practice_questions) {
          const restored = digestQs[q.id];
          if (restored && typeof restored === "object") {
            Object.assign(q, restored);
          }
        }
      }
    }
  }

  function hasLockedContent() {
    if (!vaultEnvelope || unlocked) return false;
    const kb = deps.getKb?.();
    if (!kb) return false;
    return ["questions", "prompts", "pitfalls", "diagrams", "lessons", "projects"].some(
      (k) => Array.isArray(kb[k]) && kb[k].some((x) => Boolean(x?.locked))
    );
  }

  function isLocked(item) {
    if (!item || unlocked) return false;
    return Boolean(item.locked);
  }

  function isLevelLocked(levelId) {
    if (!vaultEnvelope || unlocked) return false;
    return Array.isArray(vaultEnvelope.locked_levels) && vaultEnvelope.locked_levels.includes(levelId);
  }

  function updateDockButton() {
    const btn = document.getElementById("vaultStatusBtn");
    if (!btn) return;
    if (!vaultEnvelope) {
      btn.classList.add("hidden");
      return;
    }
    btn.classList.remove("hidden");
    if (unlocked) {
      btn.classList.add("is-unlocked");
      btn.innerHTML = `${fi("unlock")}<span>L2/L3 已解锁（管理）</span>`;
      btn.title = "当前浏览器已解锁全部工程进阶与架构深水内容，点击可重新锁定";
    } else {
      btn.classList.remove("is-unlocked");
      btn.innerHTML = `${fi("lock")}<span>密钥解锁 L2/L3</span>`;
      btn.title = "输入密钥解码访问工程进阶 L2 与架构深水 L3 全部内容";
    }
  }

  function formatVaultSummary() {
    const c = vaultEnvelope?.counts || {};
    const parts = [];
    if (c.questions) parts.push(`${c.questions} 道真题`);
    if (c.prompts) parts.push(`${c.prompts} 套调优模板`);
    if (c.pitfalls) parts.push(`${c.pitfalls} 条避坑`);
    if (c.lessons) parts.push(`${c.lessons} 节进阶课`);
    if (c.projects) parts.push(`${c.projects} 个实战项目`);
    if (c.diagrams) parts.push(`${c.diagrams} 张交互图解`);
    return parts.join(" · ") || "L2 工程进阶 & L3 架构深水全部详情";
  }

  function renderLockedDiagramCard(d) {
    return `
      <article id="card-${esc(d.id)}" class="card diagram-card diagram-card-locked" data-diagram-id="${esc(d.id)}">
        <div class="card-header">
          <div>
            <h2 class="card-title">${esc(d.title)}</h2>
            <div class="badges">
              <span class="badge badge-vendor-${esc(d.vendor_id || "community")}">${esc(d.vendor)}</span>
              <span class="badge badge-level-${esc(d.level || "L3")}">${esc(d.level || "L3")}</span>
              <span class="badge">${esc(d.topic)}</span>
              <span class="badge badge-locked">${fi("lock")} 加密图解</span>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm vault-unlock-trigger" data-vault-title="${esc(d.title)}" data-vault-level="${esc(d.level || "L3")}">${fi("key")} 输入密钥解锁</button>
        </div>
        <p class="stat-mini-desc">${esc(d.subtitle || "")}</p>
        <div class="diagram-lock-stage">
          <div class="diagram-lock-icon">${fi("lock")}</div>
          <div class="diagram-lock-title">架构深水交互图解已加密保护</div>
          <p class="diagram-lock-desc">本图解包含完整节点架构拓扑、分步动效与生产排障要点。L0/L1 入门内容保持公开，L2/L3 高阶内容输入解锁密钥后即可本地秒级解码。</p>
          <button type="button" class="btn btn-primary btn-sm vault-unlock-trigger" data-vault-title="${esc(d.title)}" data-vault-level="${esc(d.level || "L3")}">${fi("key")} 密钥解锁 / 联系作者</button>
        </div>
      </article>`;
  }

  function mountModal() {
    if (modalMounted) return;
    modalMounted = true;
    const host = document.createElement("div");
    host.id = "vaultModalRoot";
    host.innerHTML = `
      <div id="vaultBackdrop" class="vault-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="vaultModalTitle">
        <div class="vault-dialog">
          <div class="vault-dialog-head">
            <div class="vault-head-title-wrap">
              <span class="vault-head-icon">${fi("lock")}</span>
              <div>
                <h2 id="vaultModalTitle" class="vault-dialog-title">高阶内容密钥解锁</h2>
                <div class="vault-dialog-sub">工程进阶 L2 · 架构深水 L3 · 本地 AES-256 解码</div>
              </div>
            </div>
            <button id="vaultCloseBtn" type="button" class="btn btn-ghost btn-xs" aria-label="关闭窗口">${fi("close")}</button>
          </div>
          <div id="vaultDialogBody" class="vault-dialog-body"></div>
        </div>
      </div>`;
    document.body.appendChild(host);

    const backdrop = document.getElementById("vaultBackdrop");
    document.getElementById("vaultCloseBtn")?.addEventListener("click", () => closeModal());
    backdrop?.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modalOpen) closeModal();
    });
  }

  function renderModalBody(errorText = "", busy = false) {
    const body = document.getElementById("vaultDialogBody");
    if (!body) return;

    const targetBanner = currentContext?.title
      ? `<div class="vault-target-box">
           <span class="badge badge-level-${esc(currentContext.level || "L2")}">${esc(currentContext.level || "L2")}</span>
           <span class="vault-target-title">${esc(currentContext.title)}</span>
         </div>`
      : "";

    const leftHtml = unlocked
      ? `<div class="vault-unlocked-box">
           <div class="vault-unlocked-badge">${fi("checkCircle", "fi-ok")}<span>当前浏览器已解锁全部 L2 / L3 内容</span></div>
           <p class="vault-copy">已解码内容：${esc(formatVaultSummary())}。密钥仅缓存在本机浏览器 <code>localStorage</code> 中，不会上传至任何服务器。</p>
           <div class="vault-actions-row">
             <button id="vaultDoneBtn" type="button" class="btn btn-primary btn-sm">继续阅读</button>
             <button id="vaultRelockBtn" type="button" class="btn btn-ghost btn-sm">${fi("lock")} 清除密钥并重新锁定</button>
           </div>
         </div>`
      : `<div class="vault-form-col">
           ${targetBanner}
           <p class="vault-copy">
             <strong>L0 零基础通识</strong> 与 <strong>L1 入门基础</strong> 保持公开开放；<strong>L2 工程进阶</strong> 与 <strong>L3 架构深水</strong> 难度较高，默认加密保护（仅列表可见，详情需密钥本地解码）。
           </p>
           <div class="vault-scope-pill">${fi("layers")} 解锁范围：${esc(formatVaultSummary())}</div>
           <form id="vaultUnlockForm" class="vault-form" autocomplete="off">
             <label class="vault-label" for="vaultKeyInput">输入解锁密钥</label>
             <div class="vault-input-wrap">
               <input id="vaultKeyInput" type="password" class="vault-input" placeholder="请输入解锁密钥..." autocomplete="off" spellcheck="false" ${busy ? "disabled" : ""} />
               <button id="vaultEyeBtn" type="button" class="btn btn-ghost btn-xs vault-eye-btn" title="显示或隐藏密钥" aria-label="显示或隐藏密钥">${fi("eye")}</button>
             </div>
             ${errorText ? `<div class="vault-error">${fi("alert")}<span>${esc(errorText)}</span></div>` : ""}
             <button id="vaultSubmitBtn" type="submit" class="btn btn-primary btn-sm vault-submit-btn" ${busy ? "disabled" : ""}>
               ${fi("key")}<span>${busy ? "本地 AES-256 解码中..." : "立即解码并解锁全部进阶内容"}</span>
             </button>
           </form>
           <div class="vault-footnote">解码全程在本地浏览器完成，输对一次后当前设备自动保持解锁状态。</div>
         </div>`;

    const rightHtml = `
      <aside class="vault-contact-col">
        <div class="vault-contact-badge">${fi("message")}<span>获取解锁密钥 / 交流联系</span></div>
        <div class="vault-qr-frame">
          <img src="./wechat-qr.jpg" alt="作者微信二维码（atc · 多哥）" class="vault-qr-img" loading="lazy" />
        </div>
        <div class="vault-contact-name">微信扫码联系作者 · <strong>atc / 多哥</strong></div>
        <p class="vault-contact-tip">L2/L3 进阶内容默认自用加密。如需获取访问密钥或交流大数据数仓/Flink/湖仓架构实战，扫码添加备注「大数据熔炉」即可。</p>
      </aside>`;

    body.innerHTML = `<div class="vault-grid">${leftHtml}${rightHtml}</div>`;

    document.getElementById("vaultDoneBtn")?.addEventListener("click", () => closeModal());
    document.getElementById("vaultRelockBtn")?.addEventListener("click", () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      location.reload();
    });

    const eyeBtn = document.getElementById("vaultEyeBtn");
    const keyInput = document.getElementById("vaultKeyInput");
    eyeBtn?.addEventListener("click", () => {
      if (!keyInput) return;
      const show = keyInput.type === "password";
      keyInput.type = show ? "text" : "password";
      eyeBtn.innerHTML = fi(show ? "eyeOff" : "eye");
    });

    const form = document.getElementById("vaultUnlockForm");
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = keyInput?.value || "";
      await attemptUnlock(val, { save: true, silent: false });
    });

    if (!unlocked && !busy) {
      setTimeout(() => keyInput?.focus(), 40);
    }
  }

  async function attemptUnlock(passphrase, opts = {}) {
    if (!vaultEnvelope) return false;
    if (!opts.silent) renderModalBody("", true);
    try {
      const payload = await decryptEnvelope(vaultEnvelope, passphrase);
      applyDecryptedToKb(payload);
      unlocked = true;
      if (opts.save) {
        try {
          localStorage.setItem(STORAGE_KEY, String(passphrase).trim());
        } catch {
          // ignore storage quota errors
        }
      }
      updateDockButton();
      deps.onUnlocked?.();
      if (!opts.silent) {
        const cb = pendingAction;
        closeModal();
        deps.showToast?.("解码成功，已解锁全部 L2 工程进阶与 L3 架构深水内容");
        if (typeof cb === "function") cb();
      }
      return true;
    } catch (err) {
      if (opts.silent) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
        return false;
      }
      const code = String(err?.message || "");
      let msg = "密钥无效，请核对后重试（注意区分大小写与空格）";
      if (code === "EMPTY_KEY") msg = "请先输入解锁密钥";
      else if (code === "SECURE_CONTEXT_REQUIRED") msg = "当前页面不是 HTTPS 或 localhost，浏览器已限制本地解码引擎";
      else if (code === "NO_SLOTS") msg = "当前站点暂未配置可用密钥槽，请联系作者获取访问权限";
      renderModalBody(msg, false);
      return false;
    }
  }

  function openModal(options = {}) {
    mountModal();
    const item = options.item || null;
    currentContext = item
      ? { title: item.title || "", level: item.level || item.difficulty || "L2" }
      : options.title
        ? { title: options.title, level: options.level || "L2" }
        : null;
    pendingAction = typeof options.onUnlock === "function" ? options.onUnlock : null;
    modalOpen = true;
    renderModalBody("", false);
    document.getElementById("vaultBackdrop")?.classList.remove("hidden");
    document.body.classList.add("vault-modal-open");
    window.ForgePlatform?.pushNavLayer?.("vault");
  }

  function closeModal(fromPop) {
    if (!modalOpen) return false;
    modalOpen = false;
    pendingAction = null;
    document.getElementById("vaultBackdrop")?.classList.add("hidden");
    document.body.classList.remove("vault-modal-open");
    window.ForgePlatform?.popNavLayer?.("vault", fromPop);
    return true;
  }

  async function init(options = {}) {
    deps = options || {};
    document.getElementById("vaultStatusBtn")?.addEventListener("click", () => openModal());
    document.addEventListener("click", (e) => {
      const trg = e.target?.closest?.(".vault-unlock-trigger");
      if (!trg) return;
      e.preventDefault();
      e.stopPropagation();
      openModal({ title: trg.dataset.vaultTitle || "", level: trg.dataset.vaultLevel || "L2" });
    });

    if (typeof fetch !== "function" || location.protocol === "file:") {
      updateDockButton();
      return;
    }
    try {
      const resp = await fetch("./data/vault.enc.json", { cache: "no-cache" });
      if (!resp.ok) {
        updateDockButton();
        return;
      }
      vaultEnvelope = await resp.json();
    } catch {
      updateDockButton();
      return;
    }

    updateDockButton();
    let saved = "";
    try {
      saved = localStorage.getItem(STORAGE_KEY) || "";
    } catch {
      saved = "";
    }
    if (saved) {
      await attemptUnlock(saved, { save: false, silent: true });
    }
  }

  window.ForgeVault = {
    init,
    isLocked,
    isLevelLocked,
    hasLockedContent,
    isUnlocked: () => unlocked,
    openModal,
    closeModal,
    renderLockedDiagramCard,
  };
})();
