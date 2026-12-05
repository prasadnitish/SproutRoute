// Turns the family typed into a trip prompt into the family section of an account profile. The shape
// matches what iOS decodes (FamilyContextProfile): every text field is present, even when empty, and meta follows
// ProfileSectionMeta in src/shared/types/profile.ts.

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function listAges(ages) {
  return ages.length === 1 ? String(ages[0]) : `${ages.slice(0, -1).join(", ")} and ${ages.at(-1)}`;
}

function describePet(pet) {
  const kind = [pet?.breed, pet?.species || pet?.type].filter(Boolean).join(", ");
  if (pet?.name) return kind ? `${pet.name} (${kind})` : pet.name;
  return kind || "pet";
}

export function familyFromTrip(tripData, now = new Date()) {
  const parsed = tripData?.parsed || {};
  const ages = (parsed.childrenAges || []).map(Number).filter((age) => Number.isFinite(age) && age >= 0 && age <= 18);
  const pets = Array.isArray(parsed.pets) ? parsed.pets : [];
  if (!ages.length && !pets.length) return null;
  const adults = Number(parsed.adults) || 0;
  const travelingWith = [
    adults && count(adults, "adult", "adults"),
    ages.length && count(ages.length, "child", "children"),
    pets.length && count(pets.length, "pet", "pets"),
  ].filter(Boolean).join(", ");
  // An age the planner assumed is not the family's age, so only the number of children is kept.
  const kidsDetails = !ages.length
    ? ""
    : parsed.childrenAgesAssumed
      ? count(ages.length, "child", "children")
      : `${ages.length === 1 ? "Child" : "Children"} aged ${listAges(ages)}`;
  return {
    travelingWith,
    kidsDetails,
    kidPreferences: "",
    petContext: pets.map(describePet).join("; "),
    notes: "",
    meta: { confidence: "high", sourceBasis: ["explicit_trip_input"], updatedAt: now.toISOString() },
  };
}

// Replaces who is in the family and keeps everything else, including notes the family wrote earlier.
export function withFamily(profile, family) {
  const previous = profile?.family || {};
  return {
    ...(profile || {}),
    family: {
      ...family,
      kidPreferences: previous.kidPreferences || family.kidPreferences,
      notes: previous.notes || family.notes,
    },
  };
}
