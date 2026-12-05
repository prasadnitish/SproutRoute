import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import { createApp } from "../../src/backend/server.js";
import { createHumanCheck, readHumanCheckConfig, HUMAN_PASS_COOKIE } from "../../src/backend/services/humanCheck.js";

// End to end through Express: the page's config call, the verify call that sets the pass, the meter refusing an
// AI route without it when TURNSTILE_REQUIRED is on, and the CSP letting the Turnstile script and frame load.
// Siteverify is replaced, so nothing leaves the machine and no AI route handler runs.

const KEYS = { TURNSTILE_SITE_KEY: "0x4AAAAAAAsite", TURNSTILE_SECRET_KEY: "0x4AAAAAAAsecret-for-tests", TURNSTILE_REQUIRED: "true" };
const silent = { info() {}, warn() {}, error() {} };

async function withApp(fn) {
  const humanCheck = createHumanCheck({
    config: readHumanCheckConfig(KEYS),
    fetchFn: async () => ({ ok: true, json: async () => ({ success: true, hostname: "www.sproutroute.app", action: "plan" }) }),
    logger: silent,
  });
  const server = http.createServer(createApp({ enableRequestLogging: false, humanCheck }));
  await new Promise((resolve) => server.listen(0, resolve));
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const post = (url, body, headers = {}) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("the page learns the site key, and an AI route refuses a request without a pass", async () => {
  await withApp(async (base) => {
    const config = await fetch(`${base}/api/v1/human/config`);
    assert.deepEqual(await config.json(), { enabled: true, required: true, siteKey: KEYS.TURNSTILE_SITE_KEY });

    const refused = await post(`${base}/api/v1/trip/parse-input`, { text: "beach weekend" });
    assert.equal(refused.status, 403);
    assert.equal((await refused.json()).code, "HUMAN_CHECK_REQUIRED");
  });
});

test("verify sets a pass cookie that the meter accepts", async () => {
  await withApp(async (base) => {
    const verified = await post(`${base}/api/v1/human/verify`, { token: "token-from-widget" });
    assert.equal(verified.status, 200);
    const setCookie = verified.headers.get("set-cookie");
    assert.match(setCookie, new RegExp(`^${HUMAN_PASS_COOKIE}=`));
    const cookie = setCookie.split(";")[0];

    // An empty body gets past the meter and is then refused by the handler with 422, before any AI call.
    const answered = await post(`${base}/api/v1/trip/parse-input`, {}, { cookie });
    assert.equal(answered.status, 422, "the pass got past the human check");
  });
});

test("the CSP allows the Turnstile script and frame", async () => {
  await withApp(async (base) => {
    const csp = (await fetch(`${base}/api/health`)).headers.get("content-security-policy");
    assert.match(csp, /script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    assert.match(csp, /frame-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  });
});
