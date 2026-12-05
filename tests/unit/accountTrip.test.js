import test from "node:test";
import { buildSharedTripSnapshot } from "../../src/shared/shareSnapshot.js";
import assert from "node:assert/strict";
import {
  accountTripDraft,
  readTripDraft,
  stageTripDraft,
  shareHandoff,
} from "../../src/frontend/src/utils/accountTrip.js";

const data = {
  parsed: { destination: "Seattle", rawText: "private" },
  scheduledItinerary: [
    {
      scheduled: [
        {
          name: "Park",
          placeId: "abc",
          rating: 4.7,
          latitude: 9,
          enriched: { address: "Precise" },
        },
      ],
    },
  ],
};
test("account save preserves place IDs and excludes enrichment, coordinates and original prompt", () => {
  const draft = accountTripDraft(data);
  assert.equal(
    draft.snapshot.tripData.scheduledItinerary[0].scheduled[0].placeId,
    "abc",
  );
  assert.doesNotMatch(JSON.stringify(draft), /Precise|rating|latitude|private/);
  assert.equal(accountTripDraft(data, draft.id).id, draft.id);
});
test("a pending save survives sign-in and expires after an hour", () => {
  const values = new Map();
  const store = {
    setItem: (k, v) => values.set(k, v),
    getItem: (k) => values.get(k),
    removeItem: (k) => values.delete(k),
  };
  const draft = accountTripDraft(data);
  stageTripDraft(draft, store, 0);
  assert.deepEqual(readTripDraft(store, 100), draft);
  assert.equal(readTripDraft(store, 3600001), null);
});
test("handoff tokens stay separate from share links and malformed fragments fail closed", () => {
  const token = "a".repeat(43);
  assert.deepEqual(shareHandoff("#mcp=" + token), { token, mcp: true });
  assert.deepEqual(shareHandoff("#" + token), { token, mcp: false });
  assert.equal(shareHandoff("#mcp=x"), null);
});

test("a private account save keeps the family, stop prose, notes, tips and safety data", () => {
  const full = {
    parsed: {
      destination: "San Diego",
      adults: 2,
      childrenAges: [4],
      vibe: "beach",
      pets: [{ species: "dog", name: "Max" }],
      rawText: "private",
    },
    tripPlan: {
      overview: "A relaxed long weekend.",
      tips: ["Bring sunscreen."],
      dailyItinerary: [{ day: 1, notes: "Easy first day.", activities: [] }],
    },
    scheduledItinerary: [
      {
        day: 1,
        notes: "Includes off-leash play.",
        scheduled: [
          {
            name: "Coronado Beach",
            description: "Wide sandy beach.",
            whyRecommended: "Flat sand for a 4-year-old.",
            whatItIs: "A wide public beach.",
            timingTip: "Go before 10 AM.",
            latitude: 9,
            enriched: { address: "Precise" },
          },
          { name: "Lunch", isMeal: true, note: "Kids menu." },
        ],
      },
    ],
    safetyData: { emergencyNumber: "911", healthTips: ["Stay hydrated."] },
    carSeatData: { status: "ok", results: [{ age: 4, requiredRestraint: "Forward-facing" }] },
    petSafetyData: { airlines: [{ name: "Alaska", eligible: true }] },
  };
  const { tripData } = accountTripDraft(full).snapshot;
  assert.deepEqual(tripData.parsed.childrenAges, [4]);
  assert.equal(tripData.parsed.adults, 2);
  assert.equal(tripData.parsed.vibe, "beach");
  assert.equal(tripData.parsed.pets[0].species, "dog");
  const [beach, lunch] = tripData.scheduledItinerary[0].scheduled;
  assert.equal(beach.description, "Wide sandy beach.");
  assert.equal(beach.whyRecommended, "Flat sand for a 4-year-old.");
  assert.equal(beach.whatItIs, "A wide public beach.");
  assert.equal(beach.timingTip, "Go before 10 AM.");
  assert.equal(lunch.note, "Kids menu.");
  assert.equal(tripData.scheduledItinerary[0].notes, "Includes off-leash play.");
  assert.equal(tripData.tripPlan.dailyItinerary[0].notes, "Easy first day.");
  assert.equal(tripData.tripPlan.overview, "A relaxed long weekend.");
  assert.deepEqual(tripData.tripPlan.tips, ["Bring sunscreen."]);
  assert.deepEqual(tripData.safetyData, full.safetyData);
  assert.deepEqual(tripData.carSeatData, full.carSeatData);
  assert.deepEqual(tripData.petSafetyData, full.petSafetyData);
  assert.doesNotMatch(JSON.stringify(tripData), /Precise|latitude|"private"/);
});

test("a deleted account is confirmed once, on the next page load", async () => {
  const { markAccountDeleted, takeAccountDeleted } = await import("../../src/frontend/src/utils/accountTrip.js");
  const values = new Map();
  const store = {
    setItem: (k, v) => values.set(k, v),
    getItem: (k) => values.get(k) ?? null,
    removeItem: (k) => values.delete(k),
  };
  assert.equal(takeAccountDeleted(store), null);
  markAccountDeleted(0, store);
  assert.deepEqual(takeAccountDeleted(store), { stillShared: 0 });
  assert.equal(takeAccountDeleted(store), null);
  markAccountDeleted(2, store);
  assert.deepEqual(takeAccountDeleted(store), { stillShared: 2 });
});

test("a trip already in the account reads as saved and offers an update", async () => {
  const { saveLabels } = await import("../../src/frontend/src/utils/accountTrip.js");
  assert.deepEqual(saveLabels(new Set(), "a"), { header: "Save trip", action: "Save to this account" });
  assert.deepEqual(saveLabels(new Set(["a"]), "a"), { header: "Saved", action: "Update saved trip" });
});

test("a long trip that is too big for a public link can still be saved privately", () => {
  const stop = (n) => ({ name: `Stop ${n}`, description: "x".repeat(80), whyRecommended: "y".repeat(80) });
  const days = Array.from({ length: 30 }, (_, d) => ({ day: d + 1, scheduled: Array.from({ length: 8 }, (_, n) => stop(n)) }));
  const big = { parsed: { destination: "Kyoto" }, scheduledItinerary: days, tripPlan: { dailyItinerary: days.map((d) => ({ ...d, activities: d.scheduled })) } };
  const bytes = new TextEncoder().encode(JSON.stringify(accountTripDraft(big).snapshot)).length;
  assert.ok(bytes > 128 * 1024 && bytes <= 200000, String(bytes));
  assert.throws(() => buildSharedTripSnapshot(big, { projectActivity: (a) => a }), /too large to share/);
});

test("the save size is measured as Postgres prints jsonb, with spaces after colons and commas", async () => {
  const { jsonbTextBytes } = await import("../../src/frontend/src/utils/accountTrip.js");
  assert.equal(jsonbTextBytes({ a: [1, 2], b: { c: "é" }, d: undefined }), '{"a": [1, 2], "b": {"c": "é"}}'.length + 1);
  // Under 200,000 bytes as compact JSON, over it as jsonb text.
  const stop = (i) => ({ name: `S${i}`, description: "x".repeat(110), whyRecommended: "y".repeat(110) });
  const days = Array.from({ length: 30 }, (_, d) => ({ day: d + 1, scheduled: Array.from({ length: 8 }, (_, i) => stop(i)) }));
  const big = { parsed: { destination: "Kyoto" }, scheduledItinerary: days, tripPlan: { dailyItinerary: days.map((d) => ({ ...d, activities: d.scheduled })) } };
  const compact = buildSharedTripSnapshot(big, { projectActivity: (a) => a, maxBytes: Infinity });
  assert.ok(JSON.stringify(compact).length < 200000);
  assert.throws(() => accountTripDraft(big), /too large to save/);
});
