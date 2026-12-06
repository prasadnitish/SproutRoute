// Spot checks of state car seat rules against the statutes read on 2026-12-05.
// Each case names the statute it reflects; see sourceUrl in src/backend/data/carSeatRules.js.
import test from "node:test";
import assert from "node:assert/strict";
import { getCarSeatGuidance } from "../../src/backend/services/safetyRules.js";
import { CAR_SEAT_RULES } from "../../src/backend/data/carSeatRules.js";
import { carSeatCard } from "../../src/frontend/src/utils/carSeatPresentation.js";

async function row(jurisdictionCode, child) {
  const result = await getCarSeatGuidance({ jurisdictionCode, children: [{ id: "c", ...child }] });
  return result.results[0];
}

test("Alabama allows the seat belt from age 6 (Ala. Code § 32-5-222)", async () => {
  assert.equal((await row("AL", { age: 6 })).requiredRestraintLabel, "Seat belt");
  assert.equal((await row("AL", { age: 5 })).requiredRestraintLabel, "Booster seat");
});

test("Wyoming requires a restraint, in a back seat, until age 9 (Wyo. Stat. § 31-5-1303)", async () => {
  const eight = await row("WY", { age: 8 });
  assert.equal(eight.requiredRestraintLabel, "Car seat or booster seat");
  assert.equal(eight.seatPosition, "rear_seat_required_under_9");
  assert.equal((await row("WY", { age: 9 })).requiredRestraintLabel, "Seat belt");
});

test("Connecticut keeps a booster until 8 and 60 lb (Conn. Gen. Stat. § 14-100a)", async () => {
  assert.equal((await row("CT", { age: 8, weightLb: 55, heightIn: 52 })).requiredRestraintLabel, "Booster seat");
  assert.equal((await row("CT", { age: 8, weightLb: 62, heightIn: 52 })).requiredRestraintLabel, "Seat belt");
});

test("Washington keeps a booster until 4'9\" whatever the age (RCW 46.61.687)", async () => {
  assert.equal((await row("WA", { age: 10, weightLb: 70, heightIn: 55 })).requiredRestraintLabel, "Booster seat");
  assert.equal((await row("WA", { age: 10, weightLb: 70, heightIn: 58 })).requiredRestraintLabel, "Seat belt");
});

test("every state's sourceUrl was checked, except Arkansas which could not be", () => {
  for (const [code, rules] of Object.entries(CAR_SEAT_RULES)) {
    if (code === "AR") continue;
    assert.equal(rules.lastUpdated, "2026-12-05", code);
    assert.ok(rules.citationSnippet, `${code} names its statute`);
  }
});

test("the card names the under-13 back seat rule", async () => {
  const result = await getCarSeatGuidance({ jurisdictionCode: "MN", children: [{ id: "c", age: 10 }] });
  assert.match(JSON.stringify(carSeatCard(result)), /Back seat required under age 13/);
});
