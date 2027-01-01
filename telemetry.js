(() => {
  // Lightweight, privacy-first product funnel telemetry (local summary + optional Umami forwarding).
  const EVENTS_KEY = "bdf_product_events_v1";

  function readStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(EVENTS_KEY) || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeStore(data) {
    try {
      localStorage.setItem(EVENTS_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }

  function trackEvent(eventName, props) {
    const name = String(eventName || "").trim().slice(0, 48);
    if (!name) return;
    const cleanProps = {};
    if (props && typeof props === "object") {
      for (const [k, v] of Object.entries(props)) {
        if (v !== undefined && v !== null && v !== "") {
          cleanProps[String(k).slice(0, 32)] =
            typeof v === "number" || typeof v === "boolean" ? v : String(v).slice(0, 80);
        }
      }
    }
    const store = readStore();
    const prev = store[name] && typeof store[name] === "object" ? store[name] : { count: 0 };
    store[name] = {
      count: (Number(prev.count) || 0) + 1,
      last_at: new Date().toISOString().slice(0, 19),
      ...(Object.keys(cleanProps).length ? { last_props: cleanProps } : {}),
    };
    writeStore(store);
    try {
      if (window.umami && typeof window.umami.track === "function") {
        window.umami.track(name, cleanProps);
      }
    } catch {
      // Ignore third-party tracker errors
    }
  }

  function bindAutoFunnelTracking() {
    document.addEventListener(
      "click",
      (e) => {
        const t = e.target;
        if (!t || typeof t.closest !== "function") return;
        const intentEl = t.closest("[data-track-intent]");
        if (intentEl) {
          trackEvent("intent_start", { intent: intentEl.dataset.trackIntent });
          return;
        }
        const navEl = t.closest(".masthead-nav-btn[data-tab], .rail-nav-btn[data-tab], .mobile-qtab[data-mobile-tab]");
        if (navEl) {
          trackEvent("tab_switch", { tab: navEl.dataset.tab || navEl.dataset.mobileTab || "" });
          return;
        }
        const labEl = t.closest("[data-open-lab]");
        if (labEl) {
          trackEvent("lab_open", { tool: labEl.dataset.openLab || "spark" });
          return;
        }
        if (t.closest("#randomQuizBtn, #mastheadQuizBtn, .overview-random-quiz-btn, .digest-mock-btn")) {
          trackEvent("interview_launch", { source: t.closest(".digest-mock-btn") ? "digest" : "quick_cta" });
          return;
        }
        if (t.closest("#shareSiteBtn, .share-digest-btn")) {
          trackEvent("share_click", { scope: t.closest(".share-digest-btn") ? "digest" : "view" });
          return;
        }
        if (t.closest("[data-open-backup]")) {
          trackEvent("backup_open", {});
          return;
        }
        if (t.closest("#siteFeedbackBtn")) {
          trackEvent("feedback_click", {});
        }
      },
      { passive: true }
    );
  }

  bindAutoFunnelTracking();

  if (window.ForgePlatform) {
    window.ForgePlatform.EVENTS_KEY = EVENTS_KEY;
    window.ForgePlatform.trackEvent = trackEvent;
    window.ForgePlatform.getEventSummary = readStore;
  }
  window.ForgeTelemetry = {
    EVENTS_KEY,
    trackEvent,
    getEventSummary: readStore,
  };
})();
