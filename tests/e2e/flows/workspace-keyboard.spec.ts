import { test, expect } from "@playwright/test";
import { mockAllApis, goToResults } from "../fixtures/mock-api";

test("trip and day tabs support arrows, Home and End with associated panels", async ({page}) => {
  await mockAllApis(page);
  await goToResults(page);
  for (const name of ["Itinerary days", "Trip sections"]) {
    const tabs = page.getByRole("tablist", {name}).getByRole("tab");
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    const panel = page.locator(`[id="${await tabs.nth(1).getAttribute("aria-controls")}"]`);
    await expect(panel).toHaveAttribute("role", "tabpanel");
    await expect(panel).toBeVisible();
    await page.keyboard.press("End");
    await expect(tabs.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tabs.first()).toBeFocused();
  }
});

test("phone trip controls stay separated with 44px targets and numeric minutes", async ({page}) => {
  await page.setViewportSize({width:360, height:800});
  await mockAllApis(page);
  await goToResults(page);
  const boxes = await page.locator("nav").getByRole("button").evaluateAll(buttons =>
    buttons.map(button => {
      const {left,right,width,height} = button.getBoundingClientRect();
      return {left,right,width,height};
    }).filter(box => box.width && box.height).sort((a,b) => a.left-b.left));
  for (const [i,box] of boxes.entries()) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (i) expect(box.left).toBeGreaterThanOrEqual(boxes[i-1].right);
  }
  await expect(page.getByText("480 min", {exact:true})).toBeVisible();
  const mapButton = page.getByRole("button",{name:/expand day map/i});
  await mapButton.click();
  await expect(page.getByRole("button",{name:/collapse day map/i})).toHaveAttribute("aria-expanded","true");
});

test("reduced-motion safety guidance wraps without clipped text", async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.emulateMedia({reducedMotion:"reduce"});
  await mockAllApis(page);
  await goToResults(page);
  const viewport = page.locator(".sr-ticker-viewport");
  await expect(viewport).toBeVisible();
  expect(await viewport.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("first visit shows the tab coach and dismissal survives reload", async ({page}) => {
  await mockAllApis(page, {firstVisit: true});
  await goToResults(page);
  const coach = page.getByRole("note").filter({hasText: /weather-smart gear/i});
  await expect(coach).toBeVisible();
  await coach.getByRole("button", {name: "Got it"}).click();
  await goToResults(page);
  await expect(coach).toHaveCount(0);
});

test("320px Results reflows without horizontal page scrolling", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await mockAllApis(page);
  await goToResults(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
