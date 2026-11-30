import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  billingMode,
  verifiedSubscriber,
  createSocialBilling,
  syncRevenueCat,
} from "../../src/backend/services/socialBilling.js";

const now = Date.parse("2026-11-01T00:00:00Z");
const premium = {
  product_identifier: "annual",
  expires_date: "2026-10-30T00:00:00Z",
  grace_period_expires_date: "2026-11-03T00:00:00Z",
};
const purchase = {
  store: "app_store",
  is_sandbox: true,
  refunded_at: null,
  unsubscribe_detected_at: "2026-10-29T00:00:00Z",
};
const snapshot = (sub = purchase) => ({
  request_date_ms: now,
  subscriber: { entitlements: { premium }, subscriptions: { annual: sub } },
});
test("cancelled family subscription retains grace access, refunds and other environments do not", () => {
  assert.equal(
    verifiedSubscriber(
      snapshot({ ...purchase, ownership_type: "FAMILY_SHARED" }),
      true,
    ).expires,
    "2026-11-03T00:00:00.000Z",
  );
  assert.equal(
    verifiedSubscriber(
      snapshot({ ...purchase, refunded_at: "2026-11-01" }),
      true,
    ).expires,
    null,
  );
  assert.equal(verifiedSubscriber(snapshot(), false).expires, null);
});
test("malformed response or failed provider read cannot erase entitlement", async () => {
  let writes = 0;
  await assert.rejects(
    syncRevenueCat(randomUUID(), {
      apiKey: "fixture",
      fetchFn: async () => ({ ok: true, json: async () => ({}) }),
      rpc: async () => writes++,
    }),
  );
  assert.equal(writes, 0);
});
test("billing disabled rejects compute before calling provider", async () => {
  const billing = createSocialBilling({ enabled: false, preview: false });
  let ran = false;
  await assert.rejects(
    billing.extract(
      randomUUID(),
      { source: "https://example.org" },
      randomUUID(),
      () => {
        ran = true;
      },
    ),
    { code: "EXTRACTION_UNAVAILABLE" },
  );
  assert.equal(ran, false);
});
test("no evidence and model failure release the allowance; ambiguous settlement is never refunded", async () => {
  const finishes = [];
  let unavailable = false;
  const billing = createSocialBilling({
    enabled: true,
    rpc: async (name, args) => {
      if (name === "billing_reserve")
        return { state: "reserved", token: randomUUID() };
      finishes.push(args);
      if (unavailable) throw new Error("settlement lost");
      return true;
    },
  });
  const run = (fn) =>
    billing.extract(
      randomUUID(),
      { source: "https://example.org" },
      randomUUID(),
      fn,
    );
  await run(async () => ({ status: "needs_evidence", candidates: [] }));
  await assert.rejects(
    run(async () => {
      throw new Error("provider down");
    }),
  );
  unavailable = true;
  await assert.rejects(
    run(async () => ({ status: "review", candidates: [{ name: "Park" }] })),
  );
  assert.deepEqual(
    finishes.map((x) => x.consume),
    [false, false, true],
  );
});
test("daily reconciliation visits all known customers and reports retryable failures", async () => {
  const { reconcileBilling } =
    await import("../../src/backend/services/socialBilling.js");
  const checked = [];
  const pages = [[{ user_id: "a" }, { user_id: "b" }], [{ user_id: "c" }], []];
  const summary = await reconcileBilling({
    list: async () => pages.shift(),
    sync: async (id) => {
      checked.push(id);
      if (id === "a") throw new Error("temporary");
    },
  });
  assert.deepEqual(checked, ["a", "b", "c"]);
  assert.deepEqual(summary, { processed: 3, failed: 1 });
});

test("settlement counts grounded facts and cached and fresh API output remain identical", async () => {
  const { prepareImport } = await import("../../src/backend/services/socialSave.js");
  const row = { name: "Park", evidence: "Park has shade.", tip: "shade", family: "shade" };
  const input = { source: "https://example.org", text: row.evidence };
  const run = () => prepareImport(input, { model: async () => ({ responseText: JSON.stringify({ candidates: [row] }) }) });
  let receipt;
  const billing = createSocialBilling({ enabled: true, rpc: async (name, args) => {
    if (name === "billing_reserve") return receipt ? { state: "cached", result: receipt } : { state: "reserved", token: randomUUID() };
    receipt = JSON.parse(JSON.stringify(args.output));
    return true;
  }});
  const owner = randomUUID(), request = randomUUID();
  const first = await billing.extract(owner, input, request, run);
  const retry = await billing.extract(owner, input, request, assert.fail);
  assert.equal(receipt.groundedFactCount, 2);
  assert.equal(JSON.stringify(first), JSON.stringify(retry));
  assert.ok(!JSON.stringify(first).includes("groundedFactCount"));
});

// ── Billing mode ──

const production = {
  RAILWAY_ENVIRONMENT_NAME: "production",
  RAILWAY_ENVIRONMENT_ID: "env-1",
  NODE_ENV: "production",
};
const staging = { ...production, RAILWAY_ENVIRONMENT_NAME: "staging", NODE_ENV: "production" };
const sandboxFlag = { V3_SOCIAL_BILLING_ENABLED: "true" };
const freeFlag = { V3_FREE_EXTRACTIONS_PRODUCTION: "true" };

test("billing mode selection matrix", () => {
  const cases = [
    ["local, no flags", {}, "off"],
    ["local with the sandbox flag", sandboxFlag, "full"],
    ["local with only the free-tier flag", freeFlag, "off"],
    ["staging, no flags", staging, "off"],
    ["staging with the sandbox flag", { ...staging, ...sandboxFlag }, "full"],
    ["staging with only the free-tier flag", { ...staging, ...freeFlag }, "off"],
    ["staging with both flags keeps today's full behaviour", { ...staging, ...sandboxFlag, ...freeFlag }, "full"],
    ["production, no flags", production, "off"],
    ["production with the sandbox flag is never full", { ...production, ...sandboxFlag }, "off"],
    ["production with the free-tier flag", { ...production, ...freeFlag }, "free"],
    ["production with both flags is free, never full", { ...production, ...sandboxFlag, ...freeFlag }, "free"],
    ["production with a non-exact value", { ...production, V3_FREE_EXTRACTIONS_PRODUCTION: "1" }, "off"],
    ["production with the flag set to false", { ...production, V3_FREE_EXTRACTIONS_PRODUCTION: "false" }, "off"],
    ["another Railway environment with the flag", { RAILWAY_ENVIRONMENT_NAME: "pr-12", RAILWAY_ENVIRONMENT_ID: "e", ...freeFlag }, "free"],
    ["another Railway environment with only the sandbox flag", { RAILWAY_ENVIRONMENT_NAME: "pr-12", RAILWAY_ENVIRONMENT_ID: "e", ...sandboxFlag }, "off"],
    ["NODE_ENV=production off Railway with the flag", { NODE_ENV: "production", ...freeFlag }, "free"],
  ];
  for (const [label, env, expected] of cases) assert.equal(billingMode(env), expected, label);
});

test("legacy enabled option still maps to full and off", () => {
  assert.equal(createSocialBilling({ enabled: true }).mode, "full");
  assert.equal(createSocialBilling({ enabled: false }).mode, "off");
  assert.equal(createSocialBilling({ mode: "free" }).mode, "free");
  assert.equal(createSocialBilling({ mode: "free" }).enabled, true);
  assert.equal(createSocialBilling({ mode: "off" }).enabled, false);
});

// An in-memory stand-in for billing_status, billing_reserve and billing_finish, with the same states.
function fakeBillingDatabase() {
  const rows = new Map();
  const calls = [];
  const used = () => [...rows.values()].filter((row) => row.charged).length;
  const pending = () => [...rows.values()].filter((row) => !row.result).length;
  const status = (args) => {
    const limit = args.free_limit;
    return {
      plan: "free",
      freeLimit: args.free_limit,
      premiumLimit: args.premium_limit,
      limit,
      used: used(),
      remaining: Math.max(0, limit - used() - pending()),
      resetsAt: "2026-12-01T00:00:00.000Z",
    };
  };
  return {
    calls,
    rows,
    async rpc(name, args) {
      calls.push({ name, args });
      if (name === "billing_status") return status(args);
      if (name === "billing_reserve") {
        const previous = rows.get(args.operation_id);
        if (previous && previous.input_hash !== args.fingerprint) return { state: "conflict" };
        if (previous?.result) return { state: "cached", result: previous.result };
        if (previous) return { state: "pending" };
        if (status(args).remaining <= 0) return { state: "limited" };
        const token = randomUUID();
        rows.set(args.operation_id, { input_hash: args.fingerprint, token, result: null, charged: false });
        return { state: "reserved", token };
      }
      if (name === "billing_finish") {
        const row = rows.get(args.operation_id);
        if (!row || row.token !== args.lease_token || row.result) return false;
        if (args.output === null) rows.delete(args.operation_id);
        else Object.assign(row, { result: args.output, charged: args.consume });
        return true;
      }
      throw new Error("unexpected rpc " + name);
    },
  };
}
const link = { source: "https://example.org/post" };
const found = async () => ({ status: "review", candidates: [{ name: "Park" }] });

test("free mode reports one limit and no purchase option, whatever the database says", async () => {
  const billing = createSocialBilling({
    mode: "free",
    rpc: async () => ({
      plan: "premium", freeLimit: 3, premiumLimit: 30, limit: 30, used: 1, remaining: 29, resetsAt: "2026-12-01T00:00:00.000Z",
    }),
  });
  const status = await billing.status(randomUUID());
  assert.deepEqual(status, {
    plan: "free", freeLimit: 3, premiumLimit: 3, limit: 3, used: 1, remaining: 29, resetsAt: "2026-12-01T00:00:00.000Z", purchasable: false,
  });
});

test("free mode sends the free limit as the premium limit to every database call", async () => {
  const db = fakeBillingDatabase();
  const billing = createSocialBilling({ mode: "free", env: { V3_FREE_EXTRACTIONS: "4", V3_PREMIUM_EXTRACTIONS: "30" }, rpc: db.rpc });
  const owner = randomUUID();
  await billing.status(owner);
  await billing.extract(owner, link, randomUUID(), found);
  const metered = db.calls.filter(({ name }) => name !== "billing_finish");
  assert.deepEqual(metered.map(({ name }) => name), ["billing_status", "billing_reserve"]);
  for (const { args } of metered) {
    assert.equal(args.free_limit, 4);
    assert.equal(args.premium_limit, 4);
  }
  assert.equal((await billing.status(owner)).limit, 4);
});

test("free mode defaults to three extractions", async () => {
  const db = fakeBillingDatabase();
  const billing = createSocialBilling({ mode: "free", env: {}, rpc: db.rpc });
  assert.equal((await billing.status(randomUUID())).limit, 3);
});

test("full mode keeps the two plans and marks them purchasable", async () => {
  const db = fakeBillingDatabase();
  const billing = createSocialBilling({ mode: "full", env: {}, rpc: db.rpc });
  const status = await billing.status(randomUUID());
  assert.equal(status.purchasable, true);
  assert.equal(status.freeLimit, 3);
  assert.equal(status.premiumLimit, 30);
});

test("free mode allows the free limit then answers EXTRACTION_LIMIT_REACHED without calling the model", async () => {
  const db = fakeBillingDatabase();
  const billing = createSocialBilling({ mode: "free", env: {}, rpc: db.rpc });
  const owner = randomUUID();
  for (let i = 0; i < 3; i++) await billing.extract(owner, link, randomUUID(), found);
  assert.deepEqual(await billing.status(owner).then(({ used, remaining }) => ({ used, remaining })), { used: 3, remaining: 0 });
  let ran = false;
  await assert.rejects(
    billing.extract(owner, link, randomUUID(), async () => { ran = true; return found(); }),
    { status: 429, code: "EXTRACTION_LIMIT_REACHED" },
  );
  assert.equal(ran, false);
});

test("free mode does not charge a retry of the same request ID", async () => {
  const db = fakeBillingDatabase();
  const billing = createSocialBilling({ mode: "free", env: {}, rpc: db.rpc });
  const owner = randomUUID();
  const requestId = randomUUID();
  const first = await billing.extract(owner, link, requestId, found);
  const retry = await billing.extract(owner, link, requestId, assert.fail);
  assert.deepEqual(retry, first);
  assert.equal((await billing.status(owner)).used, 1);
});

test("free mode does not consume the allowance for a failed model call or an empty result", async () => {
  const db = fakeBillingDatabase();
  const billing = createSocialBilling({ mode: "free", env: {}, rpc: db.rpc });
  const owner = randomUUID();
  await assert.rejects(billing.extract(owner, link, randomUUID(), async () => { throw new Error("provider down"); }));
  await billing.extract(owner, link, randomUUID(), async () => ({ status: "needs_evidence", candidates: [] }));
  assert.deepEqual(await billing.status(owner).then(({ used, remaining }) => ({ used, remaining })), { used: 0, remaining: 3 });
});

test("free mode answers a concurrent duplicate with EXTRACTION_IN_PROGRESS", async () => {
  const db = fakeBillingDatabase();
  const billing = createSocialBilling({ mode: "free", env: {}, rpc: db.rpc });
  const owner = randomUUID();
  const requestId = randomUUID();
  let release;
  const slow = billing.extract(owner, link, requestId, () => new Promise((resolve) => { release = () => resolve({ status: "review", candidates: [{ name: "Park" }] }); }));
  await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(billing.extract(owner, link, requestId, assert.fail), { status: 409, code: "EXTRACTION_IN_PROGRESS" });
  release();
  await slow;
});

test("free mode never reads RevenueCat settings and refresh skips the provider", async () => {
  const keys = ["REVENUECAT_SECRET_API_KEY", "REVENUECAT_WEBHOOK_AUTH"];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const realFetch = global.fetch;
  for (const key of keys) delete process.env[key];
  let fetched = 0;
  global.fetch = async () => { fetched++; throw new Error("network"); };
  try {
    let spied = 0;
    const billing = createSocialBilling({ mode: "free", env: {}, rpc: async () => ({}), sync: async () => { spied++; } });
    await billing.sync(randomUUID());
    assert.equal(fetched, 0);
    assert.equal(spied, 0, "an injected provider sync is ignored in free mode");
  } finally {
    global.fetch = realFetch;
    for (const key of keys) if (saved[key] !== undefined) process.env[key] = saved[key];
  }
});

test("off mode rejects extraction with 503 and the preview option stays unmetered", async () => {
  const off = createSocialBilling({ mode: "off", preview: false });
  await assert.rejects(off.extract(randomUUID(), link, randomUUID(), assert.fail), { status: 503, code: "EXTRACTION_UNAVAILABLE" });
  const preview = createSocialBilling({ mode: "off", preview: true });
  assert.equal((await preview.extract(randomUUID(), link, randomUUID(), async () => ({ ok: 1, candidates: [] }))).ok, 1);
});
