import { buildSharedTripSnapshot } from "../../../shared/shareSnapshot.js";

const pendingKey = "sprout:pendingAccountTrip";
const permittedFields = new Set([
  "id",
  "placeId",
  "place_id",
  "googlePlaceId",
  "name",
  "title",
  "category",
  "duration",
  "scheduledStart",
  "scheduledEnd",
  "kidFriendly",
  "petFriendly",
  "timeOfDay",
  "isMeal",
  "mealType",
  "locked",
  "description",
  "whatItIs",
  "whyRecommended",
  "timingTip",
  "note",
]);
// The account copy is private to its owner, so it keeps the family details and
// generated prose that public share links drop. Never the raw prompt.
const parsedFields = ["adults", "childrenAges", "childrenAgesAssumed", "vibe"];
const petFields = ["name", "species", "type", "breed", "size", "weightLbs"];
const MAX_BYTES = 200000;

// The database limits octet_length(snapshot::text), and Postgres prints jsonb with a space after each
// colon and comma, so measure the same text rather than compact JSON.
function jsonbText(value) {
  if (Array.isArray(value)) return `[${value.map((item) => (item === undefined ? "null" : jsonbText(item))).join(", ")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .map(([key, item]) => `${JSON.stringify(key)}: ${jsonbText(item)}`)
      .join(", ")}}`;
  return JSON.stringify(value) ?? "null";
}

export function jsonbTextBytes(value) {
  return new TextEncoder().encode(jsonbText(value)).length;
}

function plain(value) {
  return value == null ? undefined : JSON.parse(JSON.stringify(value));
}

function pickPrimitives(value, keys) {
  return Object.fromEntries(
    keys
      .filter((key) => ["string", "number", "boolean"].includes(typeof value?.[key]))
      .map((key) => [key, value[key]]),
  );
}

function keepDayNotes(savedDays, sourceDays) {
  savedDays.forEach((day, index) => {
    const notes = sourceDays?.[index]?.notes;
    if (typeof notes === "string") day.notes = notes;
  });
}

function savedActivity(stop) {
  if (typeof stop === "string") return stop;
  return Object.fromEntries(
    Object.entries(stop || {}).filter(
      ([key, value]) =>
        permittedFields.has(key) &&
        ["string", "number", "boolean"].includes(typeof value),
    ),
  );
}

export function accountTripDraft(data, id = crypto.randomUUID()) {
  const snapshot = buildSharedTripSnapshot(data, {
    projectActivity: savedActivity,
    maxBytes: Infinity, // checked below, once safety data is added
  });
  for (const day of [
    ...snapshot.tripData.scheduledItinerary,
    ...snapshot.tripData.tripPlan.dailyItinerary,
  ]) {
    for (const meal of Object.values(day.meals || {}))
      if (meal && typeof meal === "object") delete meal.address;
  }
  const { tripData } = snapshot;
  const parsed = { ...data?.trip, ...data?.parsed };
  Object.assign(tripData.parsed, pickPrimitives(parsed, parsedFields));
  if (Array.isArray(parsed.childrenAges))
    tripData.parsed.childrenAges = parsed.childrenAges.filter(Number.isFinite);
  if (Array.isArray(parsed.pets))
    tripData.parsed.pets = parsed.pets.map((pet) => pickPrimitives(pet, petFields));
  keepDayNotes(tripData.scheduledItinerary, data?.scheduledItinerary);
  keepDayNotes(tripData.tripPlan.dailyItinerary, data?.tripPlan?.dailyItinerary);
  if (typeof data?.tripPlan?.overview === "string")
    tripData.tripPlan.overview = data.tripPlan.overview;
  tripData.tripPlan.tips = plain(data?.tripPlan?.tips) || [];
  for (const key of ["safetyData", "carSeatData", "petSafetyData"])
    if (data?.[key]) tripData[key] = plain(data[key]);
  if (jsonbTextBytes(snapshot) > MAX_BYTES)
    throw Object.assign(new Error("This trip is too large to save."), { code: "SHARE_INVALID" });
  return { id, destination: tripData.trip.destination, snapshot };
}

export function stageTripDraft(
  draft,
  storage = sessionStorage,
  now = Date.now(),
) {
  storage.setItem(
    pendingKey,
    JSON.stringify({ draft, expires: now + 3600000 }),
  );
}

export function clearTripDraft(storage = sessionStorage) {
  storage.removeItem(pendingKey);
}

export function readTripDraft(storage = sessionStorage, now = Date.now()) {
  try {
    const pending = JSON.parse(storage.getItem(pendingKey));
    if (pending?.expires > now && pending.draft?.snapshot?.schemaVersion === 1)
      return pending.draft;
    clearTripDraft(storage);
  } catch {
    /* Unavailable storage or expired draft. */
  }
  return null;
}

export function shareHandoff(fragment) {
  const match = /^#(mcp=)?([A-Za-z0-9_-]{43})$/.exec(fragment);
  return match ? { token: match[2], mcp: Boolean(match[1]) } : null;
}

// Deleting an account signs out, which reloads the page. This carries the
// confirmation across that reload, once.
const deletedKey = "sprout:accountDeleted";
export function markAccountDeleted(stillShared = 0, storage = sessionStorage) {
  try { storage.setItem(deletedKey, String(stillShared)); } catch { /* storage unavailable */ }
}
export function takeAccountDeleted(storage = sessionStorage) {
  try {
    const value = storage.getItem(deletedKey);
    storage.removeItem(deletedKey);
    const stillShared = Number(value);
    return value === null || !Number.isInteger(stillShared) ? null : { stillShared };
  } catch {
    return null;
  }
}

// Button text for a trip this session saved to, or opened from, the account.
export function saveLabels(savedIds, id) {
  return savedIds.has(id)
    ? { header: "Saved", action: "Update saved trip" }
    : { header: "Save trip", action: "Save to this account" };
}
