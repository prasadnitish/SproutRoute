import { expect, test } from "@playwright/test";
import { mockAllApis, goToResults } from "../fixtures/mock-api";

test("reload offers explicit resume, retains packing, and does not regenerate", async ({ page }) => {
  await mockAllApis(page);
  await goToResults(page);
  await expect(page.getByRole("button", { name: "Save trip", exact: true })).toHaveCSS("background-color", "rgb(15, 107, 64)");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Describe your family trip" })).toBeVisible();
  let generation = 0;
  page.on("request", req => { if (/\/api\/v1\/trip\/(parse-input|stream)/.test(req.url())) generation++; });
  await page.getByRole("button", { name: "Resume trip" }).click();
  await expect(page.getByRole("heading", { name: /Maui, Hawaii/i }).first()).toBeVisible();
  await page.getByRole("tab", { name: /Pack/ }).click();
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  expect(generation).toBe(0);
});

test("account profile persists only for its signed-in owner", async ({ page }) => {
  const user = { id: "48ff35f8-0292-42bf-b680-40b9b83f8212", email: "family@example.test", identities: [], aud: "authenticated", role: "authenticated" };
  await page.route("**/api/v1/social-save/config", r => r.fulfill({ json: { url: "http://localhost:4173", key: "fixture-key" } }));
  await page.route("**/rest/v1/account_trips**", r => r.fulfill({ json: [] }));
  await page.route("**/auth/v1/logout**", r => r.fulfill({ status: 204 }));
  await page.route("**/api/v1/profile/me", r => r.fulfill({ json: { profile: { profileSummary: "Owner private family profile" } } }));
  await page.addInitScript(user => {
    if (sessionStorage.fixtureStarted) return;
    sessionStorage.fixtureStarted = "1";
    localStorage.setItem("sb-localhost-auth-token", JSON.stringify({ access_token: "fixture", refresh_token: "fixture", expires_at: Date.now()/1000+3600, user }));
  }, user);
  await page.goto("/account");
  await page.getByRole("button", { name: "Load account profile" }).click();
  await page.getByRole("button", { name: "Keep profile on this device" }).click();
  await expect(page.getByRole("status")).toContainText("saved on this device");
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Edit profile" })).toBeVisible();
  await page.getByRole("button", { name: "My account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Import profile" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit profile" })).toHaveCount(0);
});

test("a second signed-in user sees only their own trip and profile on reload", async ({ page }) => {
  const owner = "22222222-2222-4222-8222-222222222222";
  const previous = "11111111-1111-4111-8111-111111111111";
  await page.route("**/api/v1/social-save/config", r => r.fulfill({ json: { url: "http://localhost:4173", key: "fixture-key" } }));
  await page.addInitScript(({ owner, previous }) => {
    const snapshot = (destination: string) => JSON.stringify({
      trip: { destination }, parsed: { destination }, tripPlan: { dailyItinerary: [] }, _complete: true,
    });
    localStorage.setItem("sproutroute_trip:" + previous, snapshot("Berlin"));
    localStorage.setItem("sprout:profile:" + previous, JSON.stringify({ profileSummary: "Private" }));
    localStorage.setItem("sproutroute_trip:" + owner, snapshot("Seattle"));
    localStorage.setItem("sb-localhost-auth-token", JSON.stringify({
      access_token: "fixture", refresh_token: "fixture", expires_at: Date.now()/1000 + 3600,
      user: { id: owner, email: "other@example.test", identities: [], role: "authenticated", aud: "authenticated" },
    }));
  }, { owner, previous });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Last trip on this device" })).toContainText("Seattle");
  await expect(page.getByText("Berlin")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Import profile" })).toBeVisible();
});

test("expired or malformed stored snapshots offer no resume action", async ({ page }) => {
  await mockAllApis(page);
  await page.goto("/");
  for (const value of [
    { value: { trip: { destination: "Expired" }, tripPlan: {} }, __expiresAt: Date.now() - 100 },
    { trip: { destination: { malformed: true } }, tripPlan: "broken" },
  ]) {
    await page.evaluate(snapshot => localStorage.setItem("sproutroute_trip", JSON.stringify(snapshot)), value);
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Describe your family trip" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Resume trip" })).toHaveCount(0);
  }
});

for (const delayed of [false, true]) {
  test(`account change clears a ${delayed ? "pending" : "visible"} cloud itinerary`, async ({ page, context }) => {
    await mockAllApis(page);
    const owner = "11111111-1111-4111-8111-111111111111";
    const tripId = "33333333-3333-4333-8333-333333333333";
    const makeSession = (id: string) => ({
      access_token: "fixture", refresh_token: "fixture", expires_at: Date.now() / 1000 + 3600,
      user: { id, email: id + "@example.test", identities: [], aud: "authenticated", role: "authenticated" },
    });
    await page.addInitScript(session => {
      if (!sessionStorage.fixtureStarted) {
        localStorage.setItem("sb-localhost-auth-token", JSON.stringify(session));
        sessionStorage.fixtureStarted = "1";
      }
    }, makeSession(owner));
    await context.route("**/api/v1/social-save/config", r => r.fulfill({ json: { url: "http://localhost:4173", key: "fixture-key" } }));
    let release: () => void = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    let received: () => void = () => {};
    const requested = new Promise<void>(resolve => { received = resolve; });
    const destination = "Private mountain cabin";
    const data = { trip: { destination, startDate: "2027-01-01", endDate: "2027-01-01" }, parsed: { destination }, scheduledItinerary: [], tripPlan: { dailyItinerary: [] } };
    await page.route("**/rest/v1/account_trips**", async route => {
      if (!route.request().headers().accept?.includes("vnd.pgrst.object")) return route.fulfill({ json: [] });
      received();
      if (delayed) await held;
      await route.fulfill({ json: { id: tripId, snapshot: { tripData: data } } }).catch(() => {});
    });
    await page.goto("/account?trip=" + tripId);
    await requested;
    if (!delayed) await expect(page.getByRole("heading", { name: destination })).toBeVisible();
    const sibling = await context.newPage();
    await sibling.goto("/?noSplash=1");
    await sibling.evaluate(next => {
      const key = "sb-localhost-auth-token";
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      const channel = new BroadcastChannel(key);
      channel.postMessage({ event: next ? "SIGNED_IN" : "SIGNED_OUT", session: next });
      channel.close();
    }, delayed ? makeSession("22222222-2222-4222-8222-222222222222") : null);
    release();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("textbox", { name: "Describe your family trip" })).toBeVisible();
    await expect(page.getByText(destination)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Resume trip" })).toHaveCount(0);
  });
}
