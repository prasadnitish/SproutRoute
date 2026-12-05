import { test, expect, type Page } from "@playwright/test";
import { mockAllApis } from "../fixtures/mock-api";
import { MOCK_PARSED_INPUT } from "../fixtures/trip-data";

const routeInput = {
  ...MOCK_PARSED_INPUT,
  destination: "Europe",
  tripShape: "multi_stop",
  stops: [
    { id: "ams", name: "Amsterdam", lat: 52.37, lon: 4.9, countryCode: "NL", notes: ["Amsterdam note"] },
    { id: "ber", name: "Berlin", lat: 52.52, lon: 13.4, countryCode: "DE" },
  ],
};

async function openReview(page: Page, input: object = routeInput) {
  await mockAllApis(page);
  await page.route("**/api/v1/trip/parse-input", route => route.fulfill({ json: input }));
  await page.route("**/api/v1/trip/route-attractions", route => route.fulfill({ json: {
    statusByStopId: { ams: "ready", ber: "ready" },
    attractionsByStopId: { ams: [{ name: "Anne Frank House" }], ber: [{ name: "Berlin Zoo" }] },
  } }));
  await page.goto("/");
  await page.getByRole("textbox", { name: "Describe your family trip" }).fill("Plan my city tour");
  await page.getByRole("button", { name: /plan it/i }).click();
}

async function submitRoute(page: Page) {
  const request = page.waitForRequest(req => req.url().endsWith("/api/v1/trip/stream"));
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  return (await request).postDataJSON();
}

test("renaming a stop discards only that city's location and ideas", async ({ page }) => {
  await openReview(page);
  await expect(page.getByText("2/2 ideas ready")).toBeVisible();
  const name = page.getByLabel("Stop 1 name");
  await name.fill("L");
  await name.pressSequentially("ondon");
  await expect(name).toHaveValue("London");
  await expect(page.getByText("1/2 ideas ready")).toBeVisible();
  // The release build offers optional analytics. Continue must work while
  // the choice is unanswered, even at the desktop breakpoint.
  await expect(page.getByRole("region", { name: "Analytics choice" })).toBeVisible();
  const data = await submitRoute(page);
  expect(data.stops[0]).toMatchObject({ name: "London", lat: null, lon: null, countryCode: null, notes: [] });
  expect(data.stops[0].id).not.toBe("ams");
  expect(Object.keys(data.prefetchedAttractionsByStopId)).toEqual(["ber"]);
  expect(data.prefetchedAttractionsByStopId.ber[0].canonical_name).toBe("Berlin Zoo");
});

for (const [choice, mode] of [["Optimize", "recommended"], ["Keep order", "user_order"]]) {
  test(`stream receives the supported mode for ${choice}`, async ({ page }) => {
    await openReview(page);
    await page.getByRole("button", { name: choice, exact: true }).click();
    expect((await submitRoute(page)).routeOptimizationMode).toBe(mode);
  });
}

test("only blank or whole nights from one through fourteen can be submitted", async ({ page }) => {
  await openReview(page);
  const nights = page.getByRole("spinbutton").first();
  let requests = 0;
  page.on("request", req => { if (req.url().endsWith("/api/v1/trip/stream")) requests++; });
  for (const value of ["0", "-1", "15", "1.5"]) {
    await nights.fill(value);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(nights).toBeFocused();
    expect(requests).toBe(0);
  }
  await nights.fill("14");
  const data = await submitRoute(page);
  expect(data.stops.map(stop => stop.requestedNights)).toEqual([14, null]);
});

test("a country with no city suggestions accepts two traveler-entered cities", async ({ page }) => {
  await openReview(page, { ...routeInput, destination: "Peru", countryTour: { country: "Peru", countryCode: "PE" }, tripShape: "country_tour", stops: [] });
  const first = page.getByLabel("Stop 1 name");
  await expect(first).toHaveValue("");
  await expect(page.getByRole("form", { name: "Review route" }).locator("iframe")).toHaveCount(0);
  await first.fill("Lima");
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeDisabled();
  await page.getByLabel("Stop 2 name").fill("Cusco");
  const data = await submitRoute(page);
  expect(data.stops.map(stop => stop.name)).toEqual(["Lima", "Cusco"]);
});
