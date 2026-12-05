/**
 * Cloudflare Turnstile for the web app. The page solves a Turnstile challenge once, the server checks the token with
 * Siteverify and answers with a short-lived pass cookie bound to the visitor's network. The cost meter
 * (middleware/costControl.js) then gives unattested requests that hold a pass the normal web budget, and everything
 * else (scripts, bots, and app builds that could not sign) a smaller one. With TURNSTILE_REQUIRED=true, unattested
 * requests without a pass are refused instead.
 *
 * Off unless TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are both set.
 */
import crypto from "node:crypto";
import { ipKeyGenerator } from "express-rate-limit";
import { log } from "../utils/logger.js";

export const HUMAN_PASS_COOKIE = "sr_hp";
const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN_LENGTH = 2048;

export function readHumanCheckConfig(env = process.env) {
  const siteKey = (env.TURNSTILE_SITE_KEY || "").trim();
  const secret = (env.TURNSTILE_SECRET_KEY || "").trim();
  const minutes = Number(env.HUMAN_PASS_MINUTES);
  return {
    enabled: Boolean(siteKey && secret),
    siteKey,
    secret,
    hostnames: (env.TURNSTILE_HOSTNAMES ?? "www.sproutroute.app,sproutroute.app").split(",").map((h) => h.trim()).filter(Boolean),
    // Empty turns the action check off: Cloudflare's test keys return no action.
    action: env.TURNSTILE_ACTION ?? "plan",
    passTtlMs: (Number.isFinite(minutes) && minutes > 0 ? minutes : 30) * 60_000,
    required: env.TURNSTILE_REQUIRED === "true",
    secureCookie: env.NODE_ENV === "production",
  };
}

function readCookie(header, name) {
  for (const part of String(header || "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

export function createHumanCheck({
  config = readHumanCheckConfig(),
  fetchFn = globalThis.fetch,
  now = Date.now,
  logger = log,
  timeoutMs = 5000,
} = {}) {
  const passKey = config.enabled
    ? crypto.createHmac("sha256", config.secret).update("sproutroute-human-pass-v1").digest()
    : null;
  // The network, not the exact address: ipKeyGenerator folds an IPv6 address to its /56, like the rate limits.
  const sign = (exp, ip) => crypto.createHmac("sha256", passKey).update(`v1.${exp}.${ipKeyGenerator(ip || "unknown")}`).digest("base64url");

  async function verifyToken(token, ip) {
    if (typeof token !== "string" || token.length === 0) return { ok: false, reason: "token-missing" };
    if (token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: "token-too-long" };
    let result;
    try {
      const response = await fetchFn(SITEVERIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: config.secret, response: token, remoteip: ip || "" }).toString(),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`siteverify ${response.status}`);
      result = await response.json();
    } catch (error) {
      logger.warn("human-check:siteverify-unavailable", { error: error.message });
      return { ok: false, reason: "siteverify-unavailable" };
    }
    if (!result?.success) return { ok: false, reason: result?.["error-codes"]?.[0] || "failed" };
    if (!config.hostnames.includes(result.hostname)) return { ok: false, reason: "hostname-mismatch" };
    if (config.action && result.action !== config.action) return { ok: false, reason: "action-mismatch" };
    return { ok: true };
  }

  function issuePass(ip) {
    const exp = now() + config.passTtlMs;
    return { value: `v1.${exp}.${sign(exp, ip)}`, expiresAt: new Date(exp).toISOString() };
  }

  function hasPass(req) {
    if (!config.enabled) return false;
    const value = readCookie(req.headers?.cookie, HUMAN_PASS_COOKIE);
    const match = /^v1\.(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(value || "");
    if (!match || Number(match[1]) <= now()) return false;
    const expected = Buffer.from(sign(match[1], req.ip));
    const given = Buffer.from(match[2]);
    return expected.length === given.length && crypto.timingSafeEqual(expected, given);
  }

  function mountRoutes(app, { limiter }) {
    app.get("/api/v1/human/config", (req, res) => {
      res.set("Cache-Control", "no-store");
      res.json({ enabled: config.enabled, required: config.required, siteKey: config.enabled ? config.siteKey : null });
    });

    app.post("/api/v1/human/verify", limiter, async (req, res) => {
      res.set("Cache-Control", "no-store");
      if (!config.enabled) return res.status(404).json({ code: "NOT_FOUND", message: "The human check is off.", requestId: req.reqId });
      const result = await verifyToken(req.body?.token, req.ip);
      if (!result.ok) {
        logger.warn("human-check:rejected", { reason: result.reason });
        return res.status(403).json({
          code: "HUMAN_CHECK_FAILED",
          message: "The check that you're not a bot didn't pass. Please try again.",
          category: "human_check",
          retryable: true,
          requestId: req.reqId,
        });
      }
      const pass = issuePass(req.ip);
      const attributes = [
        `${HUMAN_PASS_COOKIE}=${pass.value}`,
        "Path=/api",
        `Max-Age=${Math.floor(config.passTtlMs / 1000)}`,
        "HttpOnly",
        "SameSite=Strict",
        ...(config.secureCookie ? ["Secure"] : []),
      ];
      res.setHeader("Set-Cookie", attributes.join("; "));
      return res.json({ ok: true, expiresAt: pass.expiresAt });
    });
  }

  return { enabled: config.enabled, required: config.enabled && config.required, siteKey: config.siteKey, verifyToken, issuePass, hasPass, mountRoutes };
}
