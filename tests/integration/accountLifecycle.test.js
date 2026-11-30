import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../../src/backend/server.js";

const issuedAt = Math.floor(Date.now() / 1000);

function token(id, method = "otp", age = 0, extra = {}) {
  const payload = {
    sub: id,
    amr: [{ method, timestamp: issuedAt - age }],
    ...extra,
  };
  return (
    "header." +
    Buffer.from(JSON.stringify(payload)).toString("base64url") +
    ".signature"
  );
}
async function setup(t, overrides = {}) {
  const calls = [];
  const verified = new Map(
    ["destination", "source"].map((id) => [
      token(id),
      { id, identities: [{ provider: "email" }] },
    ]),
  );
  const pass = (_req, _res, next) => next();
  const app = createApp({
    enableRequestLogging: false,
    socialSave: {
      limiter: pass,
      authenticate: (req, _res, next) => {
        req.user = { id: "destination" };
        next();
      },
      accountLifecycle: {
        verify: async (jwt) => verified.get(jwt),
        finish: async (...args) => calls.push(args),
        ...overrides,
      },
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return {
    calls,
    verified,
    send: (path, body, jwt = token("destination")) =>
      fetch(
        "http://127.0.0.1:" +
          server.address().port +
          "/api/v1/social-save/account" +
          path,
        {
          method: path ? "POST" : "DELETE",
          headers: {
            authorization: "Bearer " + jwt,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        },
      ),
  };
}
test("deletion accepts a recently verified email without Apple credentials", async (t) => {
  const { calls, send } = await setup(t);
  assert.equal((await send("", { manualAppleRevocation: false })).status, 200);
  assert.deepEqual(calls, [["destination", null, null]]);
});
test("merge requires confirmation, a distinct verified source and two recent first-party sessions", async (t) => {
  const { calls, send, verified } = await setup(t);
  const body = { sourceAccessToken: token("source"), confirm: true };
  assert.equal((await send("/merge", { ...body, confirm: false })).status, 422);
  assert.equal(
    (await send("/merge", { ...body, sourceAccessToken: "unknown" })).status,
    403,
  );
  assert.equal(
    (await send("/merge", { ...body, sourceAccessToken: token("destination") }))
      .status,
    409,
  );
  for (const jwt of [
    token("source", "oauth", 320),
    token("source", "otp", 0, { client_id: "connector" }),
    token("source", "token_refresh"),
  ]) {
    verified.set(jwt, { id: "source", identities: [] });
    assert.equal(
      (await send("/merge", { ...body, sourceAccessToken: jwt })).status,
      403,
    );
  }
  assert.equal(
    (await send("/merge", body, token("destination", "otp", 450))).status,
    403,
  );
  assert.equal(calls.length, 0);
  assert.equal((await send("/merge", body)).status, 200);
  assert.deepEqual(calls, [["source", "destination", null]]);
});
test("Apple-linked deletion checks subject and revocation before deleting", async (t) => {
  const apple = {
    id: "destination",
    identities: [
      { provider: "apple", identity_data: { sub: "apple-subject" } },
    ],
  };
  const attempts = [];
  const { calls, send, verified } = await setup(t, {
    revokeApple: async (body, sub) => {
      attempts.push([body.appleAuthorizationCode, sub]);
      if (body.appleAuthorizationCode === "fail") throw Error("sensitive");
    },
  });
  verified.set(token("destination"), apple);
  assert.equal((await send("", {})).status, 403);
  assert.equal(
    (await send("", { appleAuthorizationCode: "fail", appleClientId: "app" }))
      .status,
    503,
  );
  assert.equal(calls.length, 0);
  assert.equal(
    (await send("", { appleAuthorizationCode: "good", appleClientId: "app" }))
      .status,
    200,
  );
  assert.deepEqual(attempts, [
    ["fail", "apple-subject"],
    ["good", "apple-subject"],
  ]);
  assert.deepEqual(calls, [["destination", null, "apple-subject"]]);
});

test("users can explicitly choose manual Apple revocation when credentials are unavailable", async (t) => {
  const { calls, verified, send } = await setup(t, {
    revokeApple: () => assert.fail("no Apple code available"),
  });
  verified.set(token("destination"), {
    id: "destination",
    identities: [{ provider: "apple", identity_data: { sub: "apple-id" } }],
  });
  const response = await send("", { manualAppleRevocation: true });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    manualAppleRevocation: true,
  });
  assert.deepEqual(calls, [["destination", null, "apple-id"]]);
});

// Password proof is accepted for deletion only (the App Review demo account).
const demo = "appreview@sproutroute.app";
const withPassword = (verified, jwt, user = { id: "destination", email: demo, identities: [{ provider: "email" }] }) =>
  verified.set(jwt, user);
const allow = (value) => ({ passwordProofEmails: () => value });
test("deletion accepts a fresh password sign-in", async (t) => {
  const { calls, send, verified } = await setup(t, allow(demo));
  const jwt = token("destination", "password");
  withPassword(verified, jwt);
  assert.equal((await send("", {}, jwt)).status, 200);
  assert.deepEqual(calls, [["destination", null, null]]);
});
test("deletion rejects a stale password sign-in", async (t) => {
  const { calls, send, verified } = await setup(t, allow(demo));
  const jwt = token("destination", "password", 301);
  withPassword(verified, jwt);
  assert.equal((await send("", {}, jwt)).status, 403);
  assert.equal(calls.length, 0);
});
test("deletion rejects a refreshed password token, an anonymous user and an unknown token", async (t) => {
  const { calls, send, verified } = await setup(t, allow(demo));
  const refreshed = token("destination", "password", 400);
  withPassword(verified, refreshed);
  const anonymous = token("destination", "password", 0, { is_anonymous: true });
  withPassword(verified, anonymous, { id: "destination", is_anonymous: true, identities: [] });
  const connector = token("destination", "password", 0, { client_id: "mcp" });
  withPassword(verified, connector);
  for (const jwt of [refreshed, anonymous, connector, token("destination", "password", 0, { sub: "other" })])
    assert.equal((await send("", {}, jwt)).status, 403);
  assert.equal((await send("", {}, "not-a-token")).status, 403);
  assert.equal(calls.length, 0);
});
test("merge still rejects password proof on either side", async (t) => {
  const { calls, send, verified } = await setup(t, allow(demo));
  const password = token("destination", "password");
  withPassword(verified, password);
  const sourcePassword = token("source", "password");
  withPassword(verified, sourcePassword, { id: "source", identities: [{ provider: "email" }] });
  assert.equal((await send("/merge", { sourceAccessToken: token("source"), confirm: true }, password)).status, 403);
  assert.equal((await send("/merge", { sourceAccessToken: sourcePassword, confirm: true })).status, 403);
  assert.equal(calls.length, 0);
});
test("a password sign-in does not skip Apple revocation for an Apple-linked account", async (t) => {
  const { calls, send, verified } = await setup(t, allow(demo));
  const jwt = token("destination", "password");
  withPassword(verified, jwt, { id: "destination", identities: [{ provider: "apple", id: "a", identity_data: { sub: "s" } }] });
  assert.equal((await send("", {}, jwt)).status, 403);
  assert.equal(calls.length, 0);
});

test("password proof needs an allowlisted email, and an unset or empty list refuses everyone", async (t) => {
  const jwt = token("destination", "password");
  for (const list of [undefined, "", " , ", "someone@else.org"]) {
    const { calls, send, verified } = await setup(t, allow(list));
    withPassword(verified, jwt);
    assert.equal((await send("", {}, jwt)).status, 403, String(list));
    assert.equal(calls.length, 0);
  }
});
test("the allowlist ignores case and spaces, and matches the whole address", async (t) => {
  const jwt = token("destination", "password");
  const { calls, send, verified } = await setup(t, allow("  other@x.org , AppReview@SproutRoute.app "));
  withPassword(verified, jwt, { id: "destination", email: " APPREVIEW@sproutroute.app", identities: [{ provider: "email" }] });
  assert.equal((await send("", {}, jwt)).status, 200);
  assert.equal(calls.length, 1);
  withPassword(verified, jwt, { id: "destination", email: "xappreview@sproutroute.app", identities: [{ provider: "email" }] });
  assert.equal((await send("", {}, jwt)).status, 403);
});
test("password proof is refused when the verified user has no email, even if user_metadata claims one", async (t) => {
  const jwt = token("destination", "password", 0, { email: demo, user_metadata: { email: demo } });
  const { calls, send, verified } = await setup(t, allow(demo));
  withPassword(verified, jwt, { id: "destination", user_metadata: { email: demo }, identities: [{ provider: "email" }] });
  assert.equal((await send("", {}, jwt)).status, 403);
  assert.equal(calls.length, 0);
});
test("code, link and social proof do not depend on the allowlist", async (t) => {
  for (const list of [undefined, demo]) {
    const { send, verified } = await setup(t, allow(list));
    for (const method of ["otp", "oauth", "magiclink"]) {
      const jwt = token("destination", method);
      withPassword(verified, jwt, { id: "destination", email: "parent@example.org", identities: [{ provider: "email" }] });
      assert.equal((await send("", {}, jwt)).status, 200, method);
    }
  }
});
