// tests/unit/parseInput.test.js
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { parseInput } from "../../src/backend/services/parseInput.js";

describe("parseInput", () => {
  it("discards stale alternatives when Las Vegas is already resolved", async () => {
    const result = await parseInput("trip to Las Vegas", { callAI: async () => JSON.stringify({
      destination: "Las Vegas, Nevada",
      suggestedDestinations: [{ name: "San Diego, CA", description: "Beach", emoji: "🌴" }],
    }) });
    assert.equal(result.destination, "Las Vegas, Nevada");
    assert.deepEqual(result.suggestedDestinations, []);
  });
  const mockAI = async (prompt) => {
    if (prompt.includes("beach vacation")) {
      return JSON.stringify({
        destination: "Maui, Hawaii",
        startDate: "2026-04-12",
        endDate: "2026-04-19",
        adults: 2,
        childrenAges: [4, 8],
        vibe: "beach",
      });
    }
    if (prompt.includes("relaxing trip")) {
      return JSON.stringify({
        destination: null,
        suggestedDestinations: [
          { name: "Maui, Hawaii", emoji: "🌴", description: "Stunning beaches", season_note: "Perfect spring weather" },
          { name: "Cancun, Mexico", emoji: "🏖", description: "All-inclusive resorts", season_note: "Warm and sunny" },
          { name: "San Diego, CA", emoji: "☀️", description: "Family-friendly coast", season_note: "Mild spring temps" },
        ],
        adults: 2,
        childrenAges: [],
        vibe: "relaxing",
      });
    }
    return JSON.stringify({ destination: null, adults: 1, childrenAges: [], vibe: "general" });
  };

  it("parses specific input with destination", async () => {
    const result = await parseInput("beach vacation in Maui with two kids age 4 and 8", { callAI: mockAI });
    assert.equal(result.destination, "Maui, Hawaii");
    assert.deepEqual(result.childrenAges, [4, 8]);
    assert.equal(result.vibe, "beach");
  });

  it("returns suggestions for vague input", async () => {
    const result = await parseInput("relaxing trip for spring break", { callAI: mockAI });
    assert.equal(result.destination, null);
    assert.equal(result.suggestedDestinations.length, 3);
    assert.equal(result.suggestedDestinations[0].name, "Maui, Hawaii");
  });

  it("deduplicates destination suggestions returned by the parser", async () => {
    const result = await parseInput("relaxing city trip", {
      callAI: async () => JSON.stringify({
        destination: null,
        suggestedDestinations: [
          { name: "New York, NY", emoji: "🏙️", description: "Big city", season_note: "Good in spring" },
          { name: "Boston, MA", emoji: "🧭", description: "History", season_note: "Good in spring" },
          { name: "Boston, MA", emoji: "🧭", description: "History", season_note: "Good in spring" },
          { name: "Philadelphia, PA", emoji: "🔔", description: "Museums", season_note: "Good in spring" },
        ],
        adults: 2,
        childrenAges: [],
        vibe: "city",
      }),
    });

    assert.deepEqual(result.suggestedDestinations.map((s) => s.name), [
      "New York, NY",
      "Boston, MA",
      "Philadelphia, PA",
    ]);
  });

  it("rescues broad country prompts into country tour flow instead of duplicate city choices", async () => {
    const result = await parseInput("trip to japan", {
      callAI: async () => JSON.stringify({
        destination: null,
        suggestedDestinations: [
          { name: "Tokyo", emoji: "🏙️", description: "Big city", season_note: "Good in spring" },
          { name: "Osaka", emoji: "🍜", description: "Food hub", season_note: "Good in spring" },
          { name: "Osaka", emoji: "🍜", description: "Food hub", season_note: "Good in spring" },
        ],
        adults: 2,
        childrenAges: [],
        vibe: "international",
        tripShape: "single_destination",
        stops: [],
        countryTour: null,
      }),
    });

    assert.equal(result.destination, "Japan");
    assert.equal(result.tripShape, "country_tour");
    assert.equal(result.countryTour.country, "Japan");
    assert.equal(result.countryTour.countryCode, "JP");
    assert.deepEqual(result.suggestedDestinations, []);
    assert.deepEqual(result.stops.map((stop) => stop.name), ["Tokyo", "Kyoto", "Osaka", "Hakone"]);
  });

  it("uses the country as destination when a complete country route omits destination", async () => {
    const result = await parseInput("japan trip for 2 in winter", {
      callAI: async () => JSON.stringify({
        destination: null,
        adults: 2,
        tripShape: "country_tour",
        stops: [{ name: "Tokyo" }, { name: "Kyoto" }],
        countryTour: { country: "Japan", countryCode: "JP" },
      }),
    });
    assert.equal(result.destination, "Japan");
    assert.deepEqual(result.stops.map((stop) => stop.name), ["Tokyo", "Kyoto"]);
  });

  it("includes detectedRegion when provided", async () => {
    const result = await parseInput("beach vacation in Maui with two kids age 4 and 8", {
      callAI: mockAI,
      detectedRegion: "Chicago, IL",
    });
    assert.equal(result.detectedRegion, "Chicago, IL");
  });

  it("preserves expanded trip intent fields when the parser returns them", async () => {
    const result = await parseInput("anniversary trip with must-dos", {
      callAI: async () => JSON.stringify({
        destination: "San Diego, CA",
        startDate: "2026-05-10",
        endDate: "2026-05-14",
        adults: 2,
        childrenAges: [],
        vibe: "city",
        tripGoals: ["relax", "great food"],
        mustHaves: ["La Jolla Cove"],
        avoidances: ["crowded nightlife"],
        pacePreference: "slow",
        budgetSignals: ["moderate"],
        accommodationPreferences: ["walkable hotel"],
        transportPreferences: ["minimal driving"],
        accessibilityNeeds: ["step-free access"],
        scheduleConstraints: ["early dinners"],
        celebrationContext: "anniversary",
        specialNotes: ["sunset dinner"],
        extraContext: ["first time visiting"],
      }),
    });

    assert.deepEqual(result.tripGoals, ["relax", "great food"]);
    assert.deepEqual(result.mustHaves, ["La Jolla Cove"]);
    assert.deepEqual(result.avoidances, ["crowded nightlife"]);
    assert.equal(result.pacePreference, "slow");
    assert.deepEqual(result.budgetSignals, ["moderate"]);
    assert.deepEqual(result.accommodationPreferences, ["walkable hotel"]);
    assert.deepEqual(result.transportPreferences, ["minimal driving"]);
    assert.deepEqual(result.accessibilityNeeds, ["step-free access"]);
    assert.deepEqual(result.scheduleConstraints, ["early dinners"]);
    assert.equal(result.celebrationContext, "anniversary");
    assert.deepEqual(result.specialNotes, ["sunset dinner"]);
    assert.deepEqual(result.extraContext, ["first time visiting"]);
  });

  it("parses explicit multi-city prompt into ordered stops", async () => {
    const result = await parseInput("Europe trip with best friend, cover Amsterdam, Greece, Berlin, Budapest in 10 days", {
      callAI: async () => JSON.stringify({
        destination: "Europe multi-city trip",
        suggestedDestinations: [],
        startDate: "2026-06-01",
        endDate: "2026-06-10",
        adults: 2,
        childrenAges: [],
        vibe: "international",
        tripShape: "multi_stop",
        stops: [
          { id: "amsterdam", name: "Amsterdam", role: "must_visit", mustInclude: true },
          { id: "greece", name: "Greece", role: "must_visit", mustInclude: true, notes: ["Broad region; confirm city"] },
          { id: "berlin", name: "Berlin", role: "must_visit", mustInclude: true },
          { id: "budapest", name: "Budapest", role: "must_visit", mustInclude: true },
        ],
        countryTour: null,
      }),
    });

    assert.equal(result.tripShape, "multi_stop");
    assert.deepEqual(result.stops.map((stop) => stop.name), ["Amsterdam", "Greece", "Berlin", "Budapest"]);
    assert.equal(result.stops[1].role, "must_visit");
    assert.equal(result.stops[1].mustInclude, true);
    assert.deepEqual(result.stops[1].notes, ["Broad region; confirm city"]);
    assert.equal(result.countryTour, null);
  });

  it("parses whole-country prompt into country tour metadata and suggested stops", async () => {
    const result = await parseInput("2 weeks in Japan with food and trains", {
      callAI: async () => JSON.stringify({
        destination: "Japan",
        suggestedDestinations: [],
        startDate: "2026-11-01",
        endDate: "2026-11-14",
        adults: 2,
        childrenAges: [],
        vibe: "international",
        tripShape: "country_tour",
        stops: [
          { id: "tokyo", name: "Tokyo", role: "suggested" },
          { id: "kyoto", name: "Kyoto", role: "suggested" },
          { id: "osaka", name: "Osaka", role: "suggested" },
        ],
        countryTour: {
          country: "Japan",
          countryCode: "JP",
          requestedRegions: ["Tokyo", "Kyoto", "Osaka"],
          suggestedStopCount: 3,
        },
      }),
    });

    assert.equal(result.tripShape, "country_tour");
    assert.equal(result.countryTour.country, "Japan");
    assert.equal(result.countryTour.countryCode, "JP");
    assert.deepEqual(result.stops.map((stop) => stop.name), ["Tokyo", "Kyoto", "Osaka"]);
  });

  it("upgrades whole-USA prompt into a country tour with California family defaults", async () => {
    const result = await parseInput("USA road trip with my 5 year old", {
      clientDate: "2026-04-26",
      callAI: async () => JSON.stringify({
        destination: "United States",
        suggestedDestinations: [],
        startDate: "2026-07-01",
        endDate: "2026-07-12",
        adults: 2,
        childrenAges: [5],
        pets: [],
        vibe: "adventure",
        tripShape: "single_destination",
        stops: [],
        countryTour: null,
        foodPreferences: { dietary: [], cuisines: [], avoidances: [], kidFoods: [], budget: null },
      }),
    });

    assert.equal(result.tripShape, "country_tour");
    assert.equal(result.countryTour.countryCode, "US");
    assert.deepEqual(result.stops.map((stop) => stop.name), ["San Francisco", "Monterey", "Los Angeles", "San Diego"]);
  });

  it("upgrades blanket Europe prompt into selectable region candidates", async () => {
    const result = await parseInput("Europe for 10 days with my best friend", {
      clientDate: "2026-04-26",
      callAI: async () => JSON.stringify({
        destination: "Europe",
        suggestedDestinations: [],
        startDate: "2026-06-01",
        endDate: "2026-06-10",
        adults: 2,
        childrenAges: [],
        pets: [],
        vibe: "international",
        tripShape: "single_destination",
        stops: [],
        countryTour: null,
        foodPreferences: { dietary: [], cuisines: [], avoidances: [], kidFoods: [], budget: null },
      }),
    });

    assert.equal(result.tripShape, "country_tour");
    assert.equal(result.countryTour.country, "Europe");
    assert.ok(result.stops.length >= 6);
    assert.ok(result.stops.some((stop) => stop.name === "Amsterdam"));
    assert.ok(result.stops.some((stop) => stop.name === "Budapest"));
  });

  it("upgrades Eastern Europe prompt into selectable region candidates", async () => {
    const result = await parseInput("Eastern Europe in 10 days", {
      clientDate: "2026-04-26",
      callAI: async () => JSON.stringify({
        destination: "Eastern Europe",
        suggestedDestinations: [],
        startDate: "2026-06-01",
        endDate: "2026-06-10",
        adults: 2,
        childrenAges: [],
        pets: [],
        vibe: "international",
        tripShape: "single_destination",
        stops: [],
        countryTour: null,
        foodPreferences: { dietary: [], cuisines: [], avoidances: [], kidFoods: [], budget: null },
      }),
    });

    assert.equal(result.tripShape, "country_tour");
    assert.equal(result.countryTour.country, "Eastern Europe");
    assert.ok(result.stops.some((stop) => stop.name === "Prague"));
    assert.ok(result.stops.some((stop) => stop.name === "Krakow"));
  });

  it("dedupes repeated city stops from parser output", async () => {
    const result = await parseInput("Tokyo Osaka Osaka Kyoto", {
      clientDate: "2026-04-26",
      callAI: async () => JSON.stringify({
        destination: "Japan multi-city trip",
        suggestedDestinations: [],
        startDate: "2026-11-01",
        endDate: "2026-11-10",
        adults: 2,
        childrenAges: [],
        pets: [],
        vibe: "international",
        tripShape: "multi_stop",
        stops: [
          { id: "tokyo", name: "Tokyo", role: "must_visit" },
          { id: "osaka", name: "Osaka", role: "must_visit" },
          { id: "osaka-2", name: "Osaka", role: "must_visit" },
          { id: "kyoto", name: "Kyoto", role: "must_visit" },
        ],
        countryTour: null,
        foodPreferences: { dietary: [], cuisines: [], avoidances: [], kidFoods: [], budget: null },
      }),
    });

    assert.deepEqual(result.stops.map((stop) => stop.name), ["Tokyo", "Osaka", "Kyoto"]);
  });

  it("fills expanded trip intent fields with safe defaults when omitted", async () => {
    const result = await parseInput("simple beach vacation", { callAI: mockAI });

    assert.deepEqual(result.tripGoals, []);
    assert.deepEqual(result.mustHaves, []);
    assert.deepEqual(result.avoidances, []);
    assert.equal(result.pacePreference, "unknown");
    assert.deepEqual(result.budgetSignals, []);
    assert.deepEqual(result.accommodationPreferences, []);
    assert.deepEqual(result.transportPreferences, []);
    assert.deepEqual(result.accessibilityNeeds, []);
    assert.deepEqual(result.scheduleConstraints, []);
    assert.equal(result.celebrationContext, null);
    assert.deepEqual(result.specialNotes, []);
    assert.deepEqual(result.extraContext, []);
    assert.equal(result.tripShape, "single_destination");
    assert.deepEqual(result.stops, []);
    assert.equal(result.countryTour, null);
  });

  it("preserves a day trip on its single requested calendar date", async () => {
    const result = await parseInput("Day trip to Portland, Oregon, USA on June 12, 2027. Two adults driving from Salem, interested in gardens.", {
      callAI: async () => JSON.stringify({
        destination: "Portland, Oregon", startDate: "2027-06-12", endDate: "2027-06-12",
      }),
    });
    assert.equal(result.startDate, "2027-06-12");
    assert.equal(result.endDate, result.startDate);
  });

  it("still corrects a reversed date range", async () => {
    const result = await parseInput("Visit Portland in June", {
      callAI: async () => JSON.stringify({
        destination: "Portland, Oregon", startDate: "2027-06-12", endDate: "2027-06-11",
      }),
    });
    assert.equal(result.endDate, "2027-06-19");
  });

  it("normalizes explicit day-count prompts to inclusive trip dates", async () => {
    const result = await parseInput("Five days in San Diego with a toddler and a dog", {
      clientDate: "2026-05-05",
      callAI: async () => JSON.stringify({
        destination: "San Diego, CA",
        suggestedDestinations: [],
        startDate: "2026-06-01",
        endDate: "2026-06-06",
        adults: 2,
        childrenAges: [2],
        pets: [{ type: "dog" }],
        vibe: "beach",
        tripShape: "single_destination",
        stops: [],
        countryTour: null,
        foodPreferences: { dietary: [], cuisines: [], avoidances: [], kidFoods: [], budget: null },
      }),
    });

    assert.equal(result.startDate, "2026-06-01");
    assert.equal(result.endDate, "2026-06-05");
  });

  const twoCityAI = (endDate) => async () => JSON.stringify({
    destination: "Orlando, FL and Miami, FL, USA",
    suggestedDestinations: [],
    startDate: "2026-12-22",
    endDate,
    adults: 2,
    childrenAges: [6],
    tripShape: "multi_stop",
    stops: [
      { name: "Orlando, FL", role: "must_visit", requestedNights: 4 },
      { name: "Miami, FL", role: "must_visit", requestedNights: 3 },
    ],
    countryTour: null,
  });

  it("adds up the days asked for in each city", async () => {
    const text = "4 days in Orlando and 3 days in Miami from dec 22 onwards. 2 adults and one child 6 years old";
    // Whatever end date the model returns, the trip is 4 + 3 = 7 days: Dec 22 to Dec 28.
    for (const modelEnd of ["2026-12-25", "2026-12-28", "2026-12-29"]) {
      const result = await parseInput(text, { clientDate: "2026-11-07", callAI: twoCityAI(modelEnd) });
      assert.equal(result.startDate, "2026-12-22");
      assert.equal(result.endDate, "2026-12-28", `model end ${modelEnd}`);
    }
  });

  it("never cuts a multi-city trip shorter than the stays asked for, whatever the wording", async () => {
    const texts = [
      "Orlando for 4 days and then Miami for 3 days starting December 22, 2 adults and a 6 year old",
      "4 nights in Orlando and 3 nights in Miami from dec 22",
      "Orlando 4 days, Miami 3 days, leaving Dec 22. Family of three with a six year old.",
      "Plan a 4 day trip to Orlando and add 3 days in Miami from dec 22",
    ];
    for (const text of texts) {
      const result = await parseInput(text, { clientDate: "2026-11-07", callAI: twoCityAI("2026-12-25") });
      assert.equal(result.endDate, "2026-12-28", text);
    }
  });

  it("counts a week alongside days in another city", async () => {
    const result = await parseInput("a week in Orlando and 3 days in Miami from dec 22", {
      clientDate: "2026-11-07",
      callAI: twoCityAI("2026-12-24"),
    });
    assert.equal(result.endDate, "2026-12-31");
  });
});

it("keeps Seattle and Vancouver when the model labels the trip United States", async () => {
  const result = await parseInput("June 12 and 13 in Seattle, Washington, USA, then June 14 and 15 in Vancouver, Canada by train.", {
    callAI: async () => JSON.stringify({
      destination: "United States", tripShape: "multi_stop", startDate: "2027-06-12", endDate: "2027-06-15",
      stops: [{ name: "Seattle", countryCode: "US" }, { name: "Vancouver", countryCode: "CA" }],
    }),
  });
  assert.equal(result.tripShape, "multi_stop");
  assert.deepEqual(result.stops.map(stop => [stop.name, stop.countryCode]), [["Seattle", "US"], ["Vancouver", "CA"]]);
  assert.deepEqual(result.transportPreferences, ["train"]);
});

it("drops a generated transfer label while preserving a named transit city", async () => {
  const result = await parseInput("Visit Seattle, connect in Bellingham, then visit Vancouver by train, June 12–15, 2027.", {
    callAI: async () => JSON.stringify({
      destination: "Seattle to Bellingham to Vancouver to Train transfer (Seattle ↔ Vancouver)",
      tripShape: "multi_stop", startDate: "2027-06-12", endDate: "2027-06-15",
      stops: [
        { name: "Seattle", countryCode: "US" },
        { name: "Bellingham", countryCode: "US", role: "transit" },
        { name: "Vancouver", countryCode: "CA" },
        { name: "Train transfer (Seattle ↔ Vancouver)", role: "suggested" },
      ],
    }),
  });
  assert.deepEqual(result.stops.map(stop => stop.name), ["Seattle", "Bellingham", "Vancouver"]);
  assert.equal(result.destination, "Seattle to Bellingham to Vancouver");
});

// NIT-301: the issue's own wording never says "USA", but a model label of "United States" with no stops
// was enough to swap in the California starter route (San Francisco, Monterey, ...).
describe("named cities are never replaced by a country starter route", () => {
  const DEFAULT_US = ["San Francisco", "Monterey", "Los Angeles", "San Diego"];
  const ai = (output) => async () => JSON.stringify({ startDate: "2027-06-12", endDate: "2027-06-15", ...output });
  const usLabel = { destination: "United States", tripShape: "country_tour", countryTour: { country: "United States", countryCode: "US" }, stops: [] };

  it("ignores a country the traveler never wrote", async () => {
    const result = await parseInput("June 12-15 2027 by train: Seattle June 12-13 and Vancouver BC June 14-15", { callAI: ai(usLabel) });
    assert.notEqual(result.tripShape, "country_tour");
    assert.ok(!result.stops.some(stop => DEFAULT_US.includes(stop.name)), JSON.stringify(result.stops));
  });

  it("does not let a country-only label fill in starter cities when the country is only a city qualifier", async () => {
    const text = "Two adults by train, June 12 to June 15, 2027 inclusive. Spend June 12 and 13 in Seattle, Washington, USA, then June 14 and 15 in Vancouver, British Columbia, Canada.";
    const result = await parseInput(text, { callAI: ai(usLabel) });
    assert.notEqual(result.tripShape, "country_tour");
    assert.equal(result.countryTour, null);
  });

  it("does not treat a cross-border trip as a one-country tour", async () => {
    const result = await parseInput("Train trip in USA and Canada June 12-15 2027, Seattle then Vancouver", { callAI: ai(usLabel) });
    assert.ok(!result.stops.some(stop => DEFAULT_US.includes(stop.name)), JSON.stringify(result.stops));
  });

  it("keeps named stops the model marked as suggestions, in order, as a route", async () => {
    const result = await parseInput("June 12-15 2027 by train: Seattle June 12-13 and Vancouver BC June 14-15", {
      callAI: ai({ ...usLabel, destination: "Seattle to Vancouver", stops: [{ name: "Seattle", role: "suggested" }, { name: "Vancouver", role: "suggested" }] }),
    });
    assert.equal(result.tripShape, "multi_stop");
    assert.deepEqual(result.stops.map(stop => [stop.name, stop.mustInclude]), [["Seattle", true], ["Vancouver", true]]);
  });

  it("still offers the starter route for a whole-country request", async () => {
    const result = await parseInput("two weeks in the USA, kids 5 and 8", { callAI: ai({ ...usLabel, stops: [] }) });
    assert.equal(result.tripShape, "country_tour");
    assert.deepEqual(result.stops.map(stop => stop.name), DEFAULT_US);
  });
});

describe("city-only wording", () => {
  const ai = async () => JSON.stringify({ destination: "Kyoto, Japan", startDate: "2027-10-04", endDate: "2027-10-06" });
  for (const text of [
    "Three days in Kyoto, Oct 4-6 2027, staying only in Kyoto",
    "Kyoto Oct 4-6 2027, no excursions please",
    "Kyoto Oct 4-6 2027, keep everything within the city",
    "Kyoto Oct 4-6 2027, we don't want to leave the city",
    "Kyoto Oct 4-6 2027, no side trips",
  ]) {
    it(`marks "${text}" as city-only`, async () => {
      assert.equal((await parseInput(text, { callAI: ai })).cityOnly, true);
    });
  }
  it("leaves an ordinary trip open to day trips", async () => {
    assert.equal((await parseInput("Kyoto Oct 4-6 2027 with a day trip to Nara", { callAI: ai })).cityOnly, false);
  });
});
