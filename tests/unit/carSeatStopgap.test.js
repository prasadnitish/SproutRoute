/**
 * Car seat stopgap (NEW-1, NEW-2, NEW-14 in the Nov 2026 review).
 *
 * The app usually sends only ages. When height or weight decides the seat,
 * the card must name the options instead of one stage, and lean to the more
 * protective one. These tests pin that behavior; the rule values themselves
 * still need owner review against official sources.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { getCarSeatGuidance } from "../../src/backend/services/safetyRules.js";

async function labelFor(input) {
  const result = await getCarSeatGuidance(input);
  return { result, child: result.results[0], label: result.results[0].requiredRestraintLabel };
}

// ── US state rules ───────────────────────────────────────────────────────────

test("Tennessee age 8 without height names booster and seat belt, not seat belt alone", async () => {
  const { label, child } = await labelFor({
    jurisdictionCode: "TN",
    destination: "Nashville, Tennessee",
    children: [{ id: "c1", age: 8 }],
  });
  assert.notEqual(label, "Seat belt");
  assert.match(label, /booster/i);
  assert.match(label, /seat belt/i);
  assert.match(label, /height|weight/i);
  assert.equal(child.requiredRestraint, "booster", "Unsure answers lean to the more protective stage");
});

test("Tennessee age 8 at 60 in tall still gets a plain seat belt answer", async () => {
  const { label } = await labelFor({
    jurisdictionCode: "TN",
    destination: "Nashville, Tennessee",
    children: [{ id: "c1", age: 8, weightLb: 70, heightIn: 60 }],
  });
  assert.equal(label, "Seat belt");
});

// ── EU baseline (France) ─────────────────────────────────────────────────────

test("France age 3 without weight is not told to use a booster", async () => {
  const { label } = await labelFor({
    destination: "Paris, France",
    countryCode: "FR",
    children: [{ id: "c1", age: 3 }],
  });
  assert.notEqual(label, "Booster seat with seat belt (Group 2/3)");
  assert.match(label, /harness/i);
  assert.match(label, /height|weight/i);
});

test("France age 8 without weight says size decides", async () => {
  const { label } = await labelFor({
    destination: "Paris, France",
    countryCode: "FR",
    children: [{ id: "c1", age: 8 }],
  });
  assert.notEqual(label, "Booster seat with seat belt (Group 2/3)");
  assert.match(label, /height|weight/i);
});

test("France 10 months stays rear-facing only", async () => {
  const { label } = await labelFor({
    destination: "Paris, France",
    countryCode: "FR",
    children: [{ id: "c1", ageMonths: 10 }],
  });
  assert.match(label, /rear-facing/i);
});

// ── United Kingdom ───────────────────────────────────────────────────────────

test("UK age 4 without height says size decides, until 12 years or 135 cm", async () => {
  const { label } = await labelFor({
    destination: "London, United Kingdom",
    countryCode: "GB",
    children: [{ id: "c1", age: 4 }],
  });
  assert.notEqual(label, "Booster seat with seat belt or high-back booster");
  assert.match(label, /height|weight/i);
  assert.match(label, /135 cm/);
  assert.match(label, /12/);
});

test("UK age 13 gets the adult seat belt", async () => {
  const { label } = await labelFor({
    destination: "London, United Kingdom",
    countryCode: "GB",
    children: [{ id: "c1", age: 13 }],
  });
  assert.match(label, /seat belt/i);
});

// ── Australia ────────────────────────────────────────────────────────────────

test("Australia age 3 does not claim rear-facing is required to age 4", async () => {
  const { result, label, child } = await labelFor({
    destination: "Sydney, Australia",
    countryCode: "AU",
    children: [{ id: "c1", age: 3 }],
  });
  const text = `${label} ${child.rationale} ${result.message}`;
  assert.doesNotMatch(text, /rear-facing until age 4/i);
  assert.match(label, /harness/i);
});

test("Australia 4 months is rear-facing", async () => {
  const { label } = await labelFor({
    destination: "Sydney, Australia",
    countryCode: "AU",
    children: [{ id: "c1", ageMonths: 4 }],
  });
  assert.match(label, /rear-facing/i);
});

// ── Canada ───────────────────────────────────────────────────────────────────

test("Canada age 8 without height is not told to use a seat belt", async () => {
  const { label } = await labelFor({
    destination: "Toronto, Ontario, Canada",
    countryCode: "CA",
    children: [{ id: "c1", age: 8 }],
  });
  assert.notEqual(label, "Seat belt");
  assert.match(label, /booster/i);
  assert.match(label, /province/i);
});
