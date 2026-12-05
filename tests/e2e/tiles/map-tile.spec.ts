import { test, expect } from "@playwright/test";
import { mockAllApis, goToResults, overrideSSE, buildSSEBody } from "../fixtures/mock-api";
import { MOCK_TRIP_PLAN } from "../fixtures/trip-data";

test.describe("MapTile", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllApis(page);
    await goToResults(page);
  });

  test("renders the premium day map", async ({ page }) => {
    await expect(page.getByRole("region", { name: /day map day 1 route/i })).toBeVisible();
    await expect(page.getByText(/estimated travel/i)).toBeVisible();
    await expect(page.locator("iframe").first()).toBeVisible();
  });

  test("map controls are opaque, shadow-free and thumb-sized at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const map = page.getByRole("region", { name: /day map day 1 route/i });
    await map.getByRole("button", { name: /expand day map/i }).click();
    const link = map.getByRole("link", { name: "Open map" });
    const size = await link.boundingBox();
    expect(size?.height).toBeGreaterThanOrEqual(44);
    for (const node of [link, map.getByText(/longest straight-line hop|estimated travel/i).first()]) {
      const style = await node.evaluate(el => {
        const css = getComputedStyle(el);
        return [css.backdropFilter, css.boxShadow];
      });
      expect(style).toEqual(["none", "none"]);
    }
  });

  test("iframe src contains mapped day coordinates", async ({ page }) => {
    const iframe = page.locator("iframe").first();
    const src = await iframe.getAttribute("src");
    expect(src).toContain("maps.google.com");
    expect(src).toContain("20.7984");
    expect(src).toContain("156.3319");
  });

  test("renders without crashing when lat/lon are null", async ({ page }) => {
    // Override SSE stream to return null coordinates
    await overrideSSE(page, {
      body: buildSSEBody({
        trip: { ...MOCK_TRIP_PLAN.trip, lat: null, lon: null },
      }),
    });
    await page.goto("/");
    await page.locator("textarea").fill("Beach vacation in Maui with kids age 4 and 8");
    await page.getByRole("button", { name: /plan it/i }).click();
    await page.getByRole("heading", { name: /Maui, Hawaii/i, level: 2 }).waitFor({ timeout: 15000 });
    await expect(page.locator("body")).not.toContainText("TypeError");
  });

  test("renders hostile destination text without executing markup", async ({ page }) => {
    const hostileDestination = `<img src=x onerror="window.__mapXss = true">Maui`;
    await overrideSSE(page, {
      body: buildSSEBody({
        trip: { ...MOCK_TRIP_PLAN.trip, destination: hostileDestination },
      }),
    });

    await page.goto("/");
    await page.locator("textarea").fill("Beach vacation in Maui with kids age 4 and 8");
    await page.getByRole("button", { name: /plan it/i }).click();
    await page.getByRole("region", { name: /day map day 1 route/i }).waitFor({ timeout: 15000 });

    await expect(page.locator("img[src='x']")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => Boolean((window as typeof window & { __mapXss?: boolean }).__mapXss)))
      .toBe(false);
  });
});

test("eight-day itinerary and map fit a narrow screen without page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAllApis(page);
  await overrideSSE(page, { body: buildSSEBody({
    scheduledItinerary: Array.from({ length: 8 }, (_, index) => ({
      ...MOCK_TRIP_PLAN.scheduledItinerary[0],
      day: `Day ${index + 1}`,
      date: `2026-04-${String(12 + index).padStart(2, "0")}`,
      routeDay: index + 1,
    })),
  }) });
  await goToResults(page);
  await expect(page.getByRole("tab", { name: /Sun, Apr 19/i })).toBeAttached();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("region", { name: /day map day 1 route/i })).toBeVisible();
});
