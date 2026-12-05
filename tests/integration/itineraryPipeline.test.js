/**
 * Offline release gate (NIT-306). Each live release prompt runs through the real parser, route sanitizer,
 * route allocator, stream route, multi-stop planner, batch generator and scheduler. Only the model, geocoder,
 * weather and place store are stand-ins, and the model answers include the ones that caused production defects
 * (a "United States" label, rail written as "Train between cities", a Uji excursion on a Kyoto-only trip).
 * The result must pass the same assertions as the live gate and qualify for exact-repeat reuse.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

import { createApp } from "../../src/backend/server.js";
import { parseInput } from "../../src/backend/services/parseInput.js";
import { generateTripPlanChunked } from "../../src/backend/services/tripPlanAI.js";
import { hasCompleteRoute } from "../../src/frontend/src/utils/routeCompleteness.js";
import { assertItinerary, cases } from "../../scripts/lib/release-itinerary.mjs";

const PLACES = {
  Seattle: { at: [47.61, -122.33, "US"], places: ["Volunteer Park Conservatory", "Olympic Sculpture Park", "Kubota Garden", "Waterfront Park"] },
  Vancouver: { at: [49.28, -123.12, "CA"], places: ["VanDusen Botanical Garden", "Stanley Park Seawall", "Granville Island", "Queen Elizabeth Park"] },
  Paris: { at: [48.86, 2.35, "FR"], places: ["Le Marais walk", "Musée Picasso", "Musée de l'Orangerie"] },
  Brussels: { at: [50.85, 4.35, "BE"], places: ["Atomium", "Grand-Place", "Magritte Museum"] },
  Amsterdam: { at: [52.37, 4.9, "NL"], places: ["Rijksmuseum", "Jordaan walk", "Het Scheepvaartmuseum", "Begijnhof"] },
  Kyoto: {
    at: [35.01, 135.77, "JP"],
    places: ["Kinkaku-ji", "Ryoan-ji", "Fushimi Inari Taisha", "Gion walk", "Nanzen-ji", "Philosopher's Path"],
    nearby: [["Byodo-in", "Uji"], ["Hozugawa River Boat Ride", "Kameoka"]],
  },
};
const cityOf = name => Object.keys(PLACES).find(city => String(name).toLowerCase().startsWith(city.toLowerCase()));

const MODEL_PARSES = {
  "seattle-vancouver": {
    destination: "United States", tripShape: "country_tour", countryTour: { country: "United States", countryCode: "US" },
    transportPreferences: ["Train between cities"],
    stops: [{ name: "Seattle", countryCode: "US", role: "suggested" }, { name: "Vancouver", countryCode: "CA", role: "suggested" }],
    startDate: "2027-06-12", endDate: "2027-06-15",
  },
  "paris-brussels-amsterdam": {
    destination: "Paris to Brussels to Amsterdam", tripShape: "multi_stop", transportPreferences: ["Eurostar and Thalys"],
    stops: [{ name: "Paris", countryCode: "FR", requestedNights: 1 }, { name: "Brussels", countryCode: "BE", requestedNights: 1 }, { name: "Amsterdam", countryCode: "NL", requestedNights: 2 }],
    startDate: "2027-09-06", endDate: "2027-09-09",
  },
  kyoto: { destination: "Kyoto, Japan", tripShape: "single_destination", stops: [], startDate: "2027-10-04", endDate: "2027-10-06" },
};

// A model that plans from the shortlist it is given, and also slips in one excursion outside Kyoto.
async function fakeModelPlan(trip) {
  const days = Math.round((Date.parse(trip.endDate) - Date.parse(trip.startDate)) / 86400000) + 1;
  const names = (trip.cachedAttractions || []).map(place => place.canonical_name);
  if (cityOf(trip.destination) === "Kyoto") names.push("Uji matcha tasting");
  const activities = names.map((name, index) => ({ id: `a${index}`, name, category: "sightseeing", duration: "1.5 hours" }));
  return {
    overview: `${trip.destination}`,
    suggestedActivities: activities,
    dailyItinerary: Array.from({ length: days }, (_, day) => ({
      day: `Day ${day + 1}`,
      activities: activities.filter((_, index) => index % days === day).map(activity => activity.id),
      meals: { dinner: { name: `Dinner ${day + 1}` } },
      notes: "",
    })),
    tips: [],
  };
}

function app() {
  process.env.ANTHROPIC_API_KEY = "test-key";
  return createApp({
    enableRequestLogging: false,
    geocodeLocationFn: async (query) => {
      const city = cityOf(query);
      const [lat, lon, countryCode] = PLACES[city].at;
      return { lat, lon, countryCode, displayName: city };
    },
    getWeatherForecastFn: async () => ({ summary: "Mild", forecast: [] }),
    attractionMemoryService: {
      getPlanningCandidates: async ({ destination }) => {
        const city = cityOf(destination);
        return [
          ...PLACES[city].places.map(name => ({ canonical_name: name, city_display_name: city, category: "sightseeing" })),
          ...(PLACES[city].nearby || []).map(([name, town]) => ({ canonical_name: name, city_display_name: town, category: "sightseeing" })),
        ];
      },
    },
    generateTripPlanChunkedFn: (trip, weather, onChunk, deps = {}) =>
      generateTripPlanChunked(trip, weather, onChunk, { ...deps, generateTripPlanFn: fakeModelPlan }),
  });
}

async function stream(server, body) {
  const layer = server._router.stack.find(entry => entry.route?.path === "/api/v1/trip/stream" && entry.route.methods.post);
  const written = [];
  const res = Object.assign(new EventEmitter(), {
    writeHead() {}, write(chunk) { written.push(chunk); }, end() {}, flush() {}, setHeader() {},
  });
  const req = Object.assign(new EventEmitter(), { method: "POST", path: "/api/v1/trip/stream", body, headers: {}, ip: "127.0.0.1" });
  await layer.route.stack.at(-1).handle(req, res);
  return written.join("").split("\n\n").filter(Boolean).map(block => ({
    type: /^event: (.+)$/m.exec(block)?.[1],
    data: JSON.parse(/^data: (.+)$/m.exec(block)?.[1] || "null"),
  }));
}

// Accumulate events the way the web client does (services/api.js streamTripPlan).
function clientSnapshot(events) {
  const snapshot = { scheduledItinerary: [], stopWeather: {}, stopItineraries: {} };
  for (const { type, data } of events) {
    if (type === "error") throw new Error(data?.message || data?.error);
    if (type === "route") Object.assign(snapshot, { routePlan: data.routePlan, trip: data.trip });
    if (type === "destination") snapshot.trip = data;
    if (type === "stop-weather") snapshot.stopWeather[data.stop.id] = data.weather;
    if (type === "stop-itinerary") {
      snapshot.stopItineraries[data.stop.id] = data.tripPlan;
      snapshot.scheduledItinerary.push(...(data.scheduledItinerary || []));
      snapshot.scheduledItinerary.sort((a, b) => (a.routeDay || 0) - (b.routeDay || 0));
    }
    if (type === "itinerary-chunk") snapshot.scheduledItinerary.push(...(data.scheduledItinerary || []));
    if (type === "done" && data?.routePlan) snapshot.routePlan = data.routePlan;
  }
  return snapshot;
}

for (const testCase of cases) {
  test(`release prompt ${testCase.name} passes the itinerary gate offline`, async () => {
    const parsed = await parseInput(testCase.prompt, { callAI: async () => JSON.stringify(MODEL_PARSES[testCase.name]), clientDate: "2026-12-05" });
    const events = await stream(app(), {
      destination: parsed.destination, startDate: parsed.startDate, endDate: parsed.endDate,
      children: [], activities: [], tripShape: parsed.tripShape, stops: parsed.stops,
      routeOptimizationMode: parsed.routeOptimizationMode, countryTour: parsed.countryTour,
      transportPreferences: parsed.transportPreferences, cityOnly: parsed.cityOnly,
    });
    const snapshot = clientSnapshot(events);
    assertItinerary(testCase, snapshot);
    if (snapshot.routePlan?.stops?.length > 1) assert.equal(hasCompleteRoute(snapshot), true, "A finished route would not reopen on an exact repeat");
  });
}
