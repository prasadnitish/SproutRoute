import test from "node:test";
import assert from "node:assert/strict";

import { parseInput } from "../../src/backend/services/parseInput.js";
import { sanitizeRouteIntent } from "../../src/backend/services/inputSafety.js";
import { allocateRoute } from "../../src/backend/services/routeAllocator.js";
import { textAsksForRail } from "../../src/backend/services/railPreference.js";

// NIT-302: a train request only survived when the first preference was exactly "train", so the model's own
// wording ("Train between cities", "Eurostar") or a prompt like "take the train" fell back to flights.
const route = transportPreferences => allocateRoute(sanitizeRouteIntent({
  tripShape: "multi_stop", startDate: "2027-09-06", endDate: "2027-09-09", transportPreferences,
  stops: [{ name: "Paris", countryCode: "FR" }, { name: "Brussels", countryCode: "BE" }, { name: "Amsterdam", countryCode: "NL" }],
}));
const modes = result => result.transitLegs.map(leg => leg.mode);

for (const preferences of [["Train between cities"], ["Walkable neighborhoods", "rail"], ["Eurostar"], ["TRAIN"]]) {
  test(`keeps rail legs when the preferences say ${JSON.stringify(preferences)}`, () => {
    assert.deepEqual(modes(route(preferences)), ["train", "train"]);
  });
}

test("a traveler who rules out trains does not get rail legs forced", () => {
  assert.notDeepEqual(modes(route(["no trains"])), ["train", "train"]);
});

for (const text of [
  "Paris, Brussels and Amsterdam, September 6-9 2027. We'll take the train between cities.",
  "Paris then Brussels then Amsterdam Sept 6-9 2027, Eurostar where we can",
  "Paris, Brussels, Amsterdam Sept 6-9 2027 traveling on the train",
]) {
  test(`reads rail from "${text}"`, async () => {
    const result = await parseInput(text, {
      callAI: async () => JSON.stringify({
        destination: "Paris to Brussels to Amsterdam", tripShape: "multi_stop", startDate: "2027-09-06", endDate: "2027-09-09",
        stops: [{ name: "Paris" }, { name: "Brussels" }, { name: "Amsterdam" }], transportPreferences: [],
      }),
    });
    assert.equal(result.transportPreferences[0], "train");
  });
}

test("a rail word the traveler rules out is not a request for trains", () => {
  for (const text of [
    "Paris then Brussels then Amsterdam. Avoid Eurostar; we prefer flights",
    "No Eurostar; we want to fly",
    "Do not take the train",
    "We don't want to travel by train",
  ]) assert.equal(textAsksForRail(text), false, text);
  assert.equal(textAsksForRail("We don't want to fly, so we will take the train"), true);
  assert.equal(textAsksForRail("Travel by train with no stroller"), true);
  assert.equal(textAsksForRail("Two adults with no children traveling by train from Seattle to Vancouver"), true);
  assert.equal(textAsksForRail("We'd rather not travel by train"), false);
});
