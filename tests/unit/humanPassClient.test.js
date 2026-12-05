import test from "node:test";
import assert from "node:assert/strict";
import { createHumanPassClient, isMeteredPath } from "../../src/frontend/src/services/humanPass.js";

const T0 = Date.parse("2026-11-27T18:00:00Z");

function fakeServer({ config = { enabled: true, siteKey: "site-key" }, verifyStatus = 200 } = {}) {
  const calls = [];
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.endsWith("/api/v1/human/config")) return { ok: true, json: async () => config };
    if (url.endsWith("/api/v1/human/verify")) {
      return {
        ok: verifyStatus === 200,
        status: verifyStatus,
        json: async () => (verifyStatus === 200 ? { ok: true, expiresAt: new Date(T0 + 30 * 60_000).toISOString() } : { code: "HUMAN_CHECK_FAILED" }),
      };
    }
    throw new Error(`unexpected ${url}`);
  };
  return { fetchFn, calls };
}

function client({ server = fakeServer(), solve, clock = { t: T0 } } = {}) {
  const solved = [];
  const c = createHumanPassClient({
    base: "",
    fetchFn: server.fetchFn,
    solve: solve ?? (async (siteKey) => { solved.push(siteKey); return "widget-token"; }),
    now: () => clock.t,
  });
  return { c, server, solved, clock };
}

test("only the AI routes the server meters need a pass", () => {
  for (const p of ["/api/trip-plan", "/api/safety/travel-tips", "/api/v1/trip/plan", "/api/v1/trip/bundle", "/api/v1/trip/stream",
    "/api/v1/trip/replan", "/api/v1/trip/packing", "/api/v1/trip/parse-input", "/api/v1/places/enrich"]) {
    assert.equal(isMeteredPath(p), true, p);
  }
  for (const p of ["/api/health", "/api/v1/trip/resolve", "/api/v1/places/photo", "/api/v1/trip/shares", "/api/generate", "/api/v1/trip/plans"]) {
    assert.equal(isMeteredPath(p), false, p);
  }
});

test("with the check off, nothing is solved and the config is not asked again for 10 minutes", async () => {
  const { c, server, solved, clock } = client({ server: fakeServer({ config: { enabled: false, siteKey: null } }) });
  await c.ensure();
  await c.ensure();
  assert.equal(solved.length, 0);
  assert.equal(server.calls.length, 1);
  clock.t += 10 * 60_000;
  await c.ensure();
  assert.equal(server.calls.length, 2);
});

test("with the check on, one challenge is solved and its token is sent to verify with cookies included", async () => {
  const { c, server, solved } = client();
  await c.ensure();
  assert.deepEqual(solved, ["site-key"]);
  const verify = server.calls.find((call) => call.url.endsWith("/api/v1/human/verify"));
  assert.equal(verify.init.method, "POST");
  assert.equal(verify.init.credentials, "include");
  assert.deepEqual(JSON.parse(verify.init.body), { token: "widget-token" });
});

test("requests made at the same time share one challenge, and later ones reuse the pass until a minute before it ends", async () => {
  const { c, solved, clock } = client();
  await Promise.all([c.ensure(), c.ensure(), c.ensure()]);
  assert.equal(solved.length, 1);
  clock.t += 28 * 60_000;
  await c.ensure();
  assert.equal(solved.length, 1);
  clock.t += 60_000;
  await c.ensure();
  assert.equal(solved.length, 2);
});

test("clear() forces a new challenge (the server refused the pass, for example after a network change)", async () => {
  const { c, solved } = client();
  await c.ensure();
  c.clear();
  await c.ensure();
  assert.equal(solved.length, 2);
});

test("a challenge that fails never throws; the request goes ahead and the check is retried after a minute", async () => {
  let attempts = 0;
  const { c, server, clock } = client({ solve: async () => { attempts += 1; throw new Error("turnstile-error"); } });
  await c.ensure();
  await c.ensure();
  assert.equal(attempts, 1);
  assert.equal(server.calls.filter((call) => call.url.endsWith("/verify")).length, 0);
  clock.t += 60_000;
  await c.ensure();
  assert.equal(attempts, 2);
});

test("a refused token gives no pass and does not throw", async () => {
  const { c, solved, clock } = client({ server: fakeServer({ verifyStatus: 403 }) });
  await c.ensure();
  clock.t += 60_000;
  await c.ensure();
  assert.equal(solved.length, 2);
});

test("optional verification runs once alongside planning, and a required retry joins it", { timeout: 1500 }, async () => {
  const server = fakeServer({ config: { enabled: true, required: false, siteKey: "site-key" } });
  let complete;
  let attempts = 0;
  const { c } = client({ server, solve: () => {
    attempts++;
    return new Promise(resolve => { complete = resolve; });
  } });
  await Promise.all([c.ensure(), c.ensure()]);
  assert.equal(attempts, 1);
  let done = false;
  const required = c.ensure({ required: true }).then(() => { done = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false);
  complete("widget-token");
  await required;
  await c.ensure();
  assert.equal(attempts, 1);
  assert.equal(server.calls.filter(call => call.url.endsWith("/verify")).length, 1);
});

test("the widget lets Turnstile retry twice, then fails, and says when a click is needed", async () => {
  const { turnstileOptions } = await import("../../src/frontend/src/services/humanPass.js");
  const events = [];
  const options = turnstileOptions("site-key", {
    resolve: (token) => events.push(["token", token]),
    reject: (err) => events.push(["fail", err.message]),
    prompt: (visible) => events.push(["prompt", visible]),
  });
  assert.equal(options.sitekey, "site-key");
  assert.equal(options.appearance, "interaction-only");
  options["before-interactive-callback"]();
  options["after-interactive-callback"]();
  assert.equal(options["error-callback"]("600010"), false);
  assert.equal(options["error-callback"]("600010"), false);
  assert.equal(options["error-callback"]("600010"), true);
  options.callback("tok");
  assert.deepEqual(events, [["prompt", true], ["prompt", false], ["fail", "turnstile-error"], ["token", "tok"]]);
  const unsupported = [];
  turnstileOptions("k", { resolve() {}, reject: (e) => unsupported.push(e.message), prompt() {} })["unsupported-callback"]();
  assert.deepEqual(unsupported, ["turnstile-unsupported"]);
});
