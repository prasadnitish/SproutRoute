import { test, expect } from "@playwright/test";
import { buildSSEBody, goToResults, mockAllApis, overrideSSE } from "../fixtures/mock-api";
import { MOCK_PARSED_INPUT, MOCK_TRIP_PLAN } from "../fixtures/trip-data";

test.beforeEach(async ({ page }) => { await mockAllApis(page); });

test("Escape closes the stop edit menu and returns focus to its trigger", async ({ page }) => {
  await goToResults(page);
  const trigger = page.getByRole("button", { name: "Edit Road to Hana", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("stop details retain itinerary evidence during a Places outage", async ({ page }) => {
  await page.route("**/api/v1/places/enrich", route => route.fulfill({ status: 503, json: {} }));
  await goToResults(page);
  await page.getByRole("button", { name: "View details for Road to Hana" }).click();
  const dialog = page.getByRole("dialog");
  const knownPlace = MOCK_TRIP_PLAN.scheduledItinerary[0].scheduled[0].enriched!;
  await expect(dialog.getByText(knownPlace.address, { exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open in Maps" })).toHaveAttribute("href", knownPlace.mapsUrl);
});

test("a pet safety response with only required documents displays them", async ({ page }) => {
  const pets = [{ type: "dog", size: "small" }];
  await page.route("**/api/v1/trip/parse-input", route => route.fulfill({
    json: { ...MOCK_PARSED_INPUT, childrenAges: [], pets },
  }));
  await overrideSSE(page, { body: buildSSEBody({ trip: { ...MOCK_TRIP_PLAN.trip, children: [], pets } }) });
  await page.route("**/api/v1/safety/pet-travel-check", route => route.fulfill({
    json: { requiredDocuments: ["Fixture permit"], airlineGuidance: [] },
  }));
  await goToResults(page);
  await page.getByRole("tab", { name: /Safety/ }).click();
  await expect(page.getByText("Fixture permit", { exact: true })).toBeVisible();
});

test("removing a stop clears the original travel estimate until Undo", async ({ page }) => {
  await goToResults(page);
  const estimate = page.getByText("28 min estimated travel");
  await expect(estimate).toBeVisible();
  await page.getByRole("button", { name: "Edit Road to Hana", exact: true }).click();
  await page.getByRole("menuitem", { name: "Remove from plan" }).click();
  await expect(estimate).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(estimate).toBeVisible();
});
