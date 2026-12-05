import test from "node:test";
import assert from "node:assert/strict";
import { getDestinationPostcards } from "../../src/frontend/src/utils/destinationPhotos.js";

for (const [destination, vibe, keys] of [
  ["Seattle, WA", "beach", ["seattle", "nature"]],
  ["Maui, Hawaii", "rainy", ["beach"]],
  ["Portland, Maine", "rainy", []],
  ["Iceland", "beach getaway", []],
  ["Zion National Park", "cruise", []],
  ["Pacific Palisades, California", "rain", []],
  ["", "beach", []],
  ["Portland", "rain", []],
  ["Boston, MA", "camping", ["city"]],
  ["Seattle, TX", "rain", []],
  ["Seattle to Paris", "rain", []],
  ["Portland, OR, USA", "coffee", ["nature"]],
  ["Vancouver, BC, Canada", "beach", ["nature"]],
  ["Banff National Park, Alberta, Canada", "", ["nature"]],
  ["San Diego, CA", "", ["beach"]],
  ["Brooklyn, NY", "", ["city"]],
]) {
  test(`postcards follow destination geography for ${destination}`, () => {
    assert.deepEqual(getDestinationPostcards({ destination, vibe }).map(card => card.key), keys);
  });
}
