import test from "node:test";
import assert from "node:assert/strict";
import { familyFromTrip, withFamily } from "../../src/frontend/src/utils/familyProfile.js";

const trip = {
  parsed: {
    adults: 2,
    childrenAges: [4, 7],
    pets: [{ species: "dog", name: "Max", breed: "beagle" }],
  },
};

test("a trip's children and pets become the profile's family section, in the shape iOS decodes", () => {
  const family = familyFromTrip(trip, new Date("2026-12-05T17:00:00Z"));
  assert.deepEqual(family, {
    travelingWith: "2 adults, 2 children, 1 pet",
    kidsDetails: "Children aged 4 and 7",
    kidPreferences: "",
    petContext: "Max (beagle, dog)",
    notes: "",
    meta: { confidence: "high", sourceBasis: ["explicit_trip_input"], updatedAt: "2026-12-05T17:00:00.000Z" },
  });
});

test("a trip without children or pets has no family to save", () => {
  assert.equal(familyFromTrip({ parsed: { adults: 2, childrenAges: [], pets: [] } }), null);
  assert.equal(familyFromTrip(null), null);
});

test("assumed ages are not saved as the family's ages", () => {
  const family = familyFromTrip({ parsed: { adults: 1, childrenAges: [5], childrenAgesAssumed: true } });
  assert.equal(family.travelingWith, "1 adult, 1 child");
  assert.equal(family.kidsDetails, "1 child");
});

test("saving the family keeps the rest of an existing profile and its kid preferences", () => {
  const existing = {
    food: { cuisinesLiked: ["thai"] },
    family: { kidPreferences: "Loves trains", notes: "Nap after lunch" },
    profileSummary: "Foodies",
  };
  const merged = withFamily(existing, familyFromTrip(trip));
  assert.deepEqual(merged.food, { cuisinesLiked: ["thai"] });
  assert.equal(merged.profileSummary, "Foodies");
  assert.equal(merged.family.kidPreferences, "Loves trains");
  assert.equal(merged.family.notes, "Nap after lunch");
  assert.equal(merged.family.kidsDetails, "Children aged 4 and 7");
  assert.equal(existing.family.kidsDetails, undefined);
  assert.deepEqual(withFamily(null, familyFromTrip(trip)).family.petContext, "Max (beagle, dog)");
});
