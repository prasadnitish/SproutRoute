// Cloudflare Turnstile: before the first AI request, prove a person is here and get a short pass cookie from the
// server (services/humanCheck.js there). Most visitors never see anything; Cloudflare shows a checkbox only when it is
// unsure. Nothing here throws: without a pass the request still goes out, and the server decides what to do with it.

const METERED = /^\/api\/(trip-plan|safety\/travel-tips|v1\/trip\/(plan|bundle|stream|replan|packing|parse-input)|v1\/places\/enrich)$/;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const RETRY_AFTER_FAILURE_MS = 60_000;
const RECHECK_CONFIG_MS = 10 * 60_000;
const RENEW_BEFORE_EXPIRY_MS = 60_000;
const SOLVE_TIMEOUT_MS = 120_000;

/** True for the AI routes the server meters, the only ones that need a pass. */
export function isMeteredPath(pathname) {
  return METERED.test(pathname);
}

export function isMeteredUrl(url) {
  try {
    return isMeteredPath(new URL(url, window.location.origin).pathname);
  } catch {
    return false;
  }
}

export function createHumanPassClient({ base = "", fetchFn, solve, now = Date.now }) {
  let validUntil = 0;
  let configRequest = null;
  let pending = null;

  async function readConfig() {
    const response = await fetchFn(`${base}/api/v1/human/config`, {
      credentials: "include",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`config ${response.status}`);
    return response.json();
  }

  async function obtain(config) {
    try {
      const token = await solve(config.siteKey);
      const res = await fetchFn(`${base}/api/v1/human/verify`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) throw new Error(`verify ${res.status}`);
      const body = await res.json();
      validUntil = Date.parse(body.expiresAt) - RENEW_BEFORE_EXPIRY_MS;
    } catch {
      validUntil = now() + RETRY_AFTER_FAILURE_MS;
    }
  }

  return {
    async ensure({ required = false } = {}) {
      if (now() < validUntil) return;
      let config;
      try {
        configRequest ??= readConfig();
        config = await configRequest;
      } catch {
        configRequest = null;
        validUntil = now() + RETRY_AFTER_FAILURE_MS;
        return;
      }
      if (!config.enabled) {
        configRequest = null;
        validUntil = now() + RECHECK_CONFIG_MS;
        return;
      }
      pending ??= obtain(config).finally(() => { pending = null; });
      // Older servers omit required. Preserve blocking verification for those
      // servers and whenever the request was explicitly challenged.
      if (required || config.required !== false) await pending;
    },
    clear() {
      validUntil = 0;
    },
  };
}

let scriptPromise = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      // No integrity attribute: Cloudflare updates api.js in place and says not to pin or proxy it. The CSP limits
      // scripts and frames to challenges.cloudflare.com instead.
      const script = document.createElement("script");
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        script.remove();
        reject(new Error("turnstile-script"));
      };
      document.head.append(script);
    });
  }
  return scriptPromise;
}

// Render options for the widget. Turnstile retries a failed challenge by itself; give it two
// tries before failing, and tell the visitor when a click is needed (the box sits at the bottom of the
// screen, away from the planner's progress).
export function turnstileOptions(siteKey, { resolve, reject, prompt }) {
  let errors = 0;
  return {
    sitekey: siteKey,
    action: "plan",
    appearance: "interaction-only",
    callback: (token) => resolve(token),
    "before-interactive-callback": () => prompt(true),
    "after-interactive-callback": () => prompt(false),
    "error-callback": () => {
      errors += 1;
      if (errors <= 2) return false;
      reject(new Error("turnstile-error"));
      return true;
    },
    "expired-callback": () => reject(new Error("turnstile-expired")),
    "unsupported-callback": () => reject(new Error("turnstile-unsupported")),
  };
}

async function solveInPage(siteKey) {
  await loadTurnstile();
  return new Promise((resolve, reject) => {
    // Fixed to the bottom of the screen and empty unless Cloudflare needs a click, so the page never moves.
    const host = document.createElement("div");
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", "Security check");
    Object.assign(host.style, { position: "fixed", left: "50%", bottom: "24px", transform: "translateX(-50%)", zIndex: "60" });
    const label = document.createElement("p");
    label.setAttribute("role", "status");
    label.textContent = "Tick the box to keep planning your trip.";
    Object.assign(label.style, {
      display: "none", margin: "0 0 8px", padding: "8px 12px", borderRadius: "12px", textAlign: "center",
      fontSize: "14px", color: "var(--sr-ink)", background: "var(--sr-surface)", border: "1px solid var(--sr-border)",
    });
    const widget = document.createElement("div");
    host.append(label, widget);
    document.body.append(host);

    let widgetId;
    let finished = false;
    const finish = (settle, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try { window.turnstile.remove(widgetId); } catch { /* already gone */ }
      host.remove();
      settle(value);
    };
    const timer = setTimeout(() => finish(reject, new Error("turnstile-timeout")), SOLVE_TIMEOUT_MS);
    widgetId = window.turnstile.render(widget, turnstileOptions(siteKey, {
      resolve: (token) => finish(resolve, token),
      reject: (err) => finish(reject, err),
      prompt: (visible) => { label.style.display = visible ? "block" : "none"; },
    }));
  });
}

// One client per API base: "" in production, the backend's port in development.
const clients = new Map();
function clientFor(base) {
  if (!clients.has(base)) clients.set(base, createHumanPassClient({ base, fetchFn: (...args) => window.fetch(...args), solve: solveInPage }));
  return clients.get(base);
}

/** Get a pass if the server wants one and this tab has none. Resolves either way. */
export function ensureHumanPass(base = "", options) {
  return typeof window === "undefined" ? Promise.resolve() : clientFor(base).ensure(options);
}

export function clearHumanPass(base = "") {
  if (typeof window !== "undefined") clientFor(base).clear();
}
