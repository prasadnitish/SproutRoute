// --- International Car Seat Rules (Phase 4) ---
// ⚠️ All entries have verificationStatus: "Needs review" — requires human legal review before production use.

// EU countries that share the ECE R129 baseline
const EU_MEMBER_CODES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

export const INTL_CAR_SEAT_RULES = {
  // --- Canada ---
  "CA:ON": {
    jurisdictionCode: "CA:ON",
    jurisdictionName: "Ontario, Canada",
    sourceUrl: "https://www.ontario.ca/page/choosing-child-car-seat",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "Ontario law: rear-facing under 20 lb, forward-facing harness from 20 to 40 lb, booster from 40 lb until the child turns 8, weighs 80 lb or is 145 cm tall.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11, maxWeightLb: 20, maxHeightIn: 26 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, minWeightLb: 20, maxWeightLb: 40, maxHeightIn: 48 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, minWeightLb: 40, maxWeightLb: 80, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 96, minHeightIn: 57 },
    ],
  },
  "CA:BC": {
    jurisdictionCode: "CA:BC",
    jurisdictionName: "British Columbia, Canada",
    sourceUrl: "https://www.icbc.com/road-safety/safer-drivers/Child-car-seats",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "BC requires rear-facing until at least 1 year and 20 lb. Booster required until 4'9\" (145 cm) or 9 years.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11, maxWeightLb: 20, maxHeightIn: 26 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, minWeightLb: 20, maxWeightLb: 40, maxHeightIn: 48 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 107, minWeightLb: 40, maxWeightLb: 80, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 108, minHeightIn: 57 },
    ],
  },
  "CA:AB": {
    jurisdictionCode: "CA:AB",
    jurisdictionName: "Alberta, Canada",
    sourceUrl: "https://www.alberta.ca/child-seats",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "Alberta requires a child restraint until 6 years or 40 lb. Booster seats are not required by law in Alberta; one is recommended until the seat belt fits.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11, maxWeightLb: 22, maxHeightIn: 26 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 71, minWeightLb: 22, maxWeightLb: 65, maxHeightIn: 48 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 72 },
    ],
  },
  "CA:QC": {
    jurisdictionCode: "CA:QC",
    jurisdictionName: "Quebec, Canada",
    sourceUrl: "https://saaq.gouv.qc.ca/en/road-safety/behaviours/child-car-seat",
    lastUpdated: "2026-02-22",
    verificationStatus: "Needs review",
    notes: "Quebec requires appropriate child restraint until 145 cm (57 in) or 9 years. SAAQ recommendation is rear-facing as long as possible.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11, maxWeightLb: 22, maxHeightIn: 26 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, minWeightLb: 22, maxWeightLb: 65, maxHeightIn: 48 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_9", minAgeMonths: 48, maxAgeMonths: 107, minWeightLb: 40, maxWeightLb: 80, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 108, minHeightIn: 57 },
    ],
  },
  "CA:DEFAULT": {
    jurisdictionCode: "CA:DEFAULT",
    jurisdictionName: "Canada (Federal)",
    sourceUrl: "https://tc.canada.ca/en/road-transportation/child-car-seat-safety/choosing-child-car-seat-booster-seat",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "Each province and territory sets its own car seat law. These stages are a general guide, not a federal rule. Check the province's rules.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11, maxWeightLb: 22, maxHeightIn: 26 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, minWeightLb: 22, maxWeightLb: 65, maxHeightIn: 48 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, minWeightLb: 40, maxWeightLb: 80, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 96, minHeightIn: 57 },
    ],
  },

  // --- United Kingdom ---
  "GB:DEFAULT": {
    jurisdictionCode: "GB:DEFAULT",
    jurisdictionName: "United Kingdom",
    sourceUrl: "https://www.gov.uk/child-car-seats-the-rules",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "UK law: a child car seat until 12 years old or 135 cm tall, whichever comes first. Height-based (ECE R129 i-Size) seats must be rear-facing until the child is over 15 months old.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 14, maxHeightIn: 41 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 15, maxAgeMonths: 47, minHeightIn: 24, maxHeightIn: 41 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 36, maxAgeMonths: 143, minHeightIn: 39, maxHeightIn: 53 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 144, minHeightIn: 53 },
    ],
  },

  // --- Australia ---
  "AU:NSW": {
    jurisdictionCode: "AU:NSW",
    jurisdictionName: "New South Wales, Australia",
    sourceUrl: "https://www.nsw.gov.au/driving-boating-and-transport/driving-nsw/roads-safety-and-rules/safe-driving/child-seats",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "NSW law: rear-facing until 6 months, then rear-facing or forward-facing to 4 years, booster until 7 years. AS/NZS 1754 certified seats required.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required", minAgeMonths: 0, maxAgeMonths: 5 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required", minAgeMonths: 6, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required", minAgeMonths: 48, maxAgeMonths: 83 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 84 },
    ],
  },
  "AU:VIC": {
    jurisdictionCode: "AU:VIC",
    jurisdictionName: "Victoria, Australia",
    sourceUrl: "https://transport.vic.gov.au/road-and-active-transport/road-rules-and-safety/child-car-seats-and-restraints/child-car-seat-and-restraint-road-rules",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "Victoria follows national rules: rear-facing until 6 months, forward-facing harness to 4 years, booster to 7 years. VicRoads requires AS/NZS 1754 seats.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required", minAgeMonths: 0, maxAgeMonths: 5 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required", minAgeMonths: 6, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required", minAgeMonths: 48, maxAgeMonths: 83 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 84 },
    ],
  },
  "AU:QLD": {
    jurisdictionCode: "AU:QLD",
    jurisdictionName: "Queensland, Australia",
    sourceUrl: "https://www.qld.gov.au/transport/safety/rules/children",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "QLD follows national standards: rear-facing until 6 months, forward-facing to 4, booster to 7. Strict enforcement with heavy fines.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required", minAgeMonths: 0, maxAgeMonths: 5 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required", minAgeMonths: 6, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required", minAgeMonths: 48, maxAgeMonths: 83 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 84 },
    ],
  },
  "AU:DEFAULT": {
    jurisdictionCode: "AU:DEFAULT",
    jurisdictionName: "Australia (National)",
    sourceUrl: "https://www.childcarseats.com.au/",
    lastUpdated: "2026-02-22",
    verificationStatus: "Needs review",
    notes: "Australian national standard: rear-facing until 6 months, then forward-facing harness to 4, booster to 7. AS/NZS 1754 certification required for all seats.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required", minAgeMonths: 0, maxAgeMonths: 5 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required", minAgeMonths: 6, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required", minAgeMonths: 48, maxAgeMonths: 83 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 84 },
    ],
  },

  // --- European Union (ECE R129 baseline) ---
  "EU:DEFAULT": {
    jurisdictionCode: "EU:DEFAULT",
    jurisdictionName: "European Union (ECE R129)",
    sourceUrl: "https://road-safety.transport.ec.europa.eu/eu-road-safety-policy/priorities/safe-road-use/children_en",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "ECE R129 (i-Size) seats are height-based and rear-facing until at least 15 months. EU law requires a child seat until 150 cm, but lets each country set 135 cm instead. Check the country's rules.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 14, maxHeightIn: 30 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 15, maxAgeMonths: 47, minHeightIn: 24, maxHeightIn: 41 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 36, maxAgeMonths: 143, minHeightIn: 39, maxHeightIn: 59 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 144, minHeightIn: 53 },
    ],
  },
};

/**
 * Look up car seat rules by country and region code.
 * Fallback chain: exact match → country default → EU baseline (for EU members) → null.
 *
 * @param {string} countryCode - ISO 3166-1 alpha-2 (e.g. "US", "CA", "GB", "AU", "FR")
 * @param {string | null} regionCode - ISO 3166-2 region code (e.g. "ON", "NSW", "ENG")
 * @returns {object | null} Car seat rules object or null if no rules found
 */
export function lookupCarSeatRules(countryCode, regionCode) {
  if (!countryCode) return null;
  const cc = countryCode.toUpperCase();
  const rc = regionCode ? regionCode.toUpperCase() : null;

  // US: use the existing domestic rules
  if (cc === "US") {
    return rc && CAR_SEAT_RULES[rc] ? CAR_SEAT_RULES[rc] : null;
  }

  // Try exact match: "CA:ON", "AU:NSW", etc.
  if (rc) {
    const exactKey = `${cc}:${rc}`;
    if (INTL_CAR_SEAT_RULES[exactKey]) {
      return INTL_CAR_SEAT_RULES[exactKey];
    }
  }

  // Try country default: "CA:DEFAULT", "GB:DEFAULT", "AU:DEFAULT"
  const defaultKey = `${cc}:DEFAULT`;
  if (INTL_CAR_SEAT_RULES[defaultKey]) {
    return INTL_CAR_SEAT_RULES[defaultKey];
  }

  // EU member fallback: use EU:DEFAULT
  if (EU_MEMBER_CODES.has(cc) && INTL_CAR_SEAT_RULES["EU:DEFAULT"]) {
    return INTL_CAR_SEAT_RULES["EU:DEFAULT"];
  }

  return null;
}

export const CAR_SEAT_RULES = {
  CA: {
    jurisdictionCode: "CA",
    jurisdictionName: "California",
    sourceUrl: "https://www.chp.ca.gov/programs-services/programs/child-safety-seats/",
    citationSnippet: "Cal. Veh. Code §§ 27360, 27363",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_8", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_required_under_8", minAgeMonths: 24, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_8", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  WA: {
    jurisdictionCode: "WA",
    jurisdictionName: "Washington",
    sourceUrl: "https://app.leg.wa.gov/RCW/default.aspx?cite=46.61.687",
    citationSnippet: "RCW 46.61.687",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_13", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_13", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_13", minAgeMonths: 48, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_13", minAgeMonths: 72, minHeightIn: 57 }
    ]
  },
  TX: {
    jurisdictionCode: "TX",
    jurisdictionName: "Texas",
    sourceUrl: "https://tcss.legis.texas.gov/resources/TN/htm/TN.545.htm",
    citationSnippet: "Tex. Transp. Code § 545.412",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  NY: {
    jurisdictionCode: "NY",
    jurisdictionName: "New York",
    sourceUrl: "https://www.nysenate.gov/legislation/laws/VAT/1229-C",
    citationSnippet: "N.Y. Veh. & Traf. Law § 1229-c",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  FL: {
    jurisdictionCode: "FL",
    jurisdictionName: "Florida",
    sourceUrl: "http://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0300-0399/0316/Sections/0316.613.html",
    citationSnippet: "Fla. Stat. § 316.613",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 47 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 71 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72 }
    ]
  },
  AL: {
    jurisdictionCode: "AL",
    jurisdictionName: "Alabama",
    sourceUrl: "https://alison.legislature.state.al.us/code-of-alabama?section=32-5-222",
    citationSnippet: "Ala. Code § 32-5-222",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 11 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_recommended", minAgeMonths: 12, maxAgeMonths: 59 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 60, maxAgeMonths: 71 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72 }
    ]
  },
  AK: {
    jurisdictionCode: "AK",
    jurisdictionName: "Alaska",
    sourceUrl: "https://www.akleg.gov/basis/statutes.asp#28.05.095",
    citationSnippet: "Alaska Stat. § 28.05.095",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 11 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 12, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, maxWeightLb: 65, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minWeightLb: 65.1 },
      { priority: 6, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  AZ: {
    jurisdictionCode: "AZ",
    jurisdictionName: "Arizona",
    sourceUrl: "https://www.azleg.gov/ars/28/00907.htm",
    citationSnippet: "A.R.S. § 28-907",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 59 },
      { priority: 2, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 60, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  AR: {
    jurisdictionCode: "AR",
    jurisdictionName: "Arkansas",
    sourceUrl: "https://www.healthy.arkansas.gov/programs-services/topics/child-safety-seat-program",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-02-15",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 23, maxWeightLb: 40, maxHeightIn: 40 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 24, maxAgeMonths: 95, minWeightLb: 22, maxWeightLb: 65, maxHeightIn: 57 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, minWeightLb: 40, minHeightIn: 40, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_preferred", minAgeMonths: 96, minHeightIn: 57 }
    ]
  },
  CO: {
    jurisdictionCode: "CO",
    jurisdictionName: "Colorado",
    sourceUrl: "https://www.codot.gov/safety/carseats/colorado-child-passenger-safety-law-1",
    citationSnippet: "C.R.S. § 42-4-236",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_required_if_available", minAgeMonths: 24, maxAgeMonths: 107 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 108 }
    ]
  },
  CT: {
    jurisdictionCode: "CT",
    jurisdictionName: "Connecticut",
    sourceUrl: "https://www.cga.ct.gov/current/pub/chap_246.htm",
    citationSnippet: "Conn. Gen. Stat. § 14-100a(d)",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 59, maxWeightLb: 29.9 },
      { priority: 3, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 59, minWeightLb: 30 },
      { priority: 4, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 60, maxAgeMonths: 95 },
      { priority: 5, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 96, maxAgeMonths: 155, maxWeightLb: 59.9 },
      { priority: 6, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96, maxAgeMonths: 155, minWeightLb: 60 },
      { priority: 7, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 156 }
    ]
  },
  DE: {
    jurisdictionCode: "DE",
    jurisdictionName: "Delaware",
    sourceUrl: "https://delcode.delaware.gov/title21/c048/index.html",
    citationSnippet: "21 Del. C. § 4803",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, minHeightIn: 57 }
    ]
  },
  GA: {
    jurisdictionCode: "GA",
    jurisdictionName: "Georgia",
    sourceUrl: "https://dds.georgia.gov/chapter-2-traffic-laws-safe-driving",
    citationSnippet: "O.C.G.A. § 40-8-76",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_required_under_8", minAgeMonths: 0, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  HI: {
    jurisdictionCode: "HI",
    jurisdictionName: "Hawaii",
    sourceUrl: "https://www.capitol.hawaii.gov/hrscurrent/Vol05_Ch0261-0319/HRS0291/HRS_0291-0011_0005.htm",
    citationSnippet: "Haw. Rev. Stat. § 291-11.5",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 119, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 84, maxAgeMonths: 119, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 120 }
    ]
  },
  ID: {
    jurisdictionCode: "ID",
    jurisdictionName: "Idaho",
    sourceUrl: "https://legislature.idaho.gov/statutesrules/idstat/Title49/T49CH6/SECT49-672/",
    citationSnippet: "Idaho Code § 49-672",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 83 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 84 }
    ]
  },
  IL: {
    jurisdictionCode: "IL",
    jurisdictionName: "Illinois",
    sourceUrl: "https://www.ilga.gov/legislation/ilcs/fulltext.asp?DocName=062500250K4",
    citationSnippet: "625 ILCS 25/4, 25/4a",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 95 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  IN: {
    jurisdictionCode: "IN",
    jurisdictionName: "Indiana",
    sourceUrl: "https://iga.in.gov/ic/2026/Title_9.pdf",
    citationSnippet: "Ind. Code 9-19-11",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  IA: {
    jurisdictionCode: "IA",
    jurisdictionName: "Iowa",
    sourceUrl: "https://www.legis.iowa.gov/docs/code/321.446.pdf",
    citationSnippet: "Iowa Code § 321.446",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 11 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 12, maxAgeMonths: 71 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72 }
    ]
  },
  KS: {
    jurisdictionCode: "KS",
    jurisdictionName: "Kansas",
    sourceUrl: "https://www.ksrevisor.gov/statutes/chapters/ch08/008_013_0044.html",
    citationSnippet: "K.S.A. 8-1344",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 47 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  KY: {
    jurisdictionCode: "KY",
    jurisdictionName: "Kentucky",
    sourceUrl: "https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=45204",
    citationSnippet: "KRS 189.125",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95, maxHeightIn: 40 },
      { priority: 2, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 95, minHeightIn: 40, maxHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  LA: {
    jurisdictionCode: "LA",
    jurisdictionName: "Louisiana",
    sourceUrl: "https://legis.la.gov/Legis/Law.aspx?d=88231",
    citationSnippet: "La. R.S. 32:295",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_13", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_13", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_13", minAgeMonths: 48, maxAgeMonths: 107 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_13", minAgeMonths: 108 }
    ]
  },
  ME: {
    jurisdictionCode: "ME",
    jurisdictionName: "Maine",
    sourceUrl: "https://legislature.maine.gov/statutes/29-A/title29-Asec2081.html",
    citationSnippet: "29-A M.R.S. § 2081",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_12", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_12", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_12", minAgeMonths: 48, maxAgeMonths: 95, maxWeightLb: 79.9, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_12", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_12", minAgeMonths: 72, maxAgeMonths: 95, minWeightLb: 80 },
      { priority: 6, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_12", minAgeMonths: 96 }
    ]
  },
  MD: {
    jurisdictionCode: "MD",
    jurisdictionName: "Maryland",
    sourceUrl: "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gtr&section=22-412.2",
    citationSnippet: "Md. Code, Transp. § 22-412.2",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  MA: {
    jurisdictionCode: "MA",
    jurisdictionName: "Massachusetts",
    sourceUrl: "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXIV/Chapter90/Section7AA",
    citationSnippet: "M.G.L. c. 90, § 7AA",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  MI: {
    jurisdictionCode: "MI",
    jurisdictionName: "Michigan",
    sourceUrl: "https://legislature.mi.gov/Laws/MCL?objectName=mcl-257-710d",
    citationSnippet: "MCL 257.710d",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_13", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_13", minAgeMonths: 24, maxAgeMonths: 59 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_13", minAgeMonths: 60, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_13", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_13", minAgeMonths: 96 }
    ]
  },
  MN: {
    jurisdictionCode: "MN",
    jurisdictionName: "Minnesota",
    sourceUrl: "https://www.revisor.mn.gov/statutes/cite/169.685",
    citationSnippet: "Minn. Stat. § 169.685",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_13", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_13", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_13", minAgeMonths: 48, maxAgeMonths: 107 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_13", minAgeMonths: 108 }
    ]
  },
  MS: {
    jurisdictionCode: "MS",
    jurisdictionName: "Mississippi",
    sourceUrl: "https://mdot.ms.gov/safetyeducation/parents/mississippi-traffic-safety/",
    citationSnippet: "Miss. Code § 63-7-301",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 47 },
      { priority: 2, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 83 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 84 }
    ]
  },
  MO: {
    jurisdictionCode: "MO",
    jurisdictionName: "Missouri",
    sourceUrl: "https://revisor.mo.gov/main/OneSection.aspx?section=307.179",
    citationSnippet: "RSMo 307.179",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 47 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, maxWeightLb: 39.9 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, minWeightLb: 40, maxWeightLb: 79.9, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minWeightLb: 80 },
      { priority: 6, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  MT: {
    jurisdictionCode: "MT",
    jurisdictionName: "Montana",
    sourceUrl: "https://leg.mt.gov/bills/mca/title_0610/chapter_0090/part_0040/section_0200/0610-0090-0040-0200.html",
    citationSnippet: "MCA 61-9-420",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 107 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 108 }
    ]
  },
  NE: {
    jurisdictionCode: "NE",
    jurisdictionName: "Nebraska",
    sourceUrl: "https://nebraskalegislature.gov/laws/statutes.php?statute=60-6,267",
    citationSnippet: "Neb. Rev. Stat. § 60-6,267",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_8", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_required_under_8", minAgeMonths: 24, maxAgeMonths: 95 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  NV: {
    jurisdictionCode: "NV",
    jurisdictionName: "Nevada",
    sourceUrl: "https://www.leg.state.nv.us/NRS/NRS-484B.html",
    citationSnippet: "NRS 484B.157",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 71, maxHeightIn: 56.9 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 71, minHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72 }
    ]
  },
  NH: {
    jurisdictionCode: "NH",
    jurisdictionName: "New Hampshire",
    sourceUrl: "https://gc.nh.gov/rsa/html/XXI/265/265-107-a.htm",
    citationSnippet: "RSA 265:107-a",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 83, maxHeightIn: 56.9 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 83, minHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 84 }
    ]
  },
  NJ: {
    jurisdictionCode: "NJ",
    jurisdictionName: "New Jersey",
    sourceUrl: "https://pub.njleg.gov/bills/2014/PL15/50_.PDF",
    citationSnippet: "N.J.S.A. 39:3-76.2a (P.L.2015, c.50)",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_8", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_8", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_8", minAgeMonths: 48, maxAgeMonths: 95, maxHeightIn: 56.9 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  NM: {
    jurisdictionCode: "NM",
    jurisdictionName: "New Mexico",
    sourceUrl: "https://www.nmlegis.gov/Sessions/26%20Regular/bills/senate/SB0313.HTML",
    citationSnippet: "NMSA 1978, § 66-7-369",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 12, maxAgeMonths: 59 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 60, maxAgeMonths: 83 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 84 }
    ]
  },
  NC: {
    jurisdictionCode: "NC",
    jurisdictionName: "North Carolina",
    sourceUrl: "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_20/GS_20-137.1.html",
    citationSnippet: "N.C.G.S. § 20-137.1",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95, maxWeightLb: 79.9 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minWeightLb: 80 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  ND: {
    jurisdictionCode: "ND",
    jurisdictionName: "North Dakota",
    sourceUrl: "https://ndlegis.gov/cencode/t39c21.pdf",
    citationSnippet: "N.D.C.C. § 39-21-41.2",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95, maxHeightIn: 56.9 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  OH: {
    jurisdictionCode: "OH",
    jurisdictionName: "Ohio",
    sourceUrl: "https://codes.ohio.gov/ohio-revised-code/section-4511.81",
    citationSnippet: "Ohio Rev. Code § 4511.81",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 47 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, maxWeightLb: 39.9 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, minWeightLb: 40, maxHeightIn: 56.9 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  OK: {
    jurisdictionCode: "OK",
    jurisdictionName: "Oklahoma",
    sourceUrl: "https://oklegislature.gov/OK_Statutes/CompleteTitles/os47.pdf",
    citationSnippet: "47 O.S. § 11-1112",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  OR: {
    jurisdictionCode: "OR",
    jurisdictionName: "Oregon",
    sourceUrl: "https://www.oregonlegislature.gov/bills_laws/ors/ors811.html",
    citationSnippet: "ORS 811.210",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 95, maxWeightLb: 40 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 95, minWeightLb: 40, maxHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  PA: {
    jurisdictionCode: "PA",
    jurisdictionName: "Pennsylvania",
    sourceUrl: "https://www.palegis.us/statutes/consolidated/view-statute?txtType=HTM&ttl=75&div=0&chapter=45&section=81&subsctn=0",
    citationSnippet: "75 Pa.C.S. § 4581",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  RI: {
    jurisdictionCode: "RI",
    jurisdictionName: "Rhode Island",
    sourceUrl: "https://webserver.rilegislature.gov/Statutes/TITLE31/31-22/31-22-22.htm",
    citationSnippet: "R.I. Gen. Laws § 31-22-22",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_8", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_required_under_8", minAgeMonths: 24, maxAgeMonths: 95, maxWeightLb: 79.9, maxHeightIn: 56.9 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_8", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_8", minAgeMonths: 72, maxAgeMonths: 95, minWeightLb: 80 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  SC: {
    jurisdictionCode: "SC",
    jurisdictionName: "South Carolina",
    sourceUrl: "https://www.scstatehouse.gov/code/t56c005.php",
    citationSnippet: "S.C. Code §§ 56-5-6410, 56-5-6420",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_8", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_8", minAgeMonths: 24, maxAgeMonths: 47 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_8", minAgeMonths: 48, maxAgeMonths: 95, maxHeightIn: 56.9 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_8", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  SD: {
    jurisdictionCode: "SD",
    jurisdictionName: "South Dakota",
    sourceUrl: "https://sdlegislature.gov/api/Statutes/32-37-1.html",
    citationSnippet: "S.D. Codified Laws § 32-37-1",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 59, maxWeightLb: 39.9 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 59, minWeightLb: 40 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 60 }
    ]
  },
  TN: {
    jurisdictionCode: "TN",
    jurisdictionName: "Tennessee",
    sourceUrl: "https://www.tn.gov/content/dam/tn/safety/documents/DL_Manual.pdf",
    citationSnippet: "Tenn. Code § 55-9-602",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11 },
      { priority: 2, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, maxWeightLb: 20 },
      { priority: 3, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, minWeightLb: 20.1 },
      { priority: 4, requiredRestraint: "booster", seatPosition: "rear_seat_required_if_available", minAgeMonths: 48, maxAgeMonths: 107, maxHeightIn: 56.9 },
      { priority: 5, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 107, minHeightIn: 57 },
      { priority: 6, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 108 }
    ]
  },
  UT: {
    jurisdictionCode: "UT",
    jurisdictionName: "Utah",
    sourceUrl: "https://le.utah.gov/xcode/Title41/Chapter6A/C41-6a-S1803_2024050120240501.html",
    citationSnippet: "Utah Code § 41-6a-1803",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95, maxHeightIn: 56.9 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  VT: {
    jurisdictionCode: "VT",
    jurisdictionName: "Vermont",
    sourceUrl: "https://legislature.vermont.gov/statutes/section/23/013/01258",
    citationSnippet: "23 V.S.A. § 1258",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_under_13", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_under_13", minAgeMonths: 24, maxAgeMonths: 59 },
      { priority: 3, requiredRestraint: "booster", seatPosition: "rear_seat_required_under_13", minAgeMonths: 60, maxAgeMonths: 95 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_required_under_13", minAgeMonths: 96 }
    ]
  },
  VA: {
    jurisdictionCode: "VA",
    jurisdictionName: "Virginia",
    sourceUrl: "https://law.lis.virginia.gov/vacode/title46.2/chapter10/section46.2-1095/",
    citationSnippet: "Va. Code § 46.2-1095",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_restraint", seatPosition: "rear_seat_required_if_available", minAgeMonths: 24, maxAgeMonths: 95 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  WV: {
    jurisdictionCode: "WV",
    jurisdictionName: "West Virginia",
    sourceUrl: "https://code.wvlegislature.gov/17C-15-46/",
    citationSnippet: "W. Va. Code § 17C-15-46",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 95, maxHeightIn: 56.9 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 3, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  WI: {
    jurisdictionCode: "WI",
    jurisdictionName: "Wisconsin",
    sourceUrl: "https://docs.legis.wisconsin.gov/document/statutes/347.48(4)",
    citationSnippet: "Wis. Stat. § 347.48(4)",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 0, maxAgeMonths: 11 },
      { priority: 2, requiredRestraint: "rear_facing", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, maxWeightLb: 19.9 },
      { priority: 3, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 12, maxAgeMonths: 47, minWeightLb: 20 },
      { priority: 4, requiredRestraint: "forward_facing_harness", seatPosition: "rear_seat_required_if_available", minAgeMonths: 48, maxAgeMonths: 95, maxWeightLb: 39.9 },
      { priority: 5, requiredRestraint: "booster", seatPosition: "rear_seat_recommended", minAgeMonths: 48, maxAgeMonths: 95, minWeightLb: 40, maxWeightLb: 80, maxHeightIn: 57 },
      { priority: 6, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minHeightIn: 57 },
      { priority: 7, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 72, maxAgeMonths: 95, minWeightLb: 80.1 },
      { priority: 8, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  },
  WY: {
    jurisdictionCode: "WY",
    jurisdictionName: "Wyoming",
    sourceUrl: "https://wyoleg.gov/statutes/compress/title31.pdf",
    citationSnippet: "Wyo. Stat. § 31-5-1303",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "child_restraint", seatPosition: "rear_seat_required_under_9", minAgeMonths: 0, maxAgeMonths: 107 },
      { priority: 2, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 108 }
    ]
  },
  DC: {
    jurisdictionCode: "DC",
    jurisdictionName: "Washington, D.C.",
    sourceUrl: "https://code.dccouncil.gov/us/dc/council/code/sections/50-1703",
    citationSnippet: "D.C. Code § 50-1703",
    effectiveDate: "Not found in repo",
    lastUpdated: "2026-12-05",
    verificationStatus: "Needs review",
    notes: "State laws change. Verify legal requirements before travel using the official source.",
    rules: [
      { priority: 1, requiredRestraint: "rear_facing", seatPosition: "rear_seat_recommended", minAgeMonths: 0, maxAgeMonths: 23 },
      { priority: 2, requiredRestraint: "child_seat", seatPosition: "rear_seat_recommended", minAgeMonths: 24, maxAgeMonths: 35 },
      { priority: 3, requiredRestraint: "child_restraint", seatPosition: "rear_seat_recommended", minAgeMonths: 36, maxAgeMonths: 95 },
      { priority: 4, requiredRestraint: "seat_belt", seatPosition: "rear_seat_recommended", minAgeMonths: 96 }
    ]
  }
};
