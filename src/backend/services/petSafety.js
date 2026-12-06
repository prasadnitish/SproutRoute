/**
 * petSafety.js — Pet travel safety orchestrator
 *
 * Combines airline eligibility checks, international entry rules,
 * breed ban detection, and timeline warnings into a single structured response.
 *
 * Follows the DI pattern from safetyRules.js for testability.
 *
 * Authority model: static data is authoritative, AI is advisory.
 * Static database is the single source of truth for hard facts.
 */

import { checkAllAirlines } from "../data/petAirlineRules.js";
import {
  getEntryRules,
  getTimelineWarning,
  isBannedBreed,
} from "../data/petEntryRules.js";

/**
 * Get comprehensive pet travel guidance combining airline rules and entry requirements.
 *
 * @param {object[]} pets — Array of pet objects { type, name, breed, weightLbs, specialNeeds }
 * @param {object} options — { destination, travelMode, countryCode, startDate }
 * @param {object} deps — Dependency injection for testing
 * @returns {object} Structured pet travel guidance
 */
export async function getPetTravelGuidance(
  pets,
  { destination, travelMode, countryCode, startDate } = {},
  deps = {},
) {
  const {
    checkAllAirlinesFn = checkAllAirlines,
    getEntryRulesFn = getEntryRules,
    getTimelineWarningFn = getTimelineWarning,
    isBannedBreedFn = isBannedBreed,
  } = deps;

  // Empty pets array: return empty result
  if (!Array.isArray(pets) || pets.length === 0) {
    return {
      airlineGuidance: null,
      entryRequirements: null,
    };
  }

  // The server defaults a missing country to US, so no code means a domestic trip.
  const international = String(countryCode || "US").toUpperCase() !== "US";

  // 1. Airline guidance (only for fly mode)
  let airlineGuidance = null;
  if (travelMode === "fly") {
    airlineGuidance = pets.map((pet) => {
      const airlines = checkAllAirlinesFn(pet, { international });
      return {
        pet: pet.name || `${pet.type} (${pet.breed || "unknown breed"})`,
        airlines,
      };
    });
  }

  // 2. Entry requirements by country code
  const entryRules = getEntryRulesFn(countryCode);
  let entryRequirements = null;

  if (entryRules) {
    // Check for banned breeds across all pets
    const breedWarnings = [];
    for (const pet of pets) {
      if (pet.breed && isBannedBreedFn(pet.breed, entryRules)) {
        const petLabel = pet.name || `${pet.type}`;
        breedWarnings.push(
          `${petLabel} (${pet.breed}) may be banned or restricted in ${entryRules.countryName}. Check with authorities before traveling.`,
        );
      }
    }

    // Check timeline warning
    let timelineWarning = null;
    if (startDate) {
      const tripDate = new Date(startDate);
      if (!isNaN(tripDate.getTime())) {
        timelineWarning = getTimelineWarningFn(entryRules, tripDate);
      }
    }

    entryRequirements = {
      country: entryRules.countryName,
      microchipRequired: entryRules.microchipRequired,
      rabiesVaccine: entryRules.rabiesVaccineRequired
        ? `Required${entryRules.rabiesWaitDays > 0 ? `, administered ${entryRules.rabiesWaitDays}+ days before travel` : ""}`
        : "Not required",
      quarantine: entryRules.quarantine,
      quarantineDays: entryRules.quarantineDays || 0,
      bannedBreeds: entryRules.bannedBreeds || [],
      healthCertificate: entryRules.healthCertificate,
      advanceNoticeDays: entryRules.advanceNoticeDays,
      additionalTests: entryRules.additionalTests || [],
      notes: entryRules.notes,
      source: entryRules.source,
      breedWarnings: breedWarnings.length > 0 ? breedWarnings : null,
      timelineWarning,
    };
  }

  // 3. Drive-mode safety tips (always useful)
  const driveTips = [];
  if (travelMode === "drive") {
    driveTips.push("Never leave pets in a parked car — temperatures can rise 20°F in 10 minutes");
    driveTips.push("Stop every 2-3 hours for water, bathroom breaks, and stretching");
    driveTips.push("Use a pet seatbelt harness or secured carrier for safety");
    driveTips.push("Bring a travel water bowl, familiar blanket, and pet first-aid kit");
    for (const pet of pets) {
      if (pet.ageMonths != null && pet.ageMonths < 6) {
        driveTips.push(`Puppies under 6 months may get carsick — consult your vet before long drives`);
        break;
      }
    }
  }

  // 4. General local ordinance tips
  const localTips = [];
  localTips.push("Check hotel/Airbnb pet policies and fees before booking");
  localTips.push("Research local leash laws — many cities require leashes in public areas");
  localTips.push("Locate emergency vet clinics near your destination before you go");
  // The geocoder sends "City, County, State, Country"; the tip only needs the city.
  const city = String(destination || "").split(",")[0].trim();
  if (city) {
    localTips.push(`Search "${city} dog-friendly restaurants and parks" for pet-welcoming venues`);
  }

  return {
    airlineGuidance,
    entryRequirements,
    driveTips: driveTips.length > 0 ? driveTips : null,
    localTips,
  };
}
