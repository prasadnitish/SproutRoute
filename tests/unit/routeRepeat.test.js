import test from "node:test";
import assert from "node:assert/strict";

import { allocateRoute } from "../../src/backend/services/routeAllocator.js";
import { planRouteStops } from "../../src/backend/services/multiStopPlanner.js";
import { hasCompleteRoute } from "../../src/frontend/src/utils/routeCompleteness.js";

// NIT-305: an exact repeat reopens a finished route only when hasCompleteRoute(result) is true. Days whose
// visits all had known opening hours came back empty, so the finished route never qualified and the
// repeat planned a new trip.
const VENUES = {
  Paris: [{ name: "Musée Picasso", hours: ["Monday: 9:30 AM – 6:00 PM"] }],
  Brussels: [{ name: "Atomium" }],
  Amsterdam: [{ name: "Rijksmuseum" }, { name: "Het Scheepvaartmuseum" }],
};

async function streamRoute() {
  const routePlan = allocateRoute({
    tripShape: "multi_stop", startDate: "2027-09-06", endDate: "2027-09-09",
    stops: [
      { name: "Paris", countryCode: "FR", nights: 1 },
      { name: "Brussels", countryCode: "BE", nights: 1 },
      { name: "Amsterdam", countryCode: "NL", nights: 2 },
    ],
    transportPreferences: ["train"],
  });
  const client = { routePlan, stopWeather: {}, stopItineraries: {}, scheduledItinerary: [] };
  const done = await planRouteStops({
    routePlan,
    baseTrip: { children: [] },
    geocodeLocationFn: async name => ({ lat: 50, lon: 4, countryCode: routePlan.stops.find(stop => stop.name === name).countryCode }),
    getWeatherForecastFn: async () => ({ forecast: [], summary: "Mild" }),
    loadStopAttractionsFn: async ({ stop }) => VENUES[stop.name]
      .filter(venue => venue.hours)
      .map(venue => ({ canonical_name: venue.name, opening_hours: { weekdayDescriptions: venue.hours } })),
    generateTripPlanChunkedFn: async (trip, _weather, onChunk) => {
      const venues = VENUES[trip.destination];
      const days = Math.round((new Date(trip.endDate) - new Date(trip.startDate)) / 86400000) + 1;
      const plan = {
        suggestedActivities: venues.map((venue, index) => ({ id: `v${index}`, name: venue.name, duration: "2 hours" })),
        dailyItinerary: Array.from({ length: days }, (_, day) => ({ day: `Day ${day + 1}`, activities: [`v${day % venues.length}`] })),
      };
      onChunk(plan, { chunk: 1, totalChunks: 1, dayOffset: 0 });
      return plan;
    },
    onEvent: (type, data) => {
      if (type === "stop-weather") client.stopWeather[data.stop.id] = data.weather;
      if (type === "stop-itinerary") {
        client.stopItineraries[data.stop.id] = data.tripPlan;
        client.scheduledItinerary.push(...(data.scheduledItinerary || []));
        client.scheduledItinerary.sort((a, b) => a.routeDay - b.routeDay);
      }
    },
  });
  return { ...client, routePlan: done.routePlan };
}

test("a finished train route whose venues have opening hours qualifies for an exact repeat", async () => {
  const result = await streamRoute();
  assert.equal(result.scheduledItinerary.length, 4);
  for (const day of result.scheduledItinerary) {
    assert.ok(day.scheduled.some(activity => !activity.isMeal && activity.scheduledStart), `${day.day} has no timed visit: ${JSON.stringify(day.warnings)}`);
  }
  assert.equal(hasCompleteRoute(result), true);
});

test("a route day without a real visit still forces a fresh plan", async () => {
  const result = await streamRoute();
  result.scheduledItinerary[1] = { ...result.scheduledItinerary[1], scheduled: [] };
  assert.equal(hasCompleteRoute(result), false);
});
