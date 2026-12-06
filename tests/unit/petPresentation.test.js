import test from "node:test";
import assert from "node:assert/strict";
import { petBadge, petSafetyDisclaimer } from "../../src/frontend/src/utils/petPresentation.js";

// NIT-316: the itinerary's pet flag is the model's guess, so it must not read as a fact.
test("a pet-friendly guess asks the family to check the venue's rules", () => {
  assert.deepEqual(petBadge(true), { label: "Check pet rules", tone: "check" });
});

test("a no-pets flag still warns", () => {
  assert.deepEqual(petBadge(false), { label: "No pets", tone: "warn" });
});

test("no flag shows no badge", () => {
  assert.equal(petBadge(undefined), null);
});

// NIT-321: a US trip has no destination country to check with.
test("disclaimer names only what the card covers", () => {
  assert.equal(
    petSafetyDisclaimer({ hasAirlineData: true, hasEntryData: false }),
    "Policies change frequently. Verify with your airline before travel.",
  );
  assert.equal(
    petSafetyDisclaimer({ hasAirlineData: true, hasEntryData: true }),
    "Policies change frequently. Verify with your airline and destination country before travel.",
  );
  assert.equal(
    petSafetyDisclaimer({ hasAirlineData: false, hasEntryData: true }),
    "Policies change frequently. Verify with your destination country before travel.",
  );
  assert.equal(
    petSafetyDisclaimer({ hasAirlineData: false, hasEntryData: false }),
    "Policies change frequently. Verify local rules before travel.",
  );
});
