import { expect, test } from "@playwright/test";
import { mockAllApis, goToResults } from "../fixtures/mock-api";

const prompt = "Beach vacation in Maui with kids age 4 and 8";

for (const scenario of ["identical", "changed", "expired", "safety unavailable"]) {
  test(`typed repeat trip handles ${scenario} input or result`, async ({ page }) => {
    await mockAllApis(page);
    if (scenario === "safety unavailable") {
      await page.route("**/api/safety/travel-tips", route => route.fulfill({ status: 400, json: {} }));
    }
    let parses = 0;
    page.on("request", req => { if (req.url().endsWith("/trip/parse-input")) parses++; });
    await goToResults(page);
    const stored = () => page.evaluate(() => {
      const json = JSON.parse(localStorage.getItem("sproutroute_trip") || "{}");
      return json.value || json;
    });
    await expect.poll(async () => {
      const trip = await stored();
      return !!(trip._complete && trip.packingList && trip.carSeatData && (scenario === "safety unavailable" || trip.safetyData));
    }).toBe(true);
    const id = (await stored())._accountTripId;
    await page.getByRole("button", { name: "Back to input" }).click();
    if (scenario === "expired") await page.clock.setFixedTime(new Date(Date.now() + 11 * 60_000));
    await page.locator("textarea").fill(scenario === "changed" ? prompt + " and gardens" : prompt);
    await page.getByRole("button", { name: /plan it/i }).click();
    await expect(page.getByRole("heading", { name: /Maui, Hawaii/i, level: 2 })).toBeVisible();
    expect(parses).toBe(scenario === "identical" ? 1 : 2);
    if (scenario === "identical") {
      expect(await page.evaluate(() => history.state.tripId)).toBe(id);
      await page.getByRole("tab", { name: /Safety/ }).click();
      await page.getByRole("button", { name: "Share trip summary" }).click();
      await expect(page.getByRole("button", { name: "Create trip link" })).toBeEnabled();
    }
  });
}
