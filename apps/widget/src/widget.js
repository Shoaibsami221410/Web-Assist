(() => {
  const script = document.currentScript;
  const websiteKey = script?.dataset.websiteKey;
  if (!script || !websiteKey || document.querySelector("[data-webassist-widget]")) {
    if (script && !websiteKey) console.error("[WebAssist] Add data-website-key to the widget script.");
    return;
  }

  const apiBase = (script.dataset.apiBase || new URL(script.src, document.baseURI).origin).replace(/\/$/, "");
  const initialThemeAttr = script.dataset.theme; // "light" | "dark" | "auto"
  const storagePrefix = `webassist:${websiteKey}:`;

  const getStored = (name) => {
    try { return sessionStorage.getItem(storagePrefix + name); } catch { return null; }
  };
  const setStored = (name, value) => {
    try { sessionStorage.setItem(storagePrefix + name, value); } catch { /* Private browsing can disable storage. */ }
  };
  const removeStored = (name) => {
    try { sessionStorage.removeItem(storagePrefix + name); } catch { /* Private browsing can disable storage. */ }
  };
  const getCachedAppearance = () => {
    try {
      const raw = localStorage.getItem(storagePrefix + "appearance");
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  };
  const setCachedAppearance = (appearance) => {
    try { localStorage.setItem(storagePrefix + "appearance", JSON.stringify(appearance)); } catch { /* ignore */ }
  };

  const makeId = () => globalThis.crypto?.randomUUID?.() || `v_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const visitorId = getStored("visitor") || makeId();
  setStored("visitor", visitorId);

  function resolveInitialTheme() {
    const saved = getStored("theme");
    if (saved === "light" || saved === "dark") return saved;
    if (initialThemeAttr === "light" || initialThemeAttr === "dark") return initialThemeAttr;
    try {
      // Detect host page background luminance so widget harmonizes cleanly on both light & dark sites
      const bg = getComputedStyle(document.body).backgroundColor;
      const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (match) {
        const lum = (0.299 * Number(match[1]) + 0.587 * Number(match[2]) + 0.114 * Number(match[3])) / 255;
        return lum < 0.45 ? "dark" : "light";
      }
    } catch { /* ignore */ }
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function contrastOnHex(hex) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? "#09090b" : "#ffffff";
  }

  function svgEl(paths, size = 18, viewBox = "0 0 256 256") {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    paths.forEach((d) => {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      svg.append(p);
    });
    return svg;
  }

  // Phosphor icon vector paths (crisp, zero external font/network dependency)
  const ICONS = {
    chat: [
      "M128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm0,192a87.87,87.87,0,0,1-44.06-11.81,8,8,0,0,0-6.54-.67L40,216,52.47,178.6a8,8,0,0,0-.66-6.54A88,88,0,1,1,128,216ZM96,128a12,12,0,1,1-12-12A12,12,0,0,1,96,128Zm44,0a12,12,0,1,1-12-12A12,12,0,0,1,140,128Zm44,0a12,12,0,1,1-12-12A12,12,0,0,1,184,128Z",
    ],
    sparkle: [
      "M208,144a15.78,15.78,0,0,1-10.42,14.94L146,178l-19,51.62a15.92,15.92,0,0,1-29.88,0L78,178l-51.62-19a15.92,15.92,0,0,1,0-29.88L78,110l19-51.62a15.92,15.92,0,0,1,29.88,0L146,110l51.62,19A15.78,15.78,0,0,1,208,144ZM152,48h16V64a8,8,0,0,0,16,0V48h16a8,8,0,0,0,0-16H184V16a8,8,0,0,0-16,0V32H152a8,8,0,0,0,0,16Zm88,32h-8V72a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0V96h8a8,8,0,0,0,0-16Z",
    ],
    headset: [
      "M201.89,54.66A103.43,103.43,0,0,0,128.79,24H128A104,104,0,0,0,24,128v56a24,24,0,0,0,24,24H64a24,24,0,0,0,24-24V144a24,24,0,0,0-24-24H40.36A88.12,88.12,0,0,1,190.54,65.93,87.5,87.5,0,0,1,215.64,120H192a24,24,0,0,0-24,24v40a24,24,0,0,0,24,24h24a24,24,0,0,1-24,24H136a8,8,0,0,0,0,16h56a40,40,0,0,0,40-40V128A103.41,103.41,0,0,0,201.89,54.66ZM64,136a8,8,0,0,1,8,8v40a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V136Zm128,56a8,8,0,0,1-8-8V144a8,8,0,0,1,8-8h24v56Z",
    ],
    robot: [
      "M200,48H136V16a8,8,0,0,0-16,0V48H56A32,32,0,0,0,24,80V192a32,32,0,0,0,32,32H200a32,32,0,0,0,32-32V80A32,32,0,0,0,200,48Zm16,144a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V80A16,16,0,0,1,56,64H200a16,16,0,0,1,16,16Zm-52-56H92a28,28,0,0,0,0,56h72a28,28,0,0,0,0-56Zm-72,40a12,12,0,0,1,0-24h8v24Zm24,0V152h24v24Zm48,0h-8V152h8a12,12,0,0,1,0,24ZM72,108a12,12,0,1,1,12,12A12,12,0,0,1,72,108Zm88,0a12,12,0,1,1,12,12A12,12,0,0,1,160,108Z",
    ],
    store: [
      "M232,96a7.89,7.89,0,0,0-.3-2.2L217.35,43.6A16.07,16.07,0,0,0,202,32H54A16.07,16.07,0,0,0,38.65,43.6L24.31,93.8A7.89,7.89,0,0,0,24,96h0v16a40,40,0,0,0,16,32v64a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V144a40,40,0,0,0,16-32V96ZM54,48H202l11.42,40H42.61Zm50,56h48v8a24,24,0,0,1-48,0Zm-16,0v8a24,24,0,0,1-48,0v-8ZM200,208H56V151.2a40.57,40.57,0,0,0,8,.8,40,40,0,0,0,32-16,40,40,0,0,0,64,0,40,40,0,0,0,32,16,40.57,40.57,0,0,0,8-.8Zm-8-72a24,24,0,0,1-24-24v-8h48v8A24,24,0,0,1,192,136Z",
    ],
    close: [
      "M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z",
    ],
    send: [
      "M227.32,28.68a16,16,0,0,0-15.66-4.08l-.15,0L19.57,82.84a16,16,0,0,0-2.49,29.8L102,154l41.3,84.87A15.86,15.86,0,0,0,157.74,248q.69,0,1.38-.06a15.88,15.88,0,0,0,14-11.51l58.2-191.94c0-.05,0-.1,0-.15A16,16,0,0,0,227.32,28.68ZM157.83,231.85l-.05.14L118.42,151l48.91-48.91a8,8,0,0,0-11.31-11.31L107.1,139.68,26.19,100.32l.14,0L216,40Z",
    ],
    stop: [
      "M200,40H56A16,16,0,0,0,40,56V200a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Z",
    ],
    reset: [
      "M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L44.59,96H72a8,8,0,0,1,0,16H24a8,8,0,0,1-8-8V56a8,8,0,0,1,16,0V85.8L60.25,60A96,96,0,0,1,224,128Z",
    ],
    sun: [
      "M120,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0Zm72,88a64,64,0,1,1-64-64A64.07,64.07,0,0,1,192,128Zm-16,0a48,48,0,1,0-48,48A48.05,48.05,0,0,0,176,128ZM58.34,69.66A8,8,0,0,0,69.66,58.34l-16-16A8,8,0,0,0,42.34,53.66Zm0,116.68-16,16a8,8,0,0,0,11.32,11.32l16-16a8,8,0,0,0-11.32-11.32ZM192,72a8,8,0,0,0,5.66-2.34l16-16a8,8,0,0,0-11.32-11.32l-16,16A8,8,0,0,0,192,72Zm5.66,114.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32-11.32ZM48,128a8,8,0,0,0-8-8H16a8,8,0,0,0,0,16H40A8,8,0,0,0,48,128Zm80,80a8,8,0,0,0-8,8v24a8,8,0,0,0,16,0V216A8,8,0,0,0,128,208Zm112-88H216a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16Z",
    ],
    moon: [
      "M233.54,142.23a8,8,0,0,0-8-2,88.08,88.08,0,0,1-109.8-109.8,8,8,0,0,0-10-10,104.84,104.84,0,0,0-52.91,37A104,104,0,0,0,136,224a103.09,103.09,0,0,0,62.52-20.88,104.84,104.84,0,0,0,37-52.91A8,8,0,0,0,233.54,142.23ZM188.9,190.34A88,88,0,0,1,65.66,67.11a89,89,0,0,1,31.4-26A106,106,0,0,0,96,56,104.11,104.11,0,0,0,200,160a106,106,0,0,0,14.92-1.06A89,89,0,0,1,188.9,190.34Z",
    ],
    thumbUp: [
      "M234,80.12A24,24,0,0,0,216,72H160V56a40,40,0,0,0-40-40,8,8,0,0,0-7.16,4.42L75.06,96H32a16,16,0,0,0-16,16v88a16,16,0,0,0,16,16H204a24,24,0,0,0,23.82-21l12-96A24,24,0,0,0,234,80.12ZM32,112H72v88H32ZM223.94,97l-12,96a8,8,0,0,1-7.94,7H88V105.89l36.71-73.43A24,24,0,0,1,144,56V80a8,8,0,0,0,8,8h64a8,8,0,0,1,7.94,9Z",
    ],
    thumbDown: [
      "M239.82,157l-12-96A24,24,0,0,0,204,40H32A16,16,0,0,0,16,56v88a16,16,0,0,0,16,16H75.06l37.78,75.58A8,8,0,0,0,120,240a40,40,0,0,0,40-40V184h56a24,24,0,0,0,23.82-27ZM72,144H32V56H72Zm150,21.29a7.88,7.88,0,0,1-6,2.71H152a8,8,0,0,0-8,8v24a24,24,0,0,1-19.29,23.54L88,150.11V56H204a8,8,0,0,1,7.94,7l12,96A7.87,7.87,0,0,1,222,165.29Z",
    ],
    file: [
      "M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Z",
    ],
    handover: [
      "M117.25,157.92a60,60,0,1,0-66.5,0A95.83,95.83,0,0,0,3.53,195.63a8,8,0,1,0,13.4,8.74,80,80,0,0,1,134.14,0,8,8,0,0,0,13.4-8.74A95.83,95.83,0,0,0,117.25,157.92ZM40,108a44,44,0,1,1,44,44A44.05,44.05,0,0,1,40,108Zm210.14,98.7a8,8,0,0,1-11.07-2.33A79.83,79.83,0,0,0,172,168a8,8,0,0,1,0-16,44,44,0,1,0-16.34-84.87,8,8,0,1,1-5.94-14.85,60,60,0,0,1,55.53,105.64,95.83,95.83,0,0,1,47.22,37.71A8,8,0,0,1,250.14,206.7Z",
    ],
    copy: [
      "M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32ZM160,208H48V96H160Zm48-48H176V88a8,8,0,0,0-8-8H96V48H208Z",
    ],
    check: [
      "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z",
    ],
    arrowUpRight: [
      "M200,64V168a8,8,0,0,1-16,0V83.31L69.66,197.66a8,8,0,0,1-11.32-11.32L172.69,72H88a8,8,0,0,1,0-16H192A8,8,0,0,1,200,64Z",
    ],
  };

  const host = document.createElement("div");
  host.dataset.webassistWidget = websiteKey;
  host.dataset.theme = resolveInitialTheme();
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  if (script.nonce) style.nonce = script.nonce;
  style.textContent = `
    :host {
      all: initial;
      --wa-brand: #e8c547;
      --wa-on-brand: #09090b;
      --wa-ease: cubic-bezier(0.22, 1, 0.36, 1);

      /* Light surface default (adapts to light websites seamlessly) */
      --wa-panel-bg: #ffffff;
      --wa-header-bg: #fafafa;
      --wa-log-bg: #f4f4f5;
      --wa-card-bg: #ffffff;
      --wa-hover-bg: #f4f4f5;
      --wa-input-bg: #ffffff;
      --wa-border: #e4e4e7;
      --wa-ring: rgba(232, 197, 71, 0.35);
      --wa-ink: #18181b;
      --wa-muted: #52525b;
      --wa-subtle: #71717a;
      --wa-success: #10b981;
      --wa-danger: #dc2626;
      --wa-shadow-panel: 0 24px 64px -12px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(0, 0, 0, 0.06);
      --wa-shadow-launcher: 0 12px 32px -4px rgba(0, 0, 0, 0.28), 0 2px 8px rgba(0, 0, 0, 0.14);

      color: var(--wa-ink);
      color-scheme: light;
      font-family: "Geist", ui-sans-serif, system-ui, -apple-system, sans-serif;
      font-size: 14px;
      line-height: 20px;
      position: fixed;
      right: 20px;
      bottom: calc(20px + env(safe-area-inset-bottom, 0px));
      z-index: 2147483000;
      isolation: isolate;
      -webkit-font-smoothing: antialiased;
    }

    :host([data-theme="dark"]) {
      --wa-panel-bg: #181818;
      --wa-header-bg: #1f1f1f;
      --wa-log-bg: #121212;
      --wa-card-bg: #1f1f1f;
      --wa-hover-bg: #272727;
      --wa-input-bg: #181818;
      --wa-border: #313131;
      --wa-ink: #ffffff;
      --wa-muted: #a1a1aa;
      --wa-subtle: #71717a;
      --wa-success: #34d399;
      --wa-danger: #f87171;
      --wa-shadow-panel: 0 28px 72px -12px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.08);
      --wa-shadow-launcher: 0 14px 36px -4px rgba(0, 0, 0, 0.56), 0 0 0 1px rgba(255, 255, 255, 0.16);
      color-scheme: dark;
    }

    *, *::before, *::after { box-sizing: border-box; font-style: normal; }
    button, input, textarea { font: inherit; }
    button { cursor: pointer; }

      /* Premium floating launcher pill (always crisp on both light and dark host websites) */
    .launcher {
      align-items: center;
      background: var(--wa-brand);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 9999px;
      box-shadow: var(--wa-shadow-launcher);
      color: var(--wa-on-brand);
      display: inline-flex;
      gap: 9px;
      height: 46px;
      opacity: 0;
      padding: 5px 15px 5px 6px;
      pointer-events: none;
      transform: translateY(6px);
      transition: transform 280ms var(--wa-ease), box-shadow 280ms var(--wa-ease), opacity 220ms var(--wa-ease);
    }
    :host([data-ready="true"]) .launcher {
      opacity: 1;
      pointer-events: auto;
      transform: translateY(0);
    }
    :host([data-ready="true"]) .launcher:hover { transform: translateY(-2px); }
    :host([data-ready="true"]) .launcher:active { transform: scale(0.97); }
    .launcher-icon-wrap {
      align-items: center;
      background: rgba(0, 0, 0, 0.12);
      border-radius: 9999px;
      display: flex;
      height: 34px;
      justify-content: center;
      position: relative;
      width: 34px;
    }
    .presence-dot {
      background: #34d399;
      border: 2px solid var(--wa-brand);
      border-radius: 9999px;
      bottom: 0;
      height: 10px;
      position: absolute;
      right: 0;
      width: 10px;
    }
    .launcher-text {
      display: flex;
      flex-direction: column;
      text-align: left;
    }
    .launcher-title {
      font-size: 13px;
      font-weight: 600;
      line-height: 16px;
      white-space: nowrap;
    }
    .launcher-sub {
      font-size: 11px;
      line-height: 13px;
      opacity: 0.85;
      white-space: nowrap;
    }

    /* When open, launcher morphs into a sleek circular close button beneath the panel */
    :host([data-open="true"]) .launcher {
      border-radius: 9999px;
      justify-content: center;
      padding: 0;
      width: 46px;
    }
    :host([data-open="true"]) .launcher-text,
    :host([data-open="true"]) .launcher-icon-open { display: none; }
    :host([data-open="true"]) .launcher-icon-wrap { background: transparent; width: auto; height: auto; }
    :host([data-open="true"]) .presence-dot { display: none; }
    .launcher-icon-close { display: none; }
    :host([data-open="true"]) .launcher-icon-close { display: flex; }

    button:focus-visible, a:focus-visible {
      outline: 2px solid var(--wa-brand);
      outline-offset: 2px;
    }
    .input:focus-visible {
      outline: none;
    }

    /* Elevated chat panel */
    .panel {
      background: var(--wa-panel-bg);
      border: 1px solid var(--wa-border);
      border-radius: 18px;
      bottom: 58px;
      box-shadow: var(--wa-shadow-panel);
      display: flex;
      flex-direction: column;
      height: min(490px, 72vh, calc(100vh - 110px));
      height: min(490px, 72dvh, calc(100dvh - 110px));
      opacity: 0;
      overflow: hidden;
      pointer-events: none;
      position: absolute;
      right: 0;
      transform: translateY(14px) scale(0.97);
      transform-origin: bottom right;
      transition: opacity 320ms var(--wa-ease), transform 320ms var(--wa-ease);
      width: min(352px, calc(100vw - 32px));
    }
    :host([data-open="true"]) .panel {
      opacity: 1;
      pointer-events: auto;
      transform: translateY(0) scale(1);
    }
    .panel[hidden] { display: none; }

    /* Header */
    .header {
      align-items: center;
      background: var(--wa-header-bg);
      border-bottom: 1px solid var(--wa-border);
      display: flex;
      gap: 10px;
      justify-content: space-between;
      padding: 11px 14px;
    }
    .identity {
      align-items: center;
      display: flex;
      gap: 10px;
      min-width: 0;
    }
    .avatar {
      align-items: center;
      background: var(--wa-brand);
      border-radius: 10px;
      color: var(--wa-on-brand);
      display: flex;
      flex-shrink: 0;
      font-size: 14px;
      font-weight: 600;
      height: 34px;
      justify-content: center;
      position: relative;
      width: 34px;
    }
    .avatar-dot {
      background: #34d399;
      border: 2px solid var(--wa-header-bg);
      border-radius: 9999px;
      bottom: -2px;
      height: 10px;
      position: absolute;
      right: -2px;
      width: 10px;
    }
    .heading { min-width: 0; }
    .heading h2 {
      color: var(--wa-ink);
      font-size: 15px;
      font-weight: 600;
      line-height: 20px;
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .heading p {
      color: var(--wa-muted);
      font-size: 12px;
      line-height: 16px;
      margin: 2px 0 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .header-actions {
      align-items: center;
      display: flex;
      flex-shrink: 0;
      gap: 4px;
    }
    .icon-btn {
      align-items: center;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 8px;
      color: var(--wa-muted);
      display: inline-flex;
      height: 32px;
      justify-content: center;
      padding: 0;
      transition: background-color 220ms var(--wa-ease), color 220ms var(--wa-ease), border-color 220ms var(--wa-ease);
      width: 32px;
    }
    .icon-btn:hover {
      background: var(--wa-hover-bg);
      border-color: var(--wa-border);
      color: var(--wa-ink);
    }
    .icon-btn:active { transform: scale(0.95); }

    /* Message log */
    .log {
      background: var(--wa-log-bg);
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 12px;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 14px;
      scroll-behavior: smooth;
    }
    .turn {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-width: 88%;
    }
    .turn.visitor { align-self: flex-end; align-items: flex-end; }
    .turn.assistant, .turn.agent { align-self: flex-start; align-items: flex-start; }

    .sender-label {
      color: var(--wa-subtle);
      font-size: 11px;
      font-weight: 500;
      line-height: 14px;
      padding: 0 2px;
    }
    .turn.agent .sender-label { color: var(--wa-success); font-weight: 600; }

    .bubble {
      border-radius: 14px;
      font-size: 14px;
      line-height: 21px;
      overflow-wrap: anywhere;
      padding: 10px 14px;
      white-space: pre-wrap;
    }
    .turn.assistant .bubble {
      background: var(--wa-card-bg);
      border: 1px solid var(--wa-border);
      border-top-left-radius: 4px;
      color: var(--wa-ink);
    }
    .turn.agent .bubble {
      background: var(--wa-card-bg);
      border: 1px solid var(--wa-success);
      border-top-left-radius: 4px;
      color: var(--wa-ink);
    }
    .turn.visitor .bubble {
      background: var(--wa-brand);
      border-top-right-radius: 4px;
      color: var(--wa-on-brand);
    }

    /* 3-dot typing indicator */
    .typing {
      align-items: center;
      display: inline-flex;
      gap: 5px;
      min-height: 20px;
      padding: 2px 0;
    }
    .typing span {
      animation: wa-pulse 1200ms var(--wa-ease) infinite;
      background: var(--wa-muted);
      border-radius: 9999px;
      display: block;
      height: 6px;
      width: 6px;
    }
    .typing span:nth-child(2) { animation-delay: 180ms; }
    .typing span:nth-child(3) { animation-delay: 360ms; }
    @keyframes wa-pulse {
      0%, 80%, 100% { opacity: 0.3; transform: translateY(0); }
      40% { opacity: 1; transform: translateY(-3px); }
    }

    /* Source chips & response actions */
    .sources-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .source-chip {
      align-items: center;
      background: var(--wa-card-bg);
      border: 1px solid var(--wa-border);
      border-radius: 8px;
      color: var(--wa-muted);
      display: inline-flex;
      font-size: 11px;
      font-weight: 500;
      gap: 5px;
      line-height: 16px;
      max-width: 100%;
      padding: 3px 8px;
      text-decoration: none;
      transition: border-color 220ms var(--wa-ease), color 220ms var(--wa-ease);
    }
    a.source-chip:hover {
      border-color: var(--wa-brand);
      color: var(--wa-ink);
    }
    .actions-row {
      align-items: center;
      display: flex;
      gap: 4px;
    }
    .micro-btn {
      align-items: center;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 6px;
      color: var(--wa-subtle);
      display: inline-flex;
      font-size: 11px;
      gap: 4px;
      height: 26px;
      padding: 0 7px;
      transition: background-color 220ms var(--wa-ease), color 220ms var(--wa-ease), border-color 220ms var(--wa-ease);
    }
    .micro-btn:hover {
      background: var(--wa-hover-bg);
      border-color: var(--wa-border);
      color: var(--wa-ink);
    }
    .micro-btn[aria-pressed="true"] {
      background: var(--wa-hover-bg);
      border-color: var(--wa-brand);
      color: var(--wa-brand);
    }

    /* Suggested question chips */
    .suggestions {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 2px;
    }
    .suggestions[hidden] { display: none; }
    .suggestions-title {
      color: var(--wa-subtle);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      margin: 0 0 2px 2px;
      text-transform: uppercase;
    }
    .suggestion {
      align-items: center;
      background: var(--wa-card-bg);
      border: 1px solid var(--wa-border);
      border-radius: 12px;
      color: var(--wa-ink);
      display: flex;
      font-size: 13px;
      font-weight: 500;
      gap: 8px;
      justify-content: space-between;
      line-height: 18px;
      padding: 9px 12px;
      text-align: left;
      transition: border-color 240ms var(--wa-ease), background-color 240ms var(--wa-ease), transform 240ms var(--wa-ease);
    }
    .suggestion:hover {
      background: var(--wa-hover-bg);
      border-color: var(--wa-brand);
    }
    .suggestion:active { transform: scale(0.99); }
    .suggestion-arrow { color: var(--wa-subtle); flex-shrink: 0; }

    /* Handover bar */
    .handover-row {
      background: var(--wa-header-bg);
      border-top: 1px solid var(--wa-border);
      padding: 10px 14px;
    }
    .handover-row:empty { display: none; }
    .handover-card {
      align-items: center;
      display: flex;
      gap: 10px;
      justify-content: space-between;
    }
    .handover-copy {
      color: var(--wa-muted);
      font-size: 12px;
      line-height: 16px;
      margin: 0;
    }
    .handover {
      align-items: center;
      background: var(--wa-brand);
      border: 0;
      border-radius: 8px;
      color: var(--wa-on-brand);
      display: inline-flex;
      flex-shrink: 0;
      font-size: 12px;
      font-weight: 600;
      gap: 6px;
      height: 34px;
      padding: 0 12px;
      transition: opacity 220ms var(--wa-ease), transform 220ms var(--wa-ease);
    }
    .handover:hover:not(:disabled) { opacity: 0.92; }
    .handover:active:not(:disabled) { transform: scale(0.97); }
    .handover:disabled { cursor: default; opacity: 0.7; }

    /* Status / error banner */
    .status {
      background: var(--wa-header-bg);
      border-top: 1px solid var(--wa-border);
      color: var(--wa-danger);
      font-size: 12px;
      line-height: 16px;
      margin: 0;
      padding: 8px 16px;
    }
    .status[hidden] { display: none; }

    /* Composer */
    .composer-wrap {
      background: var(--wa-header-bg);
      border-top: 1px solid var(--wa-border);
      padding: 10px 12px 10px;
    }
    .composer {
      align-items: flex-end;
      background: var(--wa-input-bg);
      border: 1px solid var(--wa-border);
      border-radius: 14px;
      display: flex;
      gap: 8px;
      padding: 6px 6px 6px 12px;
      transition: border-color 240ms var(--wa-ease), box-shadow 240ms var(--wa-ease);
    }
    .composer:focus-within {
      border-color: var(--wa-brand);
      box-shadow: 0 0 0 3px var(--wa-ring);
    }
    .input {
      background: transparent;
      border: 0;
      color: var(--wa-ink);
      flex: 1;
      font-size: 13.5px;
      line-height: 20px;
      max-height: 96px;
      min-height: 20px;
      min-width: 0;
      outline: none;
      overflow-y: hidden;
      padding: 6px 0;
      resize: none;
    }
    .input::placeholder { color: var(--wa-subtle); }
    .send {
      align-items: center;
      background: var(--wa-brand);
      border: 0;
      border-radius: 9px;
      color: var(--wa-on-brand);
      display: inline-flex;
      flex-shrink: 0;
      height: 32px;
      justify-content: center;
      padding: 0;
      transition: opacity 220ms var(--wa-ease), transform 220ms var(--wa-ease);
      width: 32px;
    }
    .send:hover:not(:disabled) { opacity: 0.9; }
    .send:active:not(:disabled) { transform: scale(0.95); }
    .send:disabled { cursor: not-allowed; opacity: 0.35; }
    .footer-meta {
      align-items: center;
      color: var(--wa-subtle);
      display: flex;
      font-size: 11px;
      justify-content: space-between;
      margin-top: 6px;
      padding: 0 4px;
    }

    .sr-only {
      clip: rect(0, 0, 0, 0);
      clip-path: inset(50%);
      height: 1px;
      overflow: hidden;
      position: absolute;
      white-space: nowrap;
      width: 1px;
    }

    :host([data-position="bottom-left"]) { left: 20px; right: auto; }
    :host([data-position="bottom-left"]) .panel { left: 0; right: auto; transform-origin: bottom left; }

    @media (max-width: 520px) {
      :host { bottom: calc(12px + env(safe-area-inset-bottom, 0px)); right: 12px; }
      :host([data-position="bottom-left"]) { left: 12px; right: auto; }
      .launcher { height: 44px; padding: 4px 14px 4px 5px; }
      .launcher-icon-wrap { height: 32px; width: 32px; }
      :host([data-open="true"]) .launcher { width: 44px; }
      .panel {
        border-radius: 16px;
        bottom: 54px;
        height: min(460px, 70vh, calc(100vh - 84px));
        height: min(460px, 70dvh, calc(100dvh - 84px));
        width: calc(100vw - 24px);
      }
      .launcher-sub { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        scroll-behavior: auto !important;
        transition-duration: 0.01ms !important;
      }
    }
  `;
  shadow.append(style);

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // --- Floating launcher ---
  const launcher = make("button", "launcher");
  launcher.type = "button";
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-label", "Open support chat");

  const launcherIconWrap = make("span", "launcher-icon-wrap");
  const launcherIconOpen = make("span", "launcher-icon-open");
  launcherIconOpen.append(svgEl(ICONS.chat, 20));
  const launcherIconClose = make("span", "launcher-icon-close");
  launcherIconClose.append(svgEl(ICONS.close, 20));
  const presenceDot = make("span", "presence-dot");
  launcherIconWrap.append(launcherIconOpen, launcherIconClose, presenceDot);

  const launcherText = make("span", "launcher-text");
  const launcherTitle = make("span", "launcher-title", "Ask assistant");
  const launcherSub = make("span", "launcher-sub", "Replies in seconds");
  launcherText.append(launcherTitle, launcherSub);
  launcher.append(launcherIconWrap, launcherText);

  // --- Chat panel ---
  const panel = make("section", "panel");
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");

  const header = make("header", "header");
  const identity = make("div", "identity");
  const avatar = make("div", "avatar");
  const avatarLetter = make("span", "", "A");
  const avatarDot = make("span", "avatar-dot");
  avatar.append(avatarLetter, avatarDot);
  const heading = make("div", "heading");
  const title = make("h2", "", "Assistant");
  const subtitle = make("p", "", "AI assistant grounded in site policies");
  heading.append(title, subtitle);
  identity.append(avatar, heading);

  const headerActions = make("div", "header-actions");
  const themeBtn = make("button", "icon-btn");
  themeBtn.type = "button";
  const renderThemeIcon = () => {
    const isDark = host.dataset.theme === "dark";
    themeBtn.replaceChildren(svgEl(isDark ? ICONS.sun : ICONS.moon, 16));
    themeBtn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    themeBtn.title = isDark ? "Light mode" : "Dark mode";
  };
  renderThemeIcon();

  const resetBtn = make("button", "icon-btn");
  resetBtn.type = "button";
  resetBtn.append(svgEl(ICONS.reset, 16));
  resetBtn.setAttribute("aria-label", "Start a new conversation");
  resetBtn.title = "New conversation";

  const closeBtn = make("button", "icon-btn");
  closeBtn.type = "button";
  closeBtn.append(svgEl(ICONS.close, 16));
  closeBtn.setAttribute("aria-label", "Close chat");
  closeBtn.title = "Close";

  headerActions.append(themeBtn, resetBtn, closeBtn);
  header.append(identity, headerActions);

  const log = make("div", "log");
  log.setAttribute("role", "log");
  log.setAttribute("aria-live", "polite");
  log.setAttribute("aria-relevant", "additions text");

  const suggestions = make("div", "suggestions");
  suggestions.setAttribute("aria-label", "Suggested questions");

  const status = make("p", "status");
  status.hidden = true;
  status.setAttribute("role", "alert");

  const handoverRow = make("div", "handover-row");

  const composerWrap = make("div", "composer-wrap");
  const form = make("form", "composer");
  const label = make("label", "sr-only", "Your message");
  const input = make("textarea", "input");
  input.name = "message";
  input.rows = 1;
  input.maxLength = 2000;
  input.placeholder = "Ask a question...";
  label.htmlFor = "webassist-message";
  input.id = "webassist-message";

  const sendBtn = make("button", "send");
  sendBtn.type = "submit";
  sendBtn.disabled = true;
  sendBtn.setAttribute("aria-label", "Send message");
  sendBtn.append(svgEl(ICONS.send, 17));
  form.append(label, input, sendBtn);

  const footerMeta = make("div", "footer-meta");
  const brandBadge = make("span", "", "WebAssist AI");
  footerMeta.append(
    make("span", "", "Answers come from verified policies"),
    brandBadge,
  );
  composerWrap.append(form, footerMeta);

  panel.append(header, log, status, handoverRow, composerWrap);
  shadow.append(panel, launcher);

  let config;
  let conversationId = getStored("conversation") || undefined;
  let welcomeAdded = false;
  let busy = false;
  let activeController = null;
  let replyPollTimer;
  let replyPollInFlight = false;
  let closeTimer;
  const seenAgentMessages = new Set();

  function setStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function autoResizeInput() {
    input.style.height = "auto";
    const nextHeight = Math.min(input.scrollHeight, 96);
    input.style.height = nextHeight + "px";
    input.style.overflowY = input.scrollHeight > 96 ? "auto" : "hidden";
    if (!busy) {
      sendBtn.disabled = !input.value.trim() || !config;
    }
  }

  function setOpen(open) {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
    }
    if (open) {
      panel.hidden = false;
      requestAnimationFrame(() => {
        host.dataset.open = "true";
      });
      launcher.setAttribute("aria-expanded", "true");
      launcher.setAttribute("aria-label", "Close chat");
      setTimeout(() => input.focus(), 60);
    } else {
      host.dataset.open = "false";
      launcher.setAttribute("aria-expanded", "false");
      launcher.setAttribute("aria-label", "Open chat with " + (config?.assistantName || "assistant"));
      closeTimer = setTimeout(() => {
        panel.hidden = true;
      }, 320);
      launcher.focus();
    }
  }

  function appendTurn(role, text, opts = {}) {
    const turn = make("div", `turn ${role}`);
    const senderText = role === "visitor" ? "You" : role === "agent" ? "Team member" : (config?.assistantName || "Assistant");
    turn.append(make("span", "sender-label", senderText));
    const bubble = make("div", "bubble");
    if (opts.typing) {
      const dots = make("div", "typing");
      dots.setAttribute("aria-label", "Assistant is typing");
      dots.append(make("span"), make("span"), make("span"));
      bubble.append(dots);
    } else {
      bubble.textContent = text;
    }
    turn.append(bubble);
    log.append(turn);
    log.scrollTop = log.scrollHeight;
    return { turn, bubble };
  }

  function renderSuggestions() {
    suggestions.replaceChildren();
    const list = Array.isArray(config?.suggestedQuestions) ? config.suggestedQuestions.slice(0, 4) : [];
    if (!list.length) {
      suggestions.hidden = true;
      return;
    }
    suggestions.append(make("p", "suggestions-title", "Quick questions"));
    list.forEach((question) => {
      const btn = make("button", "suggestion");
      btn.type = "button";
      btn.append(make("span", "", question));
      const arrow = make("span", "suggestion-arrow");
      arrow.append(svgEl(ICONS.arrowUpRight, 14));
      btn.append(arrow);
      btn.addEventListener("click", () => {
        input.value = question;
        autoResizeInput();
        form.requestSubmit();
      });
      suggestions.append(btn);
    });
    suggestions.hidden = false;
    log.append(suggestions);
    log.scrollTop = log.scrollHeight;
  }

  function resetConversation() {
    if (activeController) activeController.abort();
    stopReplyPolling();
    conversationId = undefined;
    removeStored("conversation");
    seenAgentMessages.clear();
    handoverRow.replaceChildren();
    log.replaceChildren();
    setStatus("");
    welcomeAdded = false;
    if (config) {
      appendTurn("assistant", config.welcomeMessage || "Hi. How can I help you today?");
      welcomeAdded = true;
      renderSuggestions();
    }
    input.focus();
  }

  function applyAppearance(appearance) {
    const color = /^#[0-9a-f]{6}$/i.test(appearance.brandColor) ? appearance.brandColor : "#0e5c4a";
    host.style.setProperty("--wa-brand", color);
    host.style.setProperty("--wa-on-brand", contrastOnHex(color));
    host.style.setProperty("--wa-ring", hexToRgba(color, 0.3));
    host.dataset.position = appearance.position === "bottom-left" ? "bottom-left" : "bottom-right";

    // Respect merchant theme setting unless the visitor manually switched theme in this tab
    if (!getStored("theme") && (appearance.widgetTheme === "light" || appearance.widgetTheme === "dark")) {
      host.dataset.theme = appearance.widgetTheme;
      renderThemeIcon();
    }

    const iconKey = appearance.launcherIcon && ICONS[appearance.launcherIcon] ? appearance.launcherIcon : "chat";
    launcherIconOpen.replaceChildren(svgEl(ICONS[iconKey], 20));

    const assistantName = appearance.assistantName || "Support Assistant";
    const customLabel = typeof appearance.launcherLabel === "string" && appearance.launcherLabel.trim()
      ? appearance.launcherLabel.trim()
      : "Ask " + assistantName;
    const customSubtext = typeof appearance.launcherSubtext === "string" ? appearance.launcherSubtext.trim() : "Replies in seconds";

    avatarLetter.textContent = assistantName.trim().charAt(0).toUpperCase() || "S";
    title.textContent = assistantName;
    launcherTitle.textContent = customLabel;
    launcherSub.textContent = customSubtext;
    launcherSub.hidden = !customSubtext;
    launcher.setAttribute("aria-label", "Open chat with " + assistantName);
    panel.setAttribute("aria-label", "Chat with " + assistantName);
    brandBadge.hidden = appearance.showBranding === false;
    host.dataset.ready = "true";
  }

  async function loadConfig() {
    const query = new URLSearchParams({ key: websiteKey, visitorId });
    const response = await fetch(`${apiBase}/api/widget/config?${query}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Widget configuration failed (" + response.status + ")");
    config = await response.json();

    const appearance = {
      brandColor: config.brandColor,
      position: config.position,
      widgetTheme: config.widgetTheme,
      launcherIcon: config.launcherIcon,
      launcherLabel: config.launcherLabel,
      launcherSubtext: config.launcherSubtext,
      assistantName: config.assistantName,
      showBranding: config.showBranding !== false,
    };
    applyAppearance(appearance);
    setCachedAppearance(appearance);

    if (!welcomeAdded) {
      appendTurn("assistant", config.welcomeMessage || "Hi. How can I help you today?");
      welcomeAdded = true;
      renderSuggestions();
    }
    if (conversationId) startReplyPolling();
    autoResizeInput();
    setStatus("");
  }

  async function sendFeedback(messageId, rating, upBtn, downBtn) {
    if (!config || !messageId) return;
    upBtn.setAttribute("aria-pressed", String(rating === "up"));
    downBtn.setAttribute("aria-pressed", String(rating === "down"));
    try {
      await fetch(`${apiBase}/api/chat/feedback?key=${encodeURIComponent(websiteKey)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          websiteKey,
          sessionToken: config.sessionToken,
          messageId,
          rating,
        }),
      });
    } catch { /* Non blocking */ }
  }

  function attachResponseMeta(turn, bubble, sourceList, messageId) {
    const unique = [];
    const seen = new Set();
    sourceList.forEach((src) => {
      const labelText = src?.title || src?.url;
      if (labelText && !seen.has(labelText)) {
        seen.add(labelText);
        unique.push(src);
      }
    });

    if (unique.length) {
      const wrap = make("div", "sources-wrap");
      unique.forEach((src) => {
        const isSafeUrl = typeof src.url === "string" && /^https?:\/\//i.test(src.url);
        const chip = isSafeUrl ? make("a", "source-chip") : make("span", "source-chip");
        if (isSafeUrl) {
          chip.href = src.url;
          chip.target = "_blank";
          chip.rel = "noopener noreferrer";
        }
        chip.append(svgEl(ICONS.file, 12), make("span", "", src.title || src.url));
        wrap.append(chip);
      });
      turn.append(wrap);
    }

    const actions = make("div", "actions-row");
    const copyBtn = make("button", "micro-btn");
    copyBtn.type = "button";
    copyBtn.append(svgEl(ICONS.copy, 13), make("span", "", "Copy"));
    copyBtn.addEventListener("click", async () => {
      try {
        const text = bubble.textContent || "";
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.opacity = "0";
          document.body.appendChild(area);
          area.select();
          document.execCommand("copy");
          document.body.removeChild(area);
        }
        copyBtn.replaceChildren(svgEl(ICONS.check, 13), make("span", "", "Copied"));
        setTimeout(() => copyBtn.replaceChildren(svgEl(ICONS.copy, 13), make("span", "", "Copy")), 1800);
      } catch { /* ignore */ }
    });
    actions.append(copyBtn);

    if (messageId) {
      const up = make("button", "micro-btn");
      up.type = "button";
      up.setAttribute("aria-label", "Mark answer helpful");
      up.setAttribute("aria-pressed", "false");
      up.append(svgEl(ICONS.thumbUp, 13));

      const down = make("button", "micro-btn");
      down.type = "button";
      down.setAttribute("aria-label", "Mark answer not helpful");
      down.setAttribute("aria-pressed", "false");
      down.append(svgEl(ICONS.thumbDown, 13));

      up.addEventListener("click", () => sendFeedback(messageId, "up", up, down));
      down.addEventListener("click", () => sendFeedback(messageId, "down", up, down));
      actions.append(up, down);
    }
    turn.append(actions);
    log.scrollTop = log.scrollHeight;
  }

  function stopReplyPolling() {
    if (replyPollTimer) {
      clearInterval(replyPollTimer);
      replyPollTimer = undefined;
    }
  }

  async function pollTeamReplies() {
    if (!config || !conversationId || replyPollInFlight) return;
    replyPollInFlight = true;
    try {
      const params = new URLSearchParams({ key: websiteKey });
      const response = await fetch(`${apiBase}/api/chat/resume?${params}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          websiteKey,
          sessionToken: config.sessionToken,
          conversationId,
        }),
      });
      if (response.status === 401) {
        await loadConfig();
        return;
      }
      if (response.status === 404) {
        conversationId = undefined;
        removeStored("conversation");
        stopReplyPolling();
        return;
      }
      if (!response.ok) throw new Error("Could not check for team replies (" + response.status + ")");

      const result = await response.json();
      const messages = Array.isArray(result.messages) ? result.messages : [];
      messages.filter((message) => message.role === "agent" && !seenAgentMessages.has(message.id)).forEach((message) => {
        seenAgentMessages.add(message.id);
        appendTurn("agent", message.content);
      });
      if (result.conversation?.status !== "waiting_human" && result.conversation?.status !== "human") {
        stopReplyPolling();
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not check for a team reply.");
    } finally {
      replyPollInFlight = false;
    }
  }

  function startReplyPolling() {
    if (replyPollTimer) return;
    void pollTeamReplies();
    replyPollTimer = setInterval(pollTeamReplies, 5000);
  }

  async function requestHandover(button, copyNode) {
    if (!config || !conversationId) return;
    button.disabled = true;
    button.textContent = "Connecting";
    try {
      const response = await fetch(`${apiBase}/api/chat/handover?key=${encodeURIComponent(websiteKey)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          websiteKey,
          sessionToken: config.sessionToken,
          conversationId,
        }),
      });
      if (!response.ok) throw new Error("Handover request failed (" + response.status + ")");
      button.replaceChildren(svgEl(ICONS.check, 14), make("span", "", "Requested"));
      copyNode.textContent = "A team member was notified. Replies appear right here.";
      startReplyPolling();
    } catch (error) {
      button.disabled = false;
      button.replaceChildren(svgEl(ICONS.handover, 14), make("span", "", "Talk to team"));
      setStatus(error instanceof Error ? error.message : "Could not request a team handover.");
    }
  }

  function showHandoverBar() {
    const card = make("div", "handover-card");
    const copy = make("p", "handover-copy", "Need a person to check live details?");
    const btn = make("button", "handover");
    btn.type = "button";
    btn.append(svgEl(ICONS.handover, 14), make("span", "", "Talk to team"));
    btn.addEventListener("click", () => requestHandover(btn, copy));
    card.append(copy, btn);
    handoverRow.replaceChildren(card);
  }

  async function streamAnswer(message, turn, bubble, signal, retries = { session: false, conversation: false }) {
    const params = new URLSearchParams({ key: websiteKey });
    const response = await fetch(`${apiBase}/api/chat?${params}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal,
      body: JSON.stringify({
        websiteKey,
        sessionToken: config.sessionToken,
        conversationId,
        message,
      }),
    });
    if (response.status === 401 && !retries.session) {
      await loadConfig();
      return streamAnswer(message, turn, bubble, signal, { ...retries, session: true });
    }
    if (response.status === 404 && conversationId && !retries.conversation) {
      conversationId = undefined;
      removeStored("conversation");
      return streamAnswer(message, turn, bubble, signal, { ...retries, conversation: true });
    }
    if (!response.ok || !response.body) {
      let detail = "Reply could not be loaded. Try again shortly.";
      try {
        const errorBody = await response.json();
        if (errorBody.error) detail = errorBody.error;
      } catch { /* Upstream proxy error. */ }
      throw new Error(detail);
    }

    let sources = [];
    let offeredHandover = false;
    let assistantMessageId = null;
    let firstToken = false;
    let buffer = "";
    const decoder = new TextDecoder();
    const reader = response.body.getReader();

    const handleFrame = (frame) => {
      let eventName = "message";
      const dataLines = [];
      frame.split(/\r?\n/).forEach((line) => {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      });
      if (!dataLines.length) return;
      const data = JSON.parse(dataLines.join("\n"));
      if (eventName === "message_start" && data.conversationId) {
        conversationId = data.conversationId;
        setStored("conversation", conversationId);
      } else if (eventName === "sources") {
        sources = Array.isArray(data.sources) ? data.sources : [];
      } else if (eventName === "delta") {
        if (!firstToken) {
          bubble.textContent = "";
          firstToken = true;
        }
        bubble.textContent += data.text || "";
        log.scrollTop = log.scrollHeight;
      } else if (eventName === "handover_offered") {
        offeredHandover = true;
      } else if (eventName === "message_end") {
        offeredHandover = offeredHandover || Boolean(data.handover);
        if (data.messageId) assistantMessageId = data.messageId;
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || "";
      frames.forEach(handleFrame);
      if (done) break;
    }
    if (buffer.trim()) handleFrame(buffer);
    if (!firstToken) bubble.textContent = "No reply text was returned.";
    attachResponseMeta(turn, bubble, sources, assistantMessageId);
    if (offeredHandover && config.handoverEnabled) {
      showHandoverBar();
    }
  }

  function setBusyState(isBusy) {
    busy = isBusy;
    if (isBusy) {
      sendBtn.disabled = false;
      sendBtn.type = "button";
      sendBtn.setAttribute("aria-label", "Stop response");
      sendBtn.replaceChildren(svgEl(ICONS.stop, 14));
    } else {
      sendBtn.type = "submit";
      sendBtn.setAttribute("aria-label", "Send message");
      sendBtn.replaceChildren(svgEl(ICONS.send, 17));
      sendBtn.disabled = !input.value.trim() || !config;
    }
  }

  sendBtn.addEventListener("click", () => {
    if (busy && activeController) {
      activeController.abort();
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || busy || !config) return;

    suggestions.hidden = true;
    handoverRow.replaceChildren();
    setStatus("");
    appendTurn("visitor", message);
    const { turn, bubble } = appendTurn("assistant", "", { typing: true });
    input.value = "";
    autoResizeInput();

    const controller = new AbortController();
    activeController = controller;
    setBusyState(true);
    try {
      await streamAnswer(message, turn, bubble, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) {
        if (bubble.querySelector(".typing")) bubble.textContent = "Response stopped.";
      } else {
        bubble.textContent = "Reply could not be loaded right now.";
        setStatus(error instanceof Error ? error.message : "Try again in a moment.");
      }
    } finally {
      activeController = null;
      setBusyState(false);
      input.focus();
      log.scrollTop = log.scrollHeight;
    }
  });

  input.addEventListener("input", autoResizeInput);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!busy && input.value.trim()) form.requestSubmit();
    }
  });

  themeBtn.addEventListener("click", () => {
    const next = host.dataset.theme === "dark" ? "light" : "dark";
    host.dataset.theme = next;
    setStored("theme", next);
    renderThemeIcon();
  });

  resetBtn.addEventListener("click", resetConversation);
  launcher.addEventListener("click", () => setOpen(host.dataset.open !== "true"));
  closeBtn.addEventListener("click", () => setOpen(false));
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });

  const cachedAppearance = getCachedAppearance();
  if (cachedAppearance) applyAppearance(cachedAppearance);

  if (document.body) document.body.append(host);
  else document.addEventListener("DOMContentLoaded", () => document.body.append(host), { once: true });

  loadConfig().catch((error) => {
    setStatus("The assistant could not load. Check the widget URL and allowed website origin.");
    console.error("[WebAssist] Widget initialization failed:", error);
  });
})();
