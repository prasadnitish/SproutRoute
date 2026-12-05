import { test, expect, type Page } from "@playwright/test";
import { mockAllApis } from "../fixtures/mock-api";
import { MOCK_PARSED_INPUT } from "../fixtures/trip-data";

const promptBox = (page: Page) => page.getByRole("textbox", { name: "Describe your family trip" });
const planButton = (page: Page) => page.getByRole("button", { name: /plan it/i });
const results = (page: Page) => page.getByRole("heading", { level: 2, name: /Maui, Hawaii/ });
const parseRequest = (page: Page) => page.waitForRequest(request => request.url().endsWith("/parse-input"));
const submit = async (page: Page, text: string) => {
  await promptBox(page).fill(text);
  await planButton(page).click();
};

test.beforeEach(async ({ page }) => {
  await mockAllApis(page);
  await page.goto("/");
});

test("browser Forward restores a finished trip after Back", async ({ page }) => {
  await submit(page, "Family weekend in Maui");
  await expect(results(page)).toBeVisible();
  await expect(page.getByText("Road to Hana").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("sprout:recentTrips"))).toBeTruthy();
  for (let i = 0; i < 4 && !await promptBox(page).isVisible(); i++) await page.goBack();
  await expect(promptBox(page)).toBeVisible();
  for (let i = 0; i < 4 && await page.evaluate(() => history.state?.screen !== "results"); i++) await page.goForward();
  await expect(results(page)).toBeVisible();
  await expect(page.getByText("Road to Hana").first()).toBeVisible();
});

test("recent trip reuses the submitted dates and travelers", async ({ page }) => {
  const prompt = "Maui April 12–19 with my six-year-old and our dog";
  const travelers = { adults: 2, childrenAges: [6], pets: [{ type: "dog" }] };
  const dates = { startDate: "2026-04-12", endDate: "2026-04-19" };
  await page.route("**/api/v1/trip/parse-input", route =>
    route.fulfill({ json: { ...MOCK_PARSED_INPUT, ...travelers, ...dates } }));
  const parsedPrompts: string[] = [];
  let streams = 0;
  page.on("request", req => {
    if (req.url().endsWith("/trip/parse-input")) parsedPrompts.push(req.postDataJSON().text);
    if (req.url().endsWith("/trip/stream")) streams++;
  });
  await submit(page, prompt);
  await expect(results(page)).toBeVisible();
  const storedTrip = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem("sproutroute_trip") || "{}").value);
  await expect.poll(storedTrip).toMatchObject({
    _complete: true, parsed: { ...travelers, ...dates }, packingList: expect.any(Object),
    safetyData: expect.any(Object), carSeatData: expect.any(Object), petSafetyData: expect.any(Object),
  });
  const originalId = (await storedTrip())._accountTripId;
  await page.getByRole("button", { name: "Back to input" }).click();
  await page.getByRole("button", { name: /Maui, Hawaii/ }).click();
  await expect(results(page)).toBeVisible();
  expect(await page.evaluate(() => history.state.tripId)).toBe(originalId);
  expect(parsedPrompts).toEqual([prompt]);
  expect(streams).toBe(1);
});

test("removing a vibe removes its suggested prompt text", async ({ page }) => {
  await promptBox(page).fill("Weekend");
  await page.getByRole("button", { name: "Beach trip", exact: true }).click();
  await page.getByRole("button", { name: "Remove Beach trip" }).click();
  const next = parseRequest(page);
  await planButton(page).click();
  expect((await next).postDataJSON().text).toBe("Weekend");
});

test("removing a vibe preserves a traveler’s own wording", async ({ page }) => {
  const prompt = "Weekend beach trip";
  await promptBox(page).fill(prompt);
  await page.getByRole("button", { name: "Beach trip", exact: true }).click();
  await page.getByRole("button", { name: "Remove Beach trip" }).click();
  await expect(promptBox(page)).toHaveValue(prompt);
});

test("legacy recent trips retain both saved dates", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("sprout:recentTrips", JSON.stringify([{
    destination: "Rome", startDate: "2027-04-12", endDate: "2027-04-19", savedAt: 1,
  }])));
  await page.reload();
  const next = parseRequest(page);
  await page.getByRole("button", { name: /Rome/ }).click();
  expect((await next).postDataJSON().text).toBe("Trip to Rome starting 2027-04-12 ending 2027-04-19");
});

for (const [latitude, longitude] of [[0, -122], [47, 0]]) {
  test(`coordinates include zero at ${latitude}, ${longitude}`, async ({ page, context }) => {
    await context.setGeolocation({ latitude, longitude });
    await context.grantPermissions(["geolocation"]);
    await page.reload();
    await expect(page.getByText("Using your location")).toBeVisible();
    const next = parseRequest(page);
    await submit(page, "Family trip to Maui");
    expect((await next).postDataJSON()).toMatchObject({ detectedLat: latitude, detectedLon: longitude });
  });
}

test("a successful fallback bundle completes generation", async ({ page }) => {
  await page.route("**/api/v1/trip/stream", route => route.fulfill({ contentType: "text/event-stream", body: "" }));
  await submit(page, "Maui with family");
  await expect(page.getByText("Road to Hana").first()).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Trip generation progress" })).toHaveCount(0);
});
