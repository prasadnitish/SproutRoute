import { test, expect } from "@playwright/test";
import { mockAllApis, goToResults } from "../fixtures/mock-api";

test.describe("V3 Audit P0/P1 Regressions", () => {
  test("WEB-A11Y-01 & WEB-A11Y-02: Results tabs have tablist/tab roles and ActivityDetailPanel closes on Escape", async ({ page }) => {
    await mockAllApis(page);
    await goToResults(page);

    const tablist = page.locator('[role="tablist"]').first();
    await expect(tablist).toBeVisible();
    await expect(tablist.locator('[role="tab"]')).toHaveCount(3);

    // Open ActivityDetailPanel and dismiss via Escape
    await page.getByText("Road to Hana").first().click();
    const detailDialog = page.locator('[role="dialog"]').first();
    await expect(detailDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detailDialog).toBeHidden();
  });

  test("WEB-A11Y-03: ProfileImportModal closes on Escape", async ({ page }) => {
    await mockAllApis(page);
    await page.goto("/");
    await page.getByRole("button", { name: /import profile/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("WEB-BUG-04: Phone 390px header does not collide brand mark with Save trip button", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAllApis(page);
    await goToResults(page);

    const brandBox = await page.getByRole("button", { name: /sproutroute home/i }).boundingBox();
    const accountBox = await page.getByRole("button", { name: /save trip|save|my account/i }).first().boundingBox();
    expect(brandBox).not.toBeNull();
    expect(accountBox).not.toBeNull();
    expect(brandBox!.x + brandBox!.width).toBeLessThanOrEqual(accountBox!.x + 1);
  });

  test("WEB-BUG-01: Reopening a saved account trip does not stall LoadingBanner or Safety tab", async ({ page }) => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const tripId = "22222222-2222-4222-8222-222222222222";
    await page.addInitScript(({ uid }) => {
      localStorage.setItem("sproutroute.aiConsent.acceptedVersion", "1");
      localStorage.setItem("sb-fixture-auth-token", JSON.stringify({
        access_token: "fake-jwt",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: "fake-refresh",
        user: { id: uid, email: "parent@example.test", is_anonymous: false, identities: [{ provider: "email" }] },
      }));
    }, { uid: userId });

    await page.route("**/api/v1/social-save/config", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: "https://fixture.supabase.co", key: "anon-key" }) }),
    );
    await page.route("https://fixture.supabase.co/auth/v1/user", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: userId, email: "parent@example.test", is_anonymous: false, identities: [{ provider: "email" }] }) }),
    );
    await page.route("https://fixture.supabase.co/rest/v1/account_trips*", (r) => {
      const accept = r.request().headers()["accept"] || "";
      const row = {
        id: tripId,
        destination: "Seattle, WA",
        start_date: "2026-12-12",
        end_date: "2026-12-13",
        snapshot: {
          schemaVersion: 1,
          tripData: {
            trip: { destination: "Seattle, WA", startDate: "2026-12-12", endDate: "2026-12-13", duration: 2 },
            weather: { forecast: [{ date: "2026-12-12", high: 48, low: 41, condition: "Rain" }] },
            tripPlan: { overview: "Rainy weekend", suggestedActivities: [], dailyItinerary: [] },
            scheduledItinerary: [],
            parsed: { destination: "Seattle, WA", startDate: "2026-12-12", endDate: "2026-12-13", adults: 2, childrenAges: [2] },
          },
        },
      };
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(accept.includes("vnd.pgrst.object") ? row : [row]) });
    });

    await page.goto("/account");
    await page.getByRole("button", { name: "Seattle, WA" }).first().click();
    await expect(page.getByText(/Building your trip plan/i)).toBeHidden();
    await page.getByRole("tab", { name: /safety/i }).click();
    await expect(page.getByText(/Gathering safety info/i)).toBeHidden();
  });
});
