import test from "node:test";
import assert from "node:assert/strict";
import { createHumanCheck, readHumanCheckConfig, HUMAN_PASS_COOKIE } from "../../src/backend/services/humanCheck.js";

const silent = { info() {}, warn() {}, error() {} };
const T0 = Date.parse("2026-11-27T18:00:00Z");
const KEYS = { TURNSTILE_SITE_KEY: "0x4AAAAAAAsite", TURNSTILE_SECRET_KEY: "0x4AAAAAAAsecret-for-tests" };

function siteverify(result, { ok = true } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    return { ok, status: ok ? 200 : 500, json: async () => result };
  };
  return { fetchFn, calls };
}

function setup({ env = KEYS, result = { success: true, hostname: "www.sproutroute.app", action: "plan" }, fetchFn, clock = { t: T0 } } = {}) {
  const sv = siteverify(result);
  const hc = createHumanCheck({ config: readHumanCheckConfig(env), fetchFn: fetchFn ?? sv.fetchFn, now: () => clock.t, logger: silent });
  return { hc, calls: sv.calls, clock };
}

function reqWithCookie(cookie, ip = "203.0.113.5") {
  return { ip, headers: cookie ? { cookie } : {} };
}

function cookieFrom(setCookie) {
  return setCookie.split(";")[0];
}

function mockRes() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    set(k, v) { this.setHeader(k, v); return this; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

function routes(hc) {
  const found = {};
  const app = {
    get: (path, ...handlers) => { found[`GET ${path}`] = handlers.at(-1); },
    post: (path, ...handlers) => { found[`POST ${path}`] = handlers.at(-1); },
  };
  hc.mountRoutes(app, { limiter: () => {} });
  return found;
}

// ── Configuration ──

test("the check is off unless both the site key and the secret are set", () => {
  assert.equal(readHumanCheckConfig({}).enabled, false);
  assert.equal(readHumanCheckConfig({ TURNSTILE_SITE_KEY: "a" }).enabled, false);
  assert.equal(readHumanCheckConfig({ TURNSTILE_SECRET_KEY: "b" }).enabled, false);
  const c = readHumanCheckConfig(KEYS);
  assert.equal(c.enabled, true);
  assert.deepEqual(c.hostnames, ["www.sproutroute.app", "sproutroute.app"]);
  assert.equal(c.action, "plan");
  assert.equal(c.passTtlMs, 30 * 60_000);
  assert.equal(c.required, false);
});

test("hostnames, action, pass length and the required switch read from env", () => {
  const c = readHumanCheckConfig({ ...KEYS, TURNSTILE_HOSTNAMES: " a.test , b.test ", TURNSTILE_ACTION: "", HUMAN_PASS_MINUTES: "5", TURNSTILE_REQUIRED: "true" });
  assert.deepEqual(c.hostnames, ["a.test", "b.test"]);
  assert.equal(c.action, "");
  assert.equal(c.passTtlMs, 5 * 60_000);
  assert.equal(c.required, true);
});

// ── Siteverify ──

test("a valid token is sent to siteverify with the secret and the visitor's IP", async () => {
  const { hc, calls } = setup();
  const r = await hc.verifyToken("token-abc", "203.0.113.5");
  assert.deepEqual(r, { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(calls[0].init.method, "POST");
  const body = new URLSearchParams(calls[0].init.body);
  assert.equal(body.get("secret"), KEYS.TURNSTILE_SECRET_KEY);
  assert.equal(body.get("response"), "token-abc");
  assert.equal(body.get("remoteip"), "203.0.113.5");
});

test("a failed, foreign-hostname or wrong-action result is rejected", async () => {
  assert.deepEqual(await setup({ result: { success: false, "error-codes": ["timeout-or-duplicate"] } }).hc.verifyToken("t", "203.0.113.5"),
    { ok: false, reason: "timeout-or-duplicate" });
  assert.deepEqual(await setup({ result: { success: true, hostname: "evil.example", action: "plan" } }).hc.verifyToken("t", "203.0.113.5"),
    { ok: false, reason: "hostname-mismatch" });
  assert.deepEqual(await setup({ result: { success: true, hostname: "sproutroute.app", action: "login" } }).hc.verifyToken("t", "203.0.113.5"),
    { ok: false, reason: "action-mismatch" });
});

test("TURNSTILE_ACTION set to empty skips the action check (Cloudflare's test keys send none)", async () => {
  const { hc } = setup({ env: { ...KEYS, TURNSTILE_ACTION: "", TURNSTILE_HOSTNAMES: "example.com" }, result: { success: true, hostname: "example.com" } });
  assert.deepEqual(await hc.verifyToken("XXXX.DUMMY.TOKEN.XXXX", "203.0.113.5"), { ok: true });
});

test("an empty or oversized token is refused without calling siteverify", async () => {
  const { hc, calls } = setup();
  assert.deepEqual(await hc.verifyToken("", "203.0.113.5"), { ok: false, reason: "token-missing" });
  assert.deepEqual(await hc.verifyToken(123, "203.0.113.5"), { ok: false, reason: "token-missing" });
  assert.deepEqual(await hc.verifyToken("x".repeat(2049), "203.0.113.5"), { ok: false, reason: "token-too-long" });
  assert.equal(calls.length, 0);
});

test("siteverify being down or erroring is a failure, not a pass", async () => {
  const thrown = setup({ fetchFn: async () => { throw new Error("network"); } });
  assert.deepEqual(await thrown.hc.verifyToken("t", "203.0.113.5"), { ok: false, reason: "siteverify-unavailable" });
  const sv = siteverify({ success: true }, { ok: false });
  const broken = createHumanCheck({ config: readHumanCheckConfig(KEYS), fetchFn: sv.fetchFn, now: () => T0, logger: silent });
  assert.deepEqual(await broken.verifyToken("t", "203.0.113.5"), { ok: false, reason: "siteverify-unavailable" });
});

// ── The pass ──

test("a pass works for the IP it was issued to until it expires", () => {
  const { hc, clock } = setup();
  const pass = hc.issuePass("203.0.113.5");
  assert.equal(Date.parse(pass.expiresAt) - T0, 30 * 60_000);
  const cookie = `${HUMAN_PASS_COOKIE}=${pass.value}`;
  assert.equal(hc.hasPass(reqWithCookie(cookie)), true);
  assert.equal(hc.hasPass(reqWithCookie(`theme=dark; ${cookie}; other=1`)), true);
  assert.equal(hc.hasPass(reqWithCookie(cookie, "198.51.100.7")), false, "another network");
  clock.t += 30 * 60_000;
  assert.equal(hc.hasPass(reqWithCookie(cookie)), false, "expired");
});

test("a pass for an IPv6 visitor survives a new address inside the same /56", () => {
  const { hc } = setup();
  const pass = hc.issuePass("2001:db8:1:2::9");
  assert.equal(hc.hasPass(reqWithCookie(`${HUMAN_PASS_COOKIE}=${pass.value}`, "2001:db8:1:2:aaaa::1")), true);
});

test("a missing, malformed or edited pass is refused", () => {
  const { hc } = setup();
  const pass = hc.issuePass("203.0.113.5");
  const [v, exp, sig] = pass.value.split(".");
  assert.equal(hc.hasPass(reqWithCookie(null)), false);
  assert.equal(hc.hasPass(reqWithCookie(`${HUMAN_PASS_COOKIE}=nonsense`)), false);
  assert.equal(hc.hasPass(reqWithCookie(`${HUMAN_PASS_COOKIE}=${v}.${Number(exp) + 3_600_000}.${sig}`)), false, "later expiry");
  assert.equal(hc.hasPass(reqWithCookie(`${HUMAN_PASS_COOKIE}=${v}.${exp}.${sig.slice(0, -2)}AA`)), false, "changed signature");
});

test("a pass signed with another secret is refused", () => {
  const a = setup().hc;
  const b = setup({ env: { ...KEYS, TURNSTILE_SECRET_KEY: "another-secret" } }).hc;
  const pass = a.issuePass("203.0.113.5");
  assert.equal(b.hasPass(reqWithCookie(`${HUMAN_PASS_COOKIE}=${pass.value}`)), false);
});

test("with the check off, nobody holds a pass", () => {
  const { hc } = setup({ env: {} });
  assert.equal(hc.enabled, false);
  assert.equal(hc.hasPass(reqWithCookie(`${HUMAN_PASS_COOKIE}=anything`)), false);
});

// ── Routes ──

test("GET config tells the page whether to run the check and with which site key", () => {
  const on = mockRes();
  routes(setup().hc)["GET /api/v1/human/config"]({}, on);
  assert.deepEqual(on.body, { enabled: true, required: false, siteKey: KEYS.TURNSTILE_SITE_KEY });
  assert.equal(on.headers["cache-control"], "no-store");
  const off = mockRes();
  routes(setup({ env: {} }).hc)["GET /api/v1/human/config"]({}, off);
  assert.deepEqual(off.body, { enabled: false, required: false, siteKey: null });
});

test("POST verify with a good token sets an HttpOnly, Strict, /api-only pass cookie", async () => {
  const { hc } = setup();
  const res = mockRes();
  await routes(hc)["POST /api/v1/human/verify"]({ ip: "203.0.113.5", body: { token: "good" }, headers: {}, reqId: "r1" }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(Date.parse(res.body.expiresAt) - T0, 30 * 60_000);
  const setCookie = res.headers["set-cookie"];
  assert.match(setCookie, new RegExp(`^${HUMAN_PASS_COOKIE}=v1\\.`));
  assert.match(setCookie, /; Path=\/api/);
  assert.match(setCookie, /; Max-Age=1800/);
  assert.match(setCookie, /; HttpOnly/);
  assert.match(setCookie, /; SameSite=Strict/);
  assert.doesNotMatch(setCookie, /; Secure/, "not over plain http in development");
  assert.equal(hc.hasPass(reqWithCookie(cookieFrom(setCookie))), true);
});

test("the pass cookie is Secure in production", async () => {
  const { hc } = setup({ env: { ...KEYS, NODE_ENV: "production" } });
  const res = mockRes();
  await routes(hc)["POST /api/v1/human/verify"]({ ip: "203.0.113.5", body: { token: "good" }, headers: {}, reqId: "r1" }, res);
  assert.match(res.headers["set-cookie"], /; Secure/);
});

test("POST verify with a bad token answers 403 HUMAN_CHECK_FAILED and sets nothing", async () => {
  const { hc } = setup({ result: { success: false, "error-codes": ["invalid-input-response"] } });
  const res = mockRes();
  await routes(hc)["POST /api/v1/human/verify"]({ ip: "203.0.113.5", body: { token: "bad" }, headers: {}, reqId: "r1" }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "HUMAN_CHECK_FAILED");
  assert.equal(res.body.requestId, "r1");
  assert.equal(res.headers["set-cookie"], undefined);
});

test("POST verify while the check is off answers 404", async () => {
  const res = mockRes();
  await routes(setup({ env: {} }).hc)["POST /api/v1/human/verify"]({ ip: "203.0.113.5", body: { token: "x" }, headers: {}, reqId: "r1" }, res);
  assert.equal(res.statusCode, 404);
});
