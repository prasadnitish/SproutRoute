import { test, expect } from "@playwright/test";
import { mockAllApis } from "../fixtures/mock-api";

test("the reduced-motion launch intro contains focus and restores it after replay", async ({ page }) => {
  await mockAllApis(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?noSplash=1");
  const replay = page.getByRole("button", { name: "Replay intro" });
  await replay.click();
  const intro = page.getByRole("dialog", { name: "SproutRoute intro" });
  await expect(intro).toBeVisible();
  await expect(intro.locator("video")).toHaveCount(0);
  await expect(intro.getByRole("button", { name: /skip intro/i })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(intro).toHaveCount(0);
  await expect(replay).toBeFocused();
  expect(await page.evaluate(() => sessionStorage.getItem("sr:splashSeen"))).toBe("1");
});
