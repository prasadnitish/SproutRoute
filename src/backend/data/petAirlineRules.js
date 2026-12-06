/**
 * petAirlineRules.js — Static airline pet policy database
 *
 * Covers 6 major US carriers with verified policy data.
 * Follows the carSeatRules.js pattern: static data + pure lookup functions.
 *
 * IMPORTANT: All policy data requires human review against official airline
 * websites before production use. Policies change frequently.
 *
 * Last verified: 2026-03-27. Rows marked lastChecked were re-read against the
 * airline's own pages on that date; see `source`.
 */

// --- Brachycephalic (snub-nosed) breeds banned from cargo by most carriers ---
const BRACHYCEPHALIC_BREEDS = [
  "Affenpinscher",
  "American Bully",
  "Boston Terrier",
  "Boxer",
  "Brussels Griffon",
  "Bulldog",
  "English Bulldog",
  "French Bulldog",
  "Japanese Chin",
  "King Charles Spaniel",
  "Cavalier King Charles Spaniel",
  "Lhasa Apso",
  "Pekingese",
  "Pug",
  "Shar-Pei",
  "Shih Tzu",
  "Tibetan Spaniel",
];

// --- Common banned/restricted breeds across carriers ---
const COMMONLY_BANNED_BREEDS = [
  "Pit Bull",
  "Pit Bull Terrier",
  "American Pit Bull Terrier",
  "American Staffordshire Terrier",
  "Staffordshire Bull Terrier",
  "Rottweiler",
  "Doberman Pinscher",
  "Cane Corso",
  "Presa Canario",
  "Dogo Argentino",
  "Fila Brasileiro",
  "Japanese Tosa",
  "Wolf Hybrid",
];

/**
 * Static airline pet policy data for 6 major US carriers.
 *
 * Data sources are listed per carrier in the `source` field.
 * All fees are per direction (one-way) unless noted otherwise.
 * Weight limits are for pet + carrier combined (cabin).
 */
const AIRLINE_RULES = [
  {
    carrier: "Delta",
    carrierCode: "DL",
    cabinAllowed: true,
    cabinMaxWeightLbs: 20,
    cabinFee: "$150 each way",
    cabinCarrierDimensions: "Soft-sided, fits under seat: 18\" x 11\" x 11\"",
    cargoAllowed: false,
    cargoFee: "Not offered to the public (active U.S. military and State Department staff on orders only)",
    bannedBreeds: [...COMMONLY_BANNED_BREEDS],
    brachycephalicBan: true,
    tempRestrictions: "N/A (cargo not offered to the public)",
    healthCertDays: 10,
    minAgeWeeks: 8,
    catAllowed: true,
    smallAnimalAllowed: false,
    source: "https://www.delta.com/us/en/pet-travel/overview",
    cargoSource: "https://www.delta.com/us/en/pet-travel/shipping-your-pet",
    lastChecked: "2026-12-05",
  },
  {
    carrier: "United",
    carrierCode: "UA",
    cabinAllowed: true,
    cabinMaxWeightLbs: 25,
    cabinFee: "$150 each way",
    cabinCarrierDimensions: "Soft-sided, fits under seat: 18\" x 11\" x 11\"",
    cargoAllowed: false,
    cargoFee: "Not offered to the public (active U.S. military and State Department staff on orders only)",
    bannedBreeds: [...COMMONLY_BANNED_BREEDS],
    brachycephalicBan: true,
    tempRestrictions: "N/A (cargo not offered to the public)",
    healthCertDays: 10,
    minAgeWeeks: 8,
    catAllowed: true,
    smallAnimalAllowed: false,
    source: "https://www.united.com/en/us/fly/travel/traveling-with-pets.html",
    lastChecked: "2026-12-05",
  },
  {
    carrier: "American Airlines",
    carrierCode: "AA",
    cabinAllowed: true,
    cabinMaxWeightLbs: 20,
    cabinFee: "$150 each way",
    cabinCarrierDimensions: "Soft-sided, fits under seat: 19\" x 13\" x 9\"",
    cargoAllowed: false,
    cargoFee: "Not offered to the public (active U.S. military and State Department staff on orders only)",
    bannedBreeds: [...COMMONLY_BANNED_BREEDS],
    brachycephalicBan: true,
    tempRestrictions: "N/A (cargo not offered to the public)",
    healthCertDays: 10,
    minAgeWeeks: 8,
    catAllowed: true,
    smallAnimalAllowed: false,
    source: "https://www.aa.com/web/i18n/travel-info/special-assistance/pets.html",
    lastChecked: "2026-12-05",
  },
  {
    carrier: "Southwest",
    carrierCode: "WN",
    cabinAllowed: true,
    cabinMaxWeightLbs: 20,
    cabinFee: "$125 each way",
    cabinCarrierDimensions: "Fits under seat: up to 18\" x 10.5\" x 10\"",
    cargoAllowed: false,
    cargoFee: "N/A",
    bannedBreeds: [],
    brachycephalicBan: false,
    tempRestrictions: "N/A (cabin only)",
    healthCertDays: 10,
    minAgeWeeks: 8,
    catAllowed: true,
    smallAnimalAllowed: false,
    source: "https://support.southwest.com/helpcenter/article/pet-policy",
    lastChecked: "2026-12-05",
  },
  {
    carrier: "JetBlue",
    carrierCode: "B6",
    cabinAllowed: true,
    cabinMaxWeightLbs: 20,
    cabinFee: "$150 each way",
    cabinCarrierDimensions: "Soft-sided, fits under seat: 17\" x 12.5\" x 8.5\"",
    cargoAllowed: false,
    cargoFee: "N/A",
    bannedBreeds: [],
    brachycephalicBan: false,
    tempRestrictions: "N/A (cabin only)",
    healthCertDays: 10,
    minAgeWeeks: 8,
    catAllowed: true,
    smallAnimalAllowed: false,
    source: "https://www.jetblue.com/traveling-together/traveling-with-pets",
    lastChecked: "2026-12-05",
  },
  {
    carrier: "Alaska Airlines",
    carrierCode: "AS",
    cabinAllowed: true,
    cabinMaxWeightLbs: 20,
    cabinFee: "$100 each way",
    cabinCarrierDimensions: "Soft-sided only, fits under seat: 17\" x 11\" x 9.5\"",
    cargoAllowed: true,
    cargoFee: "$200 each way ($100 within Alaska, $60 within Hawaii)",
    // Alaska lists only short-nosed breeds as refused; it accepts pit bulls and Staffordshire terriers.
    bannedBreeds: [],
    brachycephalicBan: true,
    tempRestrictions: "May refuse pets in the baggage compartment in extreme heat or cold (no fixed limits published)",
    healthCertDays: 10,
    minAgeWeeks: 8,
    catAllowed: true,
    smallAnimalAllowed: true,
    source: "https://www.alaskaair.com/content/travel-info/policies/pets-traveling-with-pets/pets-in-cabin",
    cargoSource: "https://www.alaskaair.com/content/travel-info/policies/pets-traveling-with-pets/pets-in-baggage-compartment",
    lastChecked: "2026-12-05",
  },
];

// --- Lookup by carrier name (case-insensitive) ---
const rulesByName = new Map();
for (const rule of AIRLINE_RULES) {
  rulesByName.set(rule.carrier.toLowerCase(), rule);
}

// --- Lookup by IATA code ---
const rulesByCode = new Map();
for (const rule of AIRLINE_RULES) {
  rulesByCode.set(rule.carrierCode, rule);
}

/**
 * Get airline pet rules by carrier name or IATA code.
 * @param {string} carrierNameOrCode — e.g. "Delta", "DL", "united", "UA"
 * @returns {object|null} Airline rules object, or null if not found
 */
export function getAirlineRules(carrierNameOrCode) {
  if (!carrierNameOrCode || typeof carrierNameOrCode !== "string") return null;

  // Try IATA code first (exact match, 2 chars)
  const byCode = rulesByCode.get(carrierNameOrCode.toUpperCase());
  if (byCode) return byCode;

  // Try carrier name (case-insensitive)
  const byName = rulesByName.get(carrierNameOrCode.toLowerCase());
  return byName || null;
}

/**
 * Get all carriers in the database.
 * @returns {object[]} Array of all airline rule objects
 */
export function getAllCarriers() {
  return [...AIRLINE_RULES];
}

/**
 * Check if a breed string matches any entry in a banned breeds list.
 * Uses case-insensitive substring matching so "pit bull mix" triggers "Pit Bull".
 * @param {string} breed
 * @param {string[]} bannedList
 * @returns {string|null} The matched banned breed name, or null
 */
function matchBannedBreed(breed, bannedList) {
  if (!breed) return null;
  const lower = breed.toLowerCase();
  for (const banned of bannedList) {
    if (lower.includes(banned.toLowerCase()) || banned.toLowerCase().includes(lower)) {
      return banned;
    }
  }
  return null;
}

/**
 * Check if a breed is brachycephalic (snub-nosed).
 * @param {string} breed
 * @returns {boolean}
 */
function isBrachycephalic(breed) {
  return matchBannedBreed(breed, BRACHYCEPHALIC_BREEDS) !== null;
}

/**
 * Check a single pet's eligibility against a single airline's rules.
 *
 * @param {object} pet — { type: "dog"|"cat"|"small_animal", breed: string, weightLbs: number }
 * @param {object} airlineRule — One entry from AIRLINE_RULES
 * @param {object} [options] — { international: true when the trip leaves the US }
 * @returns {object} { cabinEligible, cargoEligible, breedWarning, requiredDocuments, cabinFee, cargoFee }
 */
export function checkPetEligibility(pet, airlineRule, { international = false } = {}) {
  const result = {
    cabinEligible: false,
    cargoEligible: false,
    breedWarning: null,
    requiredDocuments: [],
    cabinFee: airlineRule.cabinFee,
    cargoFee: airlineRule.cargoFee,
  };

  // Check type restrictions
  if (pet.type === "cat" && !airlineRule.catAllowed) {
    return result;
  }
  if (pet.type === "small_animal" && !airlineRule.smallAnimalAllowed) {
    return result;
  }

  // Check cabin weight eligibility
  const weight = pet.weightLbs || 0;
  if (weight <= airlineRule.cabinMaxWeightLbs) {
    result.cabinEligible = true;
  }

  // Check cargo eligibility
  if (airlineRule.cargoAllowed) {
    result.cargoEligible = true;
  }

  // Check breed bans (applies to dogs primarily)
  if (pet.type === "dog" && pet.breed) {
    const bannedMatch = matchBannedBreed(pet.breed, airlineRule.bannedBreeds);
    if (bannedMatch) {
      result.breedWarning = `${pet.breed} is a restricted/banned breed (matches: ${bannedMatch}). Contact airline directly for current policy.`;
      // Banned breeds typically cannot fly cargo
      result.cargoEligible = false;
    }

    // Brachycephalic ban (cargo only)
    if (airlineRule.brachycephalicBan && isBrachycephalic(pet.breed)) {
      result.cargoEligible = false;
      if (!result.breedWarning) {
        result.breedWarning = `${pet.breed} is a brachycephalic (snub-nosed) breed. Cargo travel not available due to health risks.`;
      }
    }
  }

  // Build required documents. A dated certificate is an airline rule for cargo and
  // international flights; for a domestic cabin pet it is advice, not a requirement.
  result.requiredDocuments.push(
    international || result.cargoEligible
      ? `Health certificate/vet certificate within ${airlineRule.healthCertDays} days of travel`
      : "Health certificate from your vet (recommended; some destinations ask for one)"
  );
  result.requiredDocuments.push("Current rabies vaccination record");
  if (international && result.cargoEligible) {
    result.requiredDocuments.push("USDA-endorsed health certificate for cargo");
  }

  return result;
}

/**
 * Check a pet against ALL airlines in the database.
 *
 * @param {object} pet — { type, breed, weightLbs }
 * @param {object} [options] — { international }
 * @returns {object[]} Array of results, one per carrier, each with carrier/carrierCode + eligibility fields
 */
export function checkAllAirlines(pet, options = {}) {
  return AIRLINE_RULES.map((rule) => {
    const eligibility = checkPetEligibility(pet, rule, options);
    return {
      carrier: rule.carrier,
      carrierCode: rule.carrierCode,
      ...eligibility,
    };
  });
}

// Exported for use by other modules
export { BRACHYCEPHALIC_BREEDS, COMMONLY_BANNED_BREEDS };
