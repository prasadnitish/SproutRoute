// src/backend/services/parseInput.js
import { callModel } from "../utils/aiClient.js";
import { prefersRail, textAsksForRail } from "./railPreference.js";

const fmt = (d) => d.toISOString().split("T")[0];
const PARSE_MAX_TOKENS = 1200;

const VALID_PACES = new Set(["slow", "moderate", "fast"]);
const VALID_TRIP_SHAPES = new Set(["single_destination", "multi_stop", "country_tour"]);
const VALID_STOP_ROLES = new Set(["must_visit", "suggested", "transit"]);
const COUNTRY_TOUR_DEFAULTS = {
  europe: { country: "Europe", countryCode: null, stops: ["Amsterdam", "Berlin", "Budapest", "Prague", "Vienna", "Athens", "Barcelona", "Paris"] },
  "eastern europe": { country: "Eastern Europe", countryCode: null, stops: ["Prague", "Vienna", "Budapest", "Krakow", "Bratislava", "Ljubljana", "Zagreb", "Split"] },
  japan: { country: "Japan", countryCode: "JP", stops: ["Tokyo", "Kyoto", "Osaka", "Hakone"] },
  italy: { country: "Italy", countryCode: "IT", stops: ["Rome", "Florence", "Venice", "Milan"] },
  france: { country: "France", countryCode: "FR", stops: ["Paris", "Lyon", "Provence", "Nice"] },
  spain: { country: "Spain", countryCode: "ES", stops: ["Madrid", "Seville", "Granada", "Barcelona"] },
  greece: { country: "Greece", countryCode: "GR", stops: ["Athens", "Santorini", "Crete"] },
  usa: { country: "United States", countryCode: "US", stops: ["San Francisco", "Monterey", "Los Angeles", "San Diego"] },
  "united states": { country: "United States", countryCode: "US", stops: ["San Francisco", "Monterey", "Los Angeles", "San Diego"] },
  portugal: { country: "Portugal", countryCode: "PT", stops: ["Lisbon", "Porto", "Algarve"] },
  thailand: { country: "Thailand", countryCode: "TH", stops: ["Bangkok", "Chiang Mai", "Phuket"] },
};

const NUMBER_WORDS = new Map([
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
  ["eleven", 11],
  ["twelve", 12],
  ["thirteen", 13],
  ["fourteen", 14],
  ["fifteen", 15],
  ["sixteen", 16],
  ["seventeen", 17],
  ["eighteen", 18],
  ["nineteen", 19],
  ["twenty", 20],
  ["twenty one", 21],
]);

const normalizeStringArray = (value, maxLength = 8) =>
  Array.isArray(value)
    ? value
      .map((item) => (typeof item === "string" ? item.trim() : String(item || "").trim()))
      .filter(Boolean)
      .slice(0, maxLength)
    : [];

const slugifyStopId = (value, index) => {
  const id = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return id || `stop-${index + 1}`;
};

const normalizePlaceKey = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(japan|italy|france|spain|usa|united states|uk|united kingdom)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function dedupeByName(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = normalizePlaceKey(item?.name || item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeSuggestedDestinations(value) {
  if (!Array.isArray(value)) return [];
  return dedupeByName(value
    .map((suggestion) => {
      const source = suggestion && typeof suggestion === "object" ? suggestion : { name: suggestion };
      const name = typeof source.name === "string" ? source.name.trim() : String(source.name || "").trim();
      if (!name) return null;
      return {
        name,
        ...(source.emoji ? { emoji: String(source.emoji) } : {}),
        ...(source.description ? { description: String(source.description).trim() } : {}),
        ...(source.season_note ? { season_note: String(source.season_note).trim() } : {}),
      };
    })
    .filter(Boolean))
    .slice(0, 3);
}

function normalizeStops(value) {
  if (!Array.isArray(value)) return [];
  return dedupeByName(value
    .map((stop, index) => {
      const source = stop && typeof stop === "object" ? stop : { name: stop };
      const name = typeof source.name === "string" ? source.name.trim() : String(source.name || "").trim();
      if (!name) return null;
      const requestedNights = Number(source.requestedNights);
      return {
        id: typeof source.id === "string" && source.id.trim()
          ? slugifyStopId(source.id, index)
          : slugifyStopId(name, index),
        name,
        ...(source.countryCode ? { countryCode: String(source.countryCode).trim().toUpperCase() } : {}),
        role: VALID_STOP_ROLES.has(source.role) ? source.role : "must_visit",
        requestedNights: Number.isFinite(requestedNights) && requestedNights > 0
          ? Math.floor(requestedNights)
          : null,
        mustInclude: source.mustInclude ?? source.role === "must_visit",
        notes: normalizeStringArray(source.notes, 4),
      };
    })
    .filter(Boolean))
    .slice(0, 8);
}

const REGION_KEYS = new Set(["europe", "eastern europe"]);
const COUNTRY_ALIASES = { usa: "united states", "united states": "united states" };
const REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" });
// English names of every ISO country, used to spot a second country in the text.
const COUNTRY_NAMES = [...Array(26 * 26).keys()]
  .map(index => String.fromCharCode(65 + Math.floor(index / 26), 65 + (index % 26)))
  .map(code => { try { return REGION_NAMES.of(code); } catch { return null; } })
  .filter(name => name && !/^[A-Z]{2}$/.test(name))
  .map(name => name.toLowerCase())
  // Also US states or everyday words: "Savannah, Georgia" or "New Jersey" is not a second country.
  .filter(name => !["georgia", "jersey", "turkey", "chad", "jordan"].includes(name));
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mentions = (input, phrase) => new RegExp(`(?:^|[^\\p{L}])${escapeRegExp(phrase.toLowerCase())}(?=$|[^\\p{L}])`, "u").test(input);

const CITY_ONLY = new RegExp([
  String.raw`\b(?:staying|stay)\s+only\s+in\b`,
  String.raw`\b(?:city limits|no (?:day trips|excursions|side trips))\b`,
  String.raw`\bwithin\s+(?:the\s+)?city\b`,
  String.raw`\b(?:don't|do not|won't|will not)\s+(?:want to\s+)?leave\s+(?:the\s+)?(?:city|town)\b`,
].join("|"), "i");

function detectKnownCountryIntent(text, parsed) {
  const destination = String(parsed?.destination || "").trim().toLowerCase();
  const input = String(text || "").toLowerCase();
  // A place the model read from the text (other than the country itself) means the traveler named stops.
  const namedPlaces = [parsed?.destination, ...(Array.isArray(parsed?.stops) ? parsed.stops.map(stop => stop?.name ?? stop) : [])]
    .map(place => String(place || "").split(",")[0].trim().toLowerCase())
    .filter(place => place && !COUNTRY_TOUR_DEFAULTS[place]);
  if (namedPlaces.some(place => mentions(input, place))) return null;
  const matched = Object.entries(COUNTRY_TOUR_DEFAULTS)
    .sort(([a], [b]) => b.length - a.length)
    .find(([key, config]) => {
    // The country has to be the trip's destination in the traveler's own words, not a city qualifier
    // ("Seattle, Washington, USA") or a label the model added.
    const countryMentioned = new RegExp(`(?:^|\\b(?:in|to|across|around|through|visit)\\s+(?:the\\s+)?)${key}(?=[\\s,.!?;:]|$)`).test(input)
      || (destination === key && !input.includes(",") && mentions(input, key));
    if (!countryMentioned) return false;
    if (!REGION_KEYS.has(key)) {
      const country = COUNTRY_ALIASES[key] || config.country.toLowerCase();
      if (COUNTRY_NAMES.some(name => name !== country && mentions(input, name))) return false;
    }
    return !config.stops.some((stop) => input.match(new RegExp(`\\b${stop.toLowerCase()}\\b`)));
  });
  return matched?.[1] || null;
}

function buildCountryTourStops(countryConfig) {
  return countryConfig.stops.map((name, index) => ({
    id: slugifyStopId(name, index),
    name,
    countryCode: countryConfig.countryCode,
    role: "suggested",
    requestedNights: null,
    mustInclude: false,
    notes: [],
  }));
}

function normalizeCountryTour(value) {
  if (!value || typeof value !== "object") return null;
  const country = typeof value.country === "string" ? value.country.trim() : "";
  if (!country) return null;
  const suggestedStopCount = Number(value.suggestedStopCount);
  return {
    country,
    countryCode: value.countryCode ? String(value.countryCode).trim().toUpperCase() : null,
    requestedRegions: normalizeStringArray(value.requestedRegions, 8),
    suggestedStopCount: Number.isFinite(suggestedStopCount) && suggestedStopCount > 0
      ? Math.min(8, Math.floor(suggestedStopCount))
      : null,
  };
}

function defaultDates() {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + 14);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 4);
  return { startDate: fmt(start), endDate: fmt(end) };
}

function parseDayCountToken(token) {
  const normalized = String(token || "").toLowerCase().replace(/-/g, " ").trim();
  if (NUMBER_WORDS.has(normalized)) return NUMBER_WORDS.get(normalized);
  const numeric = Number.parseInt(normalized, 10);
  return Number.isFinite(numeric) ? numeric : null;
}

function extractRequestedDayCount(text) {
  const input = String(text || "").toLowerCase();
  const numberPattern = "(\\d{1,2}|twenty[-\\s]one|nineteen|eighteen|seventeen|sixteen|fifteen|fourteen|thirteen|twelve|eleven|twenty|ten|nine|eight|seven|six|five|four|three|two|one)";
  const patterns = [
    new RegExp(`(?:^|\\b)${numberPattern}[-\\s]+days?\\s+(?:in|to|at|around|through|for)\\b`, "i"),
    new RegExp(`\\b(?:for|over|spend|spending|take|taking|plan|planning)\\s+(?:a\\s+)?${numberPattern}[-\\s]+days?\\b`, "i"),
    new RegExp(`(?:^|\\b)${numberPattern}[-\\s]*day\\s+(?:trip|vacation|visit|getaway|holiday)\\b`, "i"),
  ];

  // "4 days in Orlando and 3 days in Miami" asks for 7 days, not the first number.
  const segment = new RegExp(`(?:^|\\b)(a|${numberPattern})[-\\s]+(days?|weeks?)\\s+(?:in|at|around|through)\\b`, "gi");
  const segmentDays = [...input.matchAll(segment)].map((match) => {
    const unit = match[3].startsWith("week") ? 7 : 1;
    const count = match[1] === "a" ? (unit === 7 ? 1 : null) : parseDayCountToken(match[1]);
    return count ? count * unit : null;
  });
  if (segmentDays.length > 1 && segmentDays.every(Boolean)) {
    const total = segmentDays.reduce((sum, days) => sum + days, 0);
    if (total <= 21) return total;
  }

  for (const pattern of patterns) {
    const match = input.match(pattern);
    const count = parseDayCountToken(match?.[1]);
    if (count && count >= 1 && count <= 21) return count;
  }

  // "A week" is 7 days and "two weeks" is 14 (owner decision, Nov 14, 2026). The model tended to return 8.
  // An explicit date range ("July 10 to July 19", "07/10/2027 to 07/19/2027") says how long the trip is,
  // so the word week is ignored then.
  const numericDates = input.match(/\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?)\b/g) || [];
  const hasDateRange = numericDates.length >= 2
    || /\b\d{1,2}(?:st|nd|rd|th)?\s*(?:,?\s*\d{4})?\s*(?:to|through|thru|until|till|-|–|—)\s*(?:the\s+)?(?:[a-z]+\.?\s+)?\d{1,2}\b/.test(input);
  if (!hasDateRange) {
    // Only a week that states the trip's length counts: "a week in Chicago", "for two weeks", "a one week trip".
    // "A two week old baby", "in two weeks" and "a week later" say something else.
    const weekCount = `(a|${numberPattern})`;
    const notAnAge = "(?![-\\s]*olds?\\b)";
    const weekPatterns = [
      new RegExp(`(?:^|\\b)${weekCount}[-\\s]+weeks?${notAnAge}\\s+(?:in|at|around|through)\\b`, "i"),
      new RegExp(`\\b(?:for|over|spend|spending|take|taking|plan|planning)\\s+(?:a\\s+)?${weekCount}[-\\s]+weeks?${notAnAge}\\b`, "i"),
      new RegExp(`(?:^|\\b)(?:a\\s+)?${weekCount}[-\\s]*weeks?[-\\s]*(?:long\\s+)?(?:trip|vacation|visit|getaway|holiday)\\b`, "i"),
    ];
    for (const pattern of weekPatterns) {
      const weeks = input.match(pattern);
      const count = weeks ? (weeks[1] === "a" ? 1 : parseDayCountToken(weeks[1])) : null;
      if (count && count * 7 <= 21) return count * 7;
    }
  }

  return null;
}

function normalizeEndDateForRequestedDays(text, startDate, endDate) {
  const requestedDayCount = extractRequestedDayCount(text);
  if (!requestedDayCount) return endDate;

  const start = new Date(startDate);
  const end = new Date(endDate);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    return endDate;
  }

  const currentInclusiveDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  if (currentInclusiveDays === requestedDayCount) return endDate;

  // Calendar arithmetic in UTC: local-time days shift by one when the server's clocks change inside the trip.
  const normalizedEnd = new Date(start);
  normalizedEnd.setUTCDate(normalizedEnd.getUTCDate() + requestedDayCount - 1);
  return fmt(normalizedEnd);
}

const AGE_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17 };
// A number token that cannot be cut short: "12" never matches as "1".
const AGE_NUM = `(?:\\d{1,2}(?!\\d)|(?:${Object.keys(AGE_WORDS).join("|")})\\b)`;
const AGE_LIST = `((?:${AGE_NUM})(?:\\s*(?:,\\s*and|,|and|&)\\s*(?:${AGE_NUM}))*)`;
const CHILD_WORD = "(?:kids?|children|child|boys?|girls?|sons?|daughters?|twins|triplets|toddlers?|bab(?:y|ies)|infants?|newborns?|grandkids?|grandchildren|grandsons?|granddaughters?|nieces?|nephews?|teens?|teenagers?|little ones?)";
const MENTIONS_CHILDREN = new RegExp(`\\b${CHILD_WORD}\\b(?![- ]?(?:friendly|menus?|free|proof))`, "i");
const PET_SUBJECT = /\b(?:dogs?|cats?|pupp(?:y|ies)|kittens?|pets?|pups?|beagles?|labs?|retrievers?)\b[^.;!?]{0,30}$/;
const ageValue = (token) => (/^\d/.test(token) ? Number(token) : AGE_WORDS[token]);

/** Ages 0 to 17 as whole numbers. Anything else the model returned is dropped. */
export function cleanChildAges(ages) {
  return (Array.isArray(ages) ? ages : []).filter((age) => Number.isInteger(age) && age >= 0 && age <= 17);
}

/**
 * The ages the parent wrote, one entry per mention, in text order. A guessed age must not drive car seat
 * guidance, so this fails closed: when it is unsure, the age is left out and the app asks.
 * Counted: a number with "year(s) old" or "yo" ("7 year old", "3 and 7 year olds", "eight-year-old"),
 * "N month(s) old" (rounded down, never up), a list after "age/ages/aged", and a list right after a word
 * for children that ends the clause ("two kids, 4 and 8", "kids are 4 and 8", "my son is 7").
 * Not counted: trip lengths, dates, times, head counts, "5 years ago", "ages 5 and up", a pet's age.
 */
export function statedChildAges(text) {
  const t = String(text || "").toLowerCase().replace(/[  ]/g, " ").replace(/[‐-―]/g, "-");
  const found = new Map(); // character index of the number -> age, so one mention is counted once
  const numberRe = new RegExp(AGE_NUM, "g");
  const addList = (list, listStart, toAge = ageValue) => {
    for (const m of list.matchAll(numberRe)) {
      const age = toAge(m[0]);
      if (Number.isInteger(age) && age >= 0 && age <= 17) found.set(listStart + m.index, age);
    }
  };
  const aboutAPet = (index) => PET_SUBJECT.test(t.slice(0, index)) || /\bnot\s*$/.test(t.slice(0, index));

  const yearsOld = new RegExp(`\\b${AGE_LIST}[ -]?(?:(?:years?|yrs?)[ -]?olds?|y\\.?o\\.?|yo|y\\/o)s?(?![a-z])`, "g");
  for (const m of t.matchAll(yearsOld)) if (!aboutAPet(m.index)) addList(m[1], m.index);

  const monthsOld = /\b(\d{1,2})(?!\d)[ -]?(?:months?|mos?)[ -]?olds?\b/g;
  for (const m of t.matchAll(monthsOld)) if (!aboutAPet(m.index)) addList(m[1], m.index, (token) => Math.floor(Number(token) / 12));

  const notARange = "(?!\\s*(?:and up|and older|and over|and under|and younger|or older|or younger|\\+|to\\s*\\d|-\\s*\\d))";
  const afterAge = new RegExp(`\\bage(?:s|d)?\\s*(?:of\\s*)?:?\\s*${AGE_LIST}${notARange}`, "g");
  for (const m of t.matchAll(afterAge)) addList(m[1], m.index + m[0].length - m[1].length);

  const clauseEnd = "(?=\\s*(?:[.,;)!?]|$|and\\s+(?:my|our|the|a|an|his|her|their)\\b))";
  const afterChild = new RegExp(`\\b${CHILD_WORD}\\s*(?:[,:(]|are|is)?\\s*${AGE_LIST}${clauseEnd}`, "g");
  for (const m of t.matchAll(afterChild)) addList(m[1], m.index + m[0].length - m[1].length);

  return [...found.entries()].sort((x, y) => x[0] - y[0]).map(([, age]) => age);
}

/**
 * Whether every child the model returned has an age the parent wrote. Each returned age must be matched by
 * its own mention, so "my 5 year old and her friend" with [5, 5] is not stated.
 */
export function childrenAgesAreStated(text, ages) {
  if (!Array.isArray(ages) || ages.length === 0) return true;
  const stated = statedChildAges(text);
  return ages.every((age) => {
    const at = stated.indexOf(age);
    if (at === -1) return false;
    stated.splice(at, 1);
    return true;
  });
}

/** True when the text talks about children. Used to catch a parse that returned none. */
export function mentionsChildren(text) {
  return MENTIONS_CHILDREN.test(String(text || ""));
}

const PARSE_PROMPT = (userText, region, clientDate = null) => `You are a trip planner assistant. Parse this trip request into structured JSON.

User input: "${userText}"
${region ? `User is located near: ${region}` : ""}
Current date: ${clientDate || new Date().toISOString().split("T")[0]}

Return ONLY valid JSON with these fields:
{
  "destination": "City, State/Country" or null if ambiguous/missing,
  "suggestedDestinations": [] or if destination is null, array of 3 suggestions: [{"name":"City, State","emoji":"🌴","description":"One line","season_note":"Weather note"}],
  "startDate": "YYYY-MM-DD" or null (guess from context like "spring break" → mid-April),
  "endDate": "YYYY-MM-DD" or null,
  "adults": number (default 2),
  "childrenAges": [numbers] or [],
  "vibe": one of "beach","adventure","theme_parks","international","cruise","camping","city","relaxing","general",
  "tripGoals": ["short strings about what this trip should achieve"] or [],
  "mustHaves": ["hard requirements or places to include"] or [],
  "avoidances": ["things to avoid"] or [],
  "pacePreference": "slow" | "moderate" | "fast" | "unknown",
  "budgetSignals": ["budget cues like budget, moderate, splurge"] or [],
  "accommodationPreferences": ["short phrases"] or [],
  "transportPreferences": ["short phrases"] or [],
  "accessibilityNeeds": ["short phrases"] or [],
  "scheduleConstraints": ["short phrases"] or [],
  "celebrationContext": "birthday | anniversary | reunion | etc" or null,
  "specialNotes": ["important notes"] or [],
  "extraContext": ["any additional useful context not captured above"] or [],
  "pets": [{"type":"dog"|"cat"|"bird"|"other","breed":"string or null","ageMonths":number or null,"weightLb":number or null,"name":"string or null"}] or [],
  "foodPreferences": {
    "dietary": [] (e.g. ["vegetarian","gluten-free","halal","kosher","vegan","dairy-free","nut-free"]),
    "cuisines": [] (e.g. ["italian","mexican","thai","seafood","local","bbq","sushi"]),
    "avoidances": [] (e.g. ["no spicy","no seafood","no pork"]),
    "kidFoods": [] (e.g. ["pizza","pasta","chicken nuggets","mac and cheese"]),
    "budget": "budget" | "moderate" | "fine_dining" | null
  },
  "tripShape": "single_destination" | "multi_stop" | "country_tour",
  "stops": [{"id":"slug","name":"City or region","countryCode":"ISO country code or null","role":"must_visit"|"suggested"|"transit","requestedNights":number or null,"mustInclude":true,"notes":["short warnings or clarifications"]}] or [],
  "countryTour": {"country":"Country name","countryCode":"ISO country code or null","requestedRegions":["regions or cities"],"suggestedStopCount":number or null} or null
}

Pet extraction rules:
- "with my dog" or "bringing our dog" → pets: [{"type":"dog"}]
- "3 month maltipoo" → pets: [{"type":"dog","breed":"Maltipoo","ageMonths":3}]
- "golden retriever puppy named Max, 20 lbs" → pets: [{"type":"dog","breed":"Golden Retriever","ageMonths":null,"weightLb":20,"name":"Max"}]
- "traveling with our cat" → pets: [{"type":"cat"}]
- "two dogs" → pets: [{"type":"dog"},{"type":"dog"}]
- If no pets mentioned, pets should be [].

Food preference extraction rules:
- "we're vegetarian" → dietary: ["vegetarian"]
- "kids love pizza" → kidFoods: ["pizza"]
- "no seafood" → avoidances: ["no seafood"]
- "looking for good sushi" → cuisines: ["sushi"]
- "budget-friendly food" → budget: "budget"
- "nice restaurants" or "fine dining" → budget: "fine_dining"
- If no food preferences mentioned, return foodPreferences with all empty arrays and null budget.

Route shape rules:
- Default tripShape to "single_destination" for normal one-place trips.
- If the user names 2+ stops/cities/regions to cover, set tripShape to "multi_stop" and preserve every named stop in user order.
- Train rides, flights and transfers are connections between stops. Only add a stop for a real named place where the traveler intends to spend time.
- For "cover Amsterdam, Greece, Berlin, Budapest", return four stops in exactly that order. If a named place is broad like "Greece", keep it as a stop and add a note such as "Broad region; confirm exact city".
- If the user asks for a whole country trip such as "2 weeks in Japan", set tripShape to "country_tour", countryTour.country to "Japan", and suggest 3-5 realistic stops in stops.
- Do not drop a user-named place just because it is broad or ambiguous; preserve it and explain the uncertainty in notes.

Date interpretation rules:
- If the user says "in september" or "in June" without specific dates, default to a 7-day trip starting on the 1st of that month.
- If "spring break" → April 12-19 of the current year.
- If "next weekend" → the upcoming Saturday-Sunday (2 days).
- If "this summer" → July 1-8 of the current year.
- For a day trip, use the same startDate and endDate. Honor the requested date, or use next Saturday if none is given.
- For a road trip or a 2-3 hour outing without dates, default to next Saturday. Use 1-2 days for a road trip of unspecified duration.
- If no dates at all, default to 2 weeks from today for 5 days.
- Dates are inclusive. Never return an endDate before startDate.
- Match trip duration to the user's intent: day trips = 1 day, weekends = 2-3 days, vacations = 5-14 days.

Vibe interpretation rules:
- "mountain", "hiking", "trail", "nature" → vibe: "adventure"
- "beach", "ocean", "coast" → vibe: "beach"
- "city", "urban", "downtown" → vibe: "city"
- "theme park", "amusement", "disney" → vibe: "theme_parks"
- "roadtrip", "road trip", "drive" → vibe: "adventure"

Location-aware destination rules:
- If the user says "near me", "close by", "nearby", or "X hours away", use the detectedRegion to suggest 3 destinations within that radius.
- For "mountain near me" from Bellevue, WA → suggest Mt. Rainier, Snoqualmie Pass, North Cascades.
- For "beach near me" from Chicago → suggest Indiana Dunes, Saugatuck, Lake Geneva.
- ALWAYS provide 3 suggestedDestinations with emojis, descriptions, and season notes when destination is vague or relative.
- The suggestedDestinations MUST be real places reachable within the user's stated travel time from their location.
- If the user names an origin and a travel time but no destination ("2 hours from Seattle", "a 3 hour drive from Portland"), set destination to null and suggest 3 real places within that travel time of the NAMED origin. Never return the origin itself, or the origin plus a radius, as the destination. If the user names a destination as well (\"Leavenworth, a 2 hour drive from Seattle\"), keep that destination.

If "kids" or "children" mentioned without specific ages, default to childrenAges: [5] (one child, age 5).
If "toddler" mentioned without age, use age 2. If "baby" or "infant", use age 1. If "teenager" or "teen", use age 14.
If no kids or children mentioned at all, childrenAges should be [].
If the user explicitly names a destination like "San Diego", "Maui", or "Paris", destination must NOT be null.
If destination is vague ("beach trip", "somewhere warm", "near me", "mountain nearby"), set destination to null and provide 3 suggestedDestinations based on the user's location and season.`;

export async function parseInput(text, deps = {}) {
  const callAI = deps.callAI || (async (promptText) => {
    const { responseText } = await callModel({
      system: "You are a trip planner assistant. Return ONLY valid JSON, no markdown or explanation.",
      user: promptText,
      caller: "parseInput",
      provider: "openai",
      model: "gpt-5.4-nano",
      maxTokens: PARSE_MAX_TOKENS,
      temperature: 0,
    });
    return responseText;
  });
  const detectedRegion = deps.detectedRegion || null;
  const clientDate = deps.clientDate || null;

  const prompt = PARSE_PROMPT(text, detectedRegion, clientDate);
  const raw = await callAI(prompt);

  const defaults = defaultDates();
  const emptyFood = { dietary: [], cuisines: [], avoidances: [], kidFoods: [], budget: null };

  let parsed;
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    parsed = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
  } catch {
    return {
      destination: null,
      suggestedDestinations: [],
      ...defaults,
      adults: 2,
      childrenAges: [],
      childrenAgesAssumed: false,
      pets: [],
      vibe: "general",
      tripGoals: [],
      mustHaves: [],
      avoidances: [],
      pacePreference: "unknown",
      budgetSignals: [],
      accommodationPreferences: [],
      transportPreferences: [],
      accessibilityNeeds: [],
      scheduleConstraints: [],
      celebrationContext: null,
      specialNotes: [],
      extraContext: [],
      foodPreferences: emptyFood,
      detectedRegion,
      tripShape: "single_destination",
      stops: [],
      countryTour: null,
    };
  }

  const fp = parsed.foodPreferences || {};

  // ── Post-parse date correction ──────────────────────────────────────────
  let startDate = parsed.startDate || defaults.startDate;
  let endDate = parsed.endDate || defaults.endDate;

  const startMs = new Date(startDate).getTime();
  const endMs = new Date(endDate).getTime();

  // Fix: endDate before startDate
  if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs < startMs) {
    endDate = new Date(startMs + 7 * 86400000).toISOString().split("T")[0];
  }

  // Fix: duration too long (>21 days) — cap at 7 days
  if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
    const days = (new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000;
    if (days > 21) {
      endDate = new Date(new Date(startDate).getTime() + 7 * 86400000).toISOString().split("T")[0];
    }
  }

  endDate = normalizeEndDateForRequestedDays(text, startDate, endDate);

  const suggestedDestinations = normalizeSuggestedDestinations(parsed.suggestedDestinations);
  const parsedStops = normalizeStops(parsed.stops);
  // The model sometimes emits a travel leg as a city, such as "Train transfer (Seattle ↔ Vancouver)".
  const transferLabel = /^(?:(?:train|rail|flight|bus|ferry|car)\s+(?:transfer|travel|journey|leg|connection)\b|(?:transit|transfer|travel)\s+day\b)/i;
  let stops = parsedStops.filter(stop => !transferLabel.test(stop.name));
  let countryTour = normalizeCountryTour(parsed.countryTour);
  let destination = stops.length > 1 && stops.length !== parsedStops.length
    ? stops.map(stop => stop.name).join(" to ")
    : parsed.destination || null;
  const parsedTripShape = VALID_TRIP_SHAPES.has(parsed.tripShape) ? parsed.tripShape : null;
  let tripShape = parsedTripShape
    || (countryTour ? "country_tour" : stops.length > 1 ? "multi_stop" : "single_destination");

  // A country in a city qualifier must never replace named stops.
  const countryIntent = stops.length < 2 && detectKnownCountryIntent(text, parsed);
  const lowerText = text.toLowerCase();
  const namedInText = stop => mentions(lowerText, stop.name.split(",")[0].trim());
  if (stops.length > 1 && (tripShape !== "country_tour" || stops.some(namedInText))) {
    tripShape = "multi_stop";
    countryTour = null;
    // Cities the traveler wrote are part of the plan, whatever role the model gave them.
    stops = stops.map(stop => namedInText(stop) && stop.role === "suggested" ? { ...stop, role: "must_visit", mustInclude: true } : stop);
    if (!destination) destination = stops.map(stop => stop.name).join(" to ");
  }
  if (
    countryIntent
    && (!countryTour || stops.length < 2)
    && (!destination || normalizePlaceKey(destination) === normalizePlaceKey(countryIntent.country))
  ) {
    destination = countryIntent.country;
    tripShape = "country_tour";
    countryTour = {
      country: countryIntent.country,
      countryCode: countryIntent.countryCode,
      requestedRegions: countryIntent.stops,
      suggestedStopCount: countryIntent.stops.length,
    };
    stops = buildCountryTourStops(countryIntent);
  } else if (tripShape === "country_tour" && stops.length === 0) {
    // The model called it a country trip but read no stops, and the text does not ask for that country:
    // leave the route for the traveler to fill in rather than let a starter route replace their cities.
    tripShape = "multi_stop";
    countryTour = null;
  }

  // The per-stop stays the model read ("Orlando for 4 days, Miami for 3") set a floor on the trip
  // length, however they were worded. Without it a too-short end date drops part of the route.
  if (stops.length > 1 && stops.every((stop) => stop.requestedNights)) {
    const requestedDays = stops.reduce((sum, stop) => sum + stop.requestedNights, 0);
    const start = new Date(startDate);
    const currentDays = Math.round((new Date(endDate).getTime() - start.getTime()) / 86400000) + 1;
    if (Number.isFinite(currentDays) && requestedDays <= 21 && currentDays < requestedDays) {
      start.setUTCDate(start.getUTCDate() + requestedDays - 1);
      endDate = fmt(start);
    }
  }

  // Country routes can include valid stops while the model leaves destination
  // null. Preserve the route and satisfy the shared planning API contract.
  if (!destination && tripShape === "country_tour" && countryTour) {
    destination = countryTour.country;
  }

  const childrenAges = cleanChildAges(parsed.childrenAges);

  return {
    destination,
    suggestedDestinations: destination || tripShape === "country_tour" ? [] : suggestedDestinations,
    startDate,
    endDate,
    adults: parsed.adults || 2,
    childrenAges,
    // True when an age was filled in by the parse prompt's defaults, not given by the parent. Clients ask for the ages.
    // Also true when the text mentions children and the model returned none: the plan would be adults-only.
    childrenAgesAssumed: !childrenAgesAreStated(text, childrenAges) || (childrenAges.length === 0 && mentionsChildren(text)),
    pets: Array.isArray(parsed.pets) ? parsed.pets : [],
    vibe: parsed.vibe || "general",
    tripGoals: normalizeStringArray(parsed.tripGoals, 6),
    mustHaves: normalizeStringArray(parsed.mustHaves, 8),
    avoidances: normalizeStringArray(parsed.avoidances, 8),
    pacePreference: VALID_PACES.has(parsed.pacePreference) ? parsed.pacePreference : "unknown",
    budgetSignals: normalizeStringArray(parsed.budgetSignals, 4),
    accommodationPreferences: normalizeStringArray(parsed.accommodationPreferences, 5),
    transportPreferences: textAsksForRail(text) || prefersRail(parsed.transportPreferences)
      ? ["train", ...normalizeStringArray(parsed.transportPreferences, 4).filter(mode => mode.toLowerCase() !== "train")]
      : normalizeStringArray(parsed.transportPreferences, 5),
    cityOnly: CITY_ONLY.test(text),
    accessibilityNeeds: normalizeStringArray(parsed.accessibilityNeeds, 5),
    scheduleConstraints: normalizeStringArray(parsed.scheduleConstraints, 6),
    celebrationContext: typeof parsed.celebrationContext === "string" && parsed.celebrationContext.trim()
      ? parsed.celebrationContext.trim()
      : null,
    specialNotes: normalizeStringArray(parsed.specialNotes, 6),
    extraContext: normalizeStringArray(parsed.extraContext, 8),
    foodPreferences: {
      dietary: Array.isArray(fp.dietary) ? fp.dietary : [],
      cuisines: Array.isArray(fp.cuisines) ? fp.cuisines : [],
      avoidances: Array.isArray(fp.avoidances) ? fp.avoidances : [],
      kidFoods: Array.isArray(fp.kidFoods) ? fp.kidFoods : [],
      budget: fp.budget || null,
    },
    detectedRegion,
    tripShape,
    stops: tripShape === "single_destination" ? [] : stops,
    countryTour: tripShape === "country_tour" ? countryTour : null,
  };
}
