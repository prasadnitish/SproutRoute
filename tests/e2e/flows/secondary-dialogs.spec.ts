import { test, expect } from "@playwright/test";
import { mockAllApis } from "../fixtures/mock-api";

for (const [trigger, heading] of [
  ["Import profile", "Import from AI"],
  ["AI data choices", "Before we plan"],
  ["My account", "SproutRoute account"],
]) {
  test(`${trigger} keeps focus inside and restores the opener`, async ({ page }) => {
    await mockAllApis(page);
    await page.route("**/api/v1/social-save/config", (route) =>
      route.fulfill({ json: { url: "https://fixture.supabase.co", key: "anon-key" } }));
    await page.route("https://fixture.supabase.co/**", (route) => route.abort());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?noSplash=1");
    const opener = page.getByRole("button", { name: trigger, exact: true });
    await opener.click();
    const sheet = page.getByRole("dialog", { name: heading });
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveCSS("border-top-color", "rgb(225, 232, 226)");
    expect(await sheet.evaluate((element) => element.matches(":modal"))).toBe(true);
    if (trigger === "My account") await expect(sheet.getByLabel("Email address")).toBeVisible();
    await page.keyboard.press("Tab");
    expect(await sheet.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
  });
}

test("profile import exposes recoverable clipboard and validation errors", async ({ page }) => {
  await mockAllApis(page);
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async () => { throw new Error("Denied"); } },
  }));
  await page.route("**/api/v1/profile/import/validate", (route) => route.fulfill({
    status: 503, json: { message: "Unavailable" },
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Import profile" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Copy prompt" }).click();
  await expect(sheet.getByRole("alert")).toContainText("copy");
  await sheet.getByRole("button", { name: "I have JSON ready" }).click();
  await sheet.getByRole("textbox", { name: "Travel profile JSON" }).fill("{}");
  await sheet.getByRole("button", { name: "Validate & import" }).click();
  await expect(sheet.getByRole("alert")).toContainText("try again");
  await expect(sheet.getByRole("textbox")).toHaveValue("{}");
});
