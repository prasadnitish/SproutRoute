/**
 * Curated local destination postcard library for GeneratingScreen.
 * Loads instantly from /postcards/*.png with zero external API latency or failure risk.
 */

const POSTCARDS = {
  seattle: {
    src: "/postcards/seattle.jpg",
    tag: "Pacific Northwest",
    caption: "Cozy waterfront museums, indoor play spots, and dog-friendly stops",
  },
  beach: {
    src: "/postcards/beach.jpg",
    tag: "Coastal Escape",
    caption: "Sunlit coves, sandy-toe stops, and easy family food breaks",
  },
  city: {
    src: "/postcards/city.jpg",
    tag: "City Adventure",
    caption: "Stroller-friendly neighborhoods, parks, and kid-approved bites",
  },
  nature: {
    src: "/postcards/nature.jpg",
    tag: "Trail & Outdoors",
    caption: "Scenic boardwalks, picnic breaks, and paw-friendly paths",
  },
};

const COMPATIBLE_SETS = {
  // Pacific Northwest: waterfront + evergreen forest boardwalk only (never tropical/sandy beach)
  seattle: ["seattle", "nature"],
  // Warm coastal / beach destinations
  beach: ["beach", "city"],
  // Parks, mountains, camping, lakes
  nature: ["nature", "city"],
  // Urban / international city breaks
  city: ["city", "nature"],
};

export function getDestinationPostcards(parsedInput) {
  const dest = String(parsedInput?.destination || "").toLowerCase();
  const vibe = String(parsedInput?.vibe || "").toLowerCase();
  const hasPets = (parsedInput?.pets?.length || 0) > 0;

  let primaryKey = "city";
  if (/seattle|portland|vancouver|pacific|rain|olympic|tacoma|bellevue/.test(dest) || /rain/.test(vibe)) {
    primaryKey = "seattle";
  } else if (
    /beach|san diego|miami|hawaii|maui|florida|cancun|coast|island|monterey|santa barbara|malibu|oahu|kauai/.test(dest) ||
    /beach|cruise/.test(vibe)
  ) {
    primaryKey = "beach";
  } else if (
    /park|mountain|yellowstone|yosemite|banff|camp|lake|tahoe|colorado|utah|alaska|zion|glacier|acadia/.test(dest) ||
    /camp|adventure|nature/.test(vibe)
  ) {
    primaryKey = "nature";
  }

  const order = COMPATIBLE_SETS[primaryKey] || ["city", "nature"];

  return order.map((key, idx) => {
    const base = POSTCARDS[key];
    const destLabel = parsedInput?.destination;
    if (idx === 0 && destLabel) {
      return {
        ...base,
        key,
        tag: destLabel,
        caption: hasPets
          ? `Scouting kid-friendly & dog-welcome spots in ${destLabel}`
          : `Curating family-paced stops & weather backups in ${destLabel}`,
      };
    }
    return { ...base, key };
  });
}
