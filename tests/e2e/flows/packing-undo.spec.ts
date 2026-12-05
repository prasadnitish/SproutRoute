import { test, expect } from "@playwright/test";
import { mockAllApis, goToResults } from "../fixtures/mock-api";

test("packing updates can be undone and stay scoped to the original trip", async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost:4173\/)/, route => route.abort());
  await page.route("**/api/v1/telemetry/**", route => route.fulfill({status: 204}));
  await mockAllApis(page);
  await goToResults(page);
  await expect(page.getByRole("button", {name:"More like this"})).toHaveCount(0);
  await expect(page.getByRole("link", {name:"Report a problem with this plan"})).toBeVisible();
  const pack = page.getByRole("tab", {name:/pack/i});
  await pack.click();
  const first = page.getByRole("checkbox").first();
  await first.check();
  await page.getByRole("button", {name:"Undo", exact:true}).click();
  await expect(page.getByRole("progressbar", {name:"Packing progress"})).toHaveAttribute("aria-valuenow","0");
  await first.check();
  await page.getByLabel("Item name", {exact:true}).fill("Family journal");
  await page.getByRole("button", {name:"Add item",exact:true}).click();
  await page.getByRole("tab", {name:/plan/i}).click();
  await pack.click();
  await expect(page.getByText("Family journal", {exact:true})).toBeVisible();
  await expect(page.getByRole("progressbar", {name:"Packing progress"})).not.toHaveAttribute("aria-valuenow","0");
  await goToResults(page);
  await pack.click();
  await expect(page.getByText("Family journal", {exact:true})).toHaveCount(0);
  await expect(page.getByRole("progressbar", {name:"Packing progress"})).toHaveAttribute("aria-valuenow","0");
});
