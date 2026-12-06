// Wording for the pet badges and the pet safety card.

// An activity's petFriendly flag is the model's guess, not a checked venue rule,
// so a "yes" only prompts the family to check. A "no" still warns.
export function petBadge(petFriendly) {
  if (petFriendly === true) return { label: "Check pet rules", tone: "check" };
  if (petFriendly === false) return { label: "No pets", tone: "warn" };
  return null;
}

// Name only the parties the card shows rules for: a US trip has no destination country.
export function petSafetyDisclaimer({ hasAirlineData, hasEntryData }) {
  const check = hasAirlineData && hasEntryData ? "Verify with your airline and destination country"
    : hasAirlineData ? "Verify with your airline"
      : hasEntryData ? "Verify with your destination country"
        : "Verify local rules";
  return `Policies change frequently. ${check} before travel.`;
}
