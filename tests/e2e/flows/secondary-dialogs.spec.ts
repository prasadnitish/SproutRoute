import { test, expect } from "@playwright/test";
import { mockAllApis } from "../fixtures/mock-api";

for (const [trigger, heading] of [
  ["Import profile", "Import from AI"],
  ["AI data choices", "Before we plan"],
  ["Sign in", "SproutRoute account"],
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
    if (trigger === "Sign in") await expect(sheet.getByLabel("Email address")).toBeVisible();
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

test("signed-out visitors see Sign in, with Google and Apple buttons above the email code", async ({ page }) => {
  await mockAllApis(page);
  await page.route("**/api/v1/social-save/config", (route) =>
    route.fulfill({ json: { url: "https://fixture.supabase.co", key: "anon-key", providers: ["google", "apple"] } }));
  await page.route("https://fixture.supabase.co/**", (route) => route.abort());
  await page.goto("/?noSplash=1");
  await expect(page.getByRole("button", { name: "My account" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "SproutRoute account" });
  const google = sheet.getByRole("button", { name: "Continue with Google" });
  const apple = sheet.getByRole("button", { name: "Continue with Apple" });
  await expect(google).toBeVisible();
  await expect(apple).toBeVisible();
  // Each button carries its company's logo, hidden from screen readers so the name stays the title.
  await expect(google.locator("svg[aria-hidden=true] path")).toHaveCount(4);
  await expect(apple.locator("svg[aria-hidden=true]")).toHaveCount(1);
  await expect(google).toHaveCSS("border-top-color", "rgb(116, 119, 117)");
  await expect(apple).toHaveCSS("border-top-color", "rgb(0, 0, 0)");
  const [googleBox, appleBox, email] = await Promise.all([
    google.boundingBox(), apple.boundingBox(), sheet.getByLabel("Email address").boundingBox(),
  ]);
  expect(googleBox!.height).toBe(appleBox!.height);
  expect(googleBox!.height).toBeGreaterThanOrEqual(44);
  expect(appleBox!.y).toBeLessThan(email!.y);
});
