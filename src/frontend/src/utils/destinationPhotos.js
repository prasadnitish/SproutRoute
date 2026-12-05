/**
 * Curated local destination postcard library for GeneratingScreen.
 * Loads instantly from /postcards/*.jpg with zero external API latency or failure risk.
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

// Only label these local scenes for places where the depicted geography fits.
// Anchor the entire input: a conflict, ambiguous city, or multi-stop route has no deck.
const US = "(?:,? (?:united states(?: of america)?|usa|us))?";
const CA = "(?:,? canada)?";
const region = (state, country = US) => `(?:,? (?:${state}))?${country}`;
const requiredRegion = (state, country) => `,? (?:${state})${country}`;
const DECKS = [
  [`seattle${region("wa|washington")}`, ["seattle", "nature"]],
  [`(?:tacoma|bellevue|olympic national park|(?:mount |mt )?rainier(?: national park)?)${region("wa|washington")}`, ["nature"]],
  [`pacific northwest${US}`, ["nature"]],
  [`portland${requiredRegion("or|oregon", US)}`, ["nature"]],
  [`vancouver${requiredRegion("bc|british columbia", CA)}`, ["nature"]],
  [`banff(?: national park)?${region("ab|alberta", CA)}`, ["nature"]],
  [`(?:maui|oahu|kauai|honolulu|waikiki|hawaii)${region("hi|hawaii")}`, ["beach"]],
  [`(?:san diego|laguna beach|santa barbara)${region("ca|california")}`, ["beach"]],
  [`(?:new york city|new york|nyc|brooklyn)${region("ny|new york")}`, ["city"]],
  [`boston${region("ma|massachusetts")}`, ["city"]],
].map(([pattern, keys]) => ({ pattern: new RegExp(`^(?:${pattern})$`), keys }));

export function getDestinationPostcards(parsedInput) {
  const dest = String(parsedInput?.destination || "").normalize("NFD")
    .replace(/[\u0300-\u036f.'’ʻ]/g, "").toLowerCase().trim()
    .replace(/\s*,\s*/g, ", ").replace(/\s+/g, " ");
  const hasPets = (parsedInput?.pets?.length || 0) > 0;
  const order = DECKS.find(deck => deck.pattern.test(dest))?.keys || [];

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
