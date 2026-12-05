// itineraryScheduler.js — Maps AI-generated activities to real business hours
// and produces a timed, optimized daily schedule.
//
// Input:  raw AI dailyItinerary + suggestedActivities + enriched Places data
// Output: scheduledItinerary with actual times, travel gaps, conflict warnings

import { matchCandidate, parseDayHours } from "./groundedAttractions.js";
import { log } from "../utils/logger.js";
import { classifyActivityConstraint } from "./activityKnowledgeBase.js";

// ── Time slot defaults (family-friendly) ───────────────────────────────────

const DEFAULT_SLOTS = {
  morning:   { start: "09:00", end: "12:00" },
  lunch:     { start: "12:00", end: "13:30" },
  afternoon: { start: "13:30", end: "17:00" },
  dinner:    { start: "18:00", end: "19:30" },
  evening:   { start: "19:30", end: "21:00" },
};

// ── Helpers ────────────────────────────────────────────────────────────────

function parseTime(str) {
  if (!str) return null;
  const m = str.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1]) * 60 + parseInt(m[2]);
}

function formatTime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
}

function isMajorThemeParkActivity(activity) {
  const name = String(activity?.name || activity?.title || "").toLowerCase();
  const category = String(activity?.category || "").toLowerCase().replace(/\s+/g, "_");
  // The category alone is not enough: a two-hour indoor attraction filed under theme_park is not a full day.
  const saysFullDay = /full day/i.test(String(activity?.duration || ""));
  return (
    ((category === "theme_park" || category === "theme_parks") && saysFullDay) ||
    /\b(disneyland|disneysea|disney world|universal studios|universal orlando|legoland|six flags|theme park|amusement park)\b/.test(name)
  );
}

function parseDuration(durationStr) {
  if (!durationStr) return 120; // default 2 hours
  const lower = durationStr.toLowerCase();
  if (lower.includes("full day")) return 480;
  if (lower.includes("half day")) return 240;
  const hourMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*h/);
  if (hourMatch) {
    const lo = parseFloat(hourMatch[1]);
    const hi = hourMatch[2] ? parseFloat(hourMatch[2]) : lo;
    return Math.round(((lo + hi) / 2) * 60);
  }
  const minMatch = lower.match(/(\d+)\s*min/);
  if (minMatch) return parseInt(minMatch[1]);
  return 120;
}

function durationForActivity(activity) {
  const constraint = classifyActivityConstraint(activity);
  if (Number.isFinite(constraint.durationMinutes) && constraint.durationMinutes > 0) {
    return constraint.durationMinutes;
  }
  if (isMajorThemeParkActivity(activity)) return 480;
  return parseDuration(activity?.duration);
}

/**
 * Parse Google Places weekday descriptions to check if open on a given day.
 * weekdayDescriptions: ["Monday: 9:00 AM – 5:00 PM", "Tuesday: Closed", ...]
 * dayOfWeek: 0 (Sunday) to 6 (Saturday)
 */
function getOpeningHoursForDay(weekdayDescriptions, dayOfWeek) {
  if (!weekdayDescriptions || weekdayDescriptions.length === 0) {
    return { isOpen: true, open: null, close: null }; // assume open if no data
  }

  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const targetDay = dayNames[dayOfWeek];
  const entry = weekdayDescriptions.find(d => d.startsWith(targetDay));

  if (!entry) return { isOpen: true, open: null, close: null };

  const lower = entry.toLowerCase();
  if (lower.includes("closed")) return { isOpen: false, open: null, close: null };
  if (lower.includes("open 24 hours") || lower.includes("24 hours")) {
    return { isOpen: true, open: 0, close: 1440 };
  }

  // Parse "Monday: 9:00 AM – 5:00 PM"
  const timeMatch = entry.match(/(\d{1,2}:\d{2}\s*[AP]M)\s*[–-]\s*(\d{1,2}:\d{2}\s*[AP]M)/i);
  if (!timeMatch) return { isOpen: true, open: null, close: null };

  const openTime = parseAmPm(timeMatch[1]);
  const closeTime = parseAmPm(timeMatch[2]);

  return { isOpen: true, open: openTime, close: closeTime };
}

// Published regular hours, checked 2026-12-05. Verified place hours take precedence.
const atomiumHours = { hours: "10:00 AM – 6:00 PM", lastEntry: 17 * 60 + 30 };
const comicsHours = { hours: "10:00 AM – 6:00 PM", monday: "Closed", lastEntry: 17 * 60 };
const maritimeHours = { hours: "10:00 AM – 5:00 PM" };
const marketHours = { hours: "8:30 AM – 8:30 PM", monday: "Closed", sunday: "8:30 AM – 5:00 PM" };
const PUBLISHED_HOURS = new Map([
  ["atomium", atomiumHours], // atomium.be/atomium-opening_hours?lang=en
  ["kinkaku-ji", { hours: "9:00 AM – 5:00 PM" }], // shokoku-ji.jp/kinkakuji/faq/
  ["rijksmuseum", { hours: "9:00 AM – 5:00 PM" }], // rijksmuseum.nl/en/visit/practical-info/opening-hours-and-prices
  ["belgian comic strip center", comicsHours], // comicscenter.net/en/practical-information/opening-hours-and-admission-fees
  ["comic art museum", comicsHours],
  ["het scheepvaartmuseum", maritimeHours], // hetscheepvaartmuseum.com/visit/opening-hours-and-admission
  ["national maritime museum", maritimeHours],
  ["marche des enfants rouges", marketHours], // paris.fr/lieux/marche-couvert-des-enfants-rouges-5461
  ["marche couvert des enfants rouges", marketHours],
]);
// Excursions that leave Kyoto city (Uji, Kameoka). A backstop for city-only trips when the model ignores the rule.
const OUTSIDE_KYOTO_CITY = /\b(?:nintendo museum|hozu(?:ga)?(?:wa)? river (?:boat|cruise)|byodo-?in|uji|kameoka)\b/i;

function activityHours(name, enriched, dayOfWeek, candidates) {
  const openingHours = enriched?.openingHours
    || matchCandidate(name, candidates || [])?.opening_hours?.weekdayDescriptions;
  const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dayOfWeek];
  const line = openingHours?.find(entry => entry.startsWith(weekday));
  const key = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s*\([^)]*\)\s*$/, "").toLowerCase();
  const fallback = PUBLISHED_HOURS.get(key);
  const publishedDay = weekday && fallback?.[weekday.toLowerCase()];
  const intervals = (line && parseDayHours(line)) || (fallback && parseDayHours(`${weekday}: ${publishedDay || fallback.hours}`));
  return Array.isArray(intervals) ? { intervals, lastEntry: fallback?.lastEntry } : null;
}

function findOpenSlot(hours, start, duration) {
  if (!hours) return { start, end: start + duration, openingHours: null };
  for (const [open, close] of hours.intervals) {
    const actualStart = Math.max(start, open);
    if (actualStart <= (hours.lastEntry ?? close) && actualStart + duration <= close) {
      return { start: actualStart, end: actualStart + duration, openingHours: `${formatTime(open)} - ${formatTime(close)}` };
    }
  }
  return null;
}

function parseAmPm(timeStr) {
  const match = timeStr.trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return null;
  let h = parseInt(match[1]);
  const m = parseInt(match[2]);
  const isPm = match[3].toUpperCase() === "PM";
  if (isPm && h !== 12) h += 12;
  if (!isPm && h === 12) h = 0;
  return h * 60 + m;
}

function toFiniteNumber(value) {
  // Number(null) and Number("") are 0, which would place an unmapped stop at 0°N 0°E.
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function coordinatesFrom(value) {
  if (!value || typeof value !== "object") return null;
  const lat = toFiniteNumber(value.latitude ?? value.lat);
  const lon = toFiniteNumber(value.longitude ?? value.lng ?? value.lon);
  if (lat == null || lon == null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

function coordinatesForActivity(activity, enriched = null) {
  return coordinatesFrom(enriched)
    || coordinatesFrom(activity?.enriched)
    || coordinatesFrom(activity);
}

function distanceMiles(a, b) {
  if (!a || !b) return null;
  const toRad = (degrees) => degrees * Math.PI / 180;
  const radiusMiles = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return radiusMiles * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function estimateTravelMinutes(from, to) {
  const fromCoords = coordinatesForActivity(from?.activity || from, from?.enriched);
  const toCoords = coordinatesForActivity(to?.activity || to, to?.enriched);
  const miles = distanceMiles(fromCoords, toCoords);
  if (!Number.isFinite(miles)) return 20;

  // Mixed city travel estimate: access/egress buffer plus low-speed urban movement.
  return Math.max(10, Math.min(90, Math.round(8 + miles * 6)));
}

// Beyond the city estimate's range, the first stop of a day is a drive from the trip's base, not a walk.
const DRIVE_FROM_CENTER_MILES = 15;
// Matches the shortlist's 40-mile top-up radius: farther than this is a day trip, and the plan should say so.
const DAY_TRIP_MILES = 40;

function milesFromCenter(activity, enriched, center) {
  return distanceMiles(coordinatesFrom(center), coordinatesForActivity(activity, enriched));
}

// Highway estimate with a 15-minute buffer for parking and getting out of town. Not capped, so a
// two-hour drive reads as two hours.
function travelFromCenterMinutes(activity, enriched, center) {
  const miles = milesFromCenter(activity, enriched, center);
  if (!Number.isFinite(miles) || miles <= DRIVE_FROM_CENTER_MILES) return 0;
  return Math.round(15 + miles * 1.3);
}

function enrichedForActivity(activity, enrichedMap) {
  const name = activity?.name || activity?.title || "";
  return enrichedMap[name] || enrichedMap[activity?.id] || null;
}

function resolveActivityReference(actRef, activityMap, activityNameMap) {
  if (typeof actRef === "string") {
    return activityMap[actRef] || activityNameMap[actRef.toLowerCase()] || null;
  }
  return actRef || null;
}

function activitySignature(activity) {
  return String(activity?.id || activity?.name || activity?.title || "");
}

function pathDistanceMiles(items) {
  let total = 0;
  let measuredLegs = 0;
  for (let i = 1; i < items.length; i += 1) {
    const miles = distanceMiles(items[i - 1].coords, items[i].coords);
    if (Number.isFinite(miles)) {
      total += miles;
      measuredLegs += 1;
    }
  }
  return measuredLegs > 0 ? total : null;
}

function nearestNeighborPath(locatedItems, startIndex) {
  const remaining = locatedItems.filter((_, index) => index !== startIndex);
  const route = [locatedItems[startIndex]];

  while (remaining.length > 0) {
    const last = route[route.length - 1];
    let bestIndex = 0;
    let bestDistance = Infinity;
    remaining.forEach((candidate, index) => {
      const miles = distanceMiles(last.coords, candidate.coords) ?? Infinity;
      if (miles < bestDistance || (miles === bestDistance && candidate.originalIndex < remaining[bestIndex].originalIndex)) {
        bestDistance = miles;
        bestIndex = index;
      }
    });
    route.push(remaining.splice(bestIndex, 1)[0]);
  }

  return route;
}

function orderActivitiesForDay(activities, enrichedMap) {
  const resolved = (activities || []).filter(Boolean);
  if (resolved.length < 3) {
    return { activities: resolved, orderedBy: "input", mappedStopCount: 0, inputDistanceMiles: 0, optimizedDistanceMiles: 0 };
  }

  const firstFullDayIndex = resolved.findIndex((activity) => durationForActivity(activity) >= 420);
  if (firstFullDayIndex >= 0) {
    const fullDayActivity = resolved[firstFullDayIndex];
    const others = resolved.filter((_, index) => index !== firstFullDayIndex);
    const mappedStopCount = resolved.filter((activity) => coordinatesForActivity(activity, enrichedForActivity(activity, enrichedMap))).length;
    return {
      activities: [fullDayActivity, ...others],
      orderedBy: firstFullDayIndex > 0 ? "anchor" : "input",
      mappedStopCount,
      inputDistanceMiles: 0,
      optimizedDistanceMiles: 0,
    };
  }

  const located = resolved
    .map((activity, originalIndex) => ({
      activity,
      originalIndex,
      coords: coordinatesForActivity(activity, enrichedForActivity(activity, enrichedMap)),
    }))
    .filter((item) => item.coords);

  if (located.length < 3) {
    return { activities: resolved, orderedBy: "input", mappedStopCount: located.length, inputDistanceMiles: 0, optimizedDistanceMiles: 0 };
  }

  const inputDistance = pathDistanceMiles(located) || 0;
  let bestRoute = located;
  let bestDistance = Infinity;
  let bestStart = Infinity;

  located.forEach((_, startIndex) => {
    const route = nearestNeighborPath(located, startIndex);
    const routeDistance = pathDistanceMiles(route) ?? Infinity;
    const routeStart = route[0]?.originalIndex ?? Infinity;
    if (routeDistance < bestDistance || (routeDistance === bestDistance && routeStart < bestStart)) {
      bestRoute = route;
      bestDistance = routeDistance;
      bestStart = routeStart;
    }
  });

  const locatedIndexes = new Set(bestRoute.map((item) => item.originalIndex));
  const unlocated = resolved
    .map((activity, originalIndex) => ({ activity, originalIndex }))
    .filter((item) => !locatedIndexes.has(item.originalIndex));
  const ordered = [...bestRoute.map((item) => item.activity), ...unlocated.map((item) => item.activity)];
  const changed = ordered.map(activitySignature).join("|") !== resolved.map(activitySignature).join("|");

  return {
    activities: ordered,
    orderedBy: changed ? "spatial" : "input",
    mappedStopCount: located.length,
    inputDistanceMiles: Math.round(inputDistance * 10) / 10,
    optimizedDistanceMiles: Number.isFinite(bestDistance) ? Math.round(bestDistance * 10) / 10 : 0,
  };
}

function buildDayRouteMeta(scheduled, orderResult) {
  const mapped = (scheduled || [])
    .filter((item) => item?.status === "scheduled" && !item?.isMeal)
    .map((item) => ({ item, coords: coordinatesForActivity(item) }))
    .filter((item) => item.coords);
  const totalDistance = pathDistanceMiles(mapped) || 0;
  const totalTravelMinutes = (scheduled || []).reduce(
    (sum, item) => sum + (Number(item?.travelFromPreviousMinutes) || 0),
    0,
  );

  return {
    orderedBy: orderResult.orderedBy,
    mappedStopCount: mapped.length,
    totalDistanceMiles: Math.round(totalDistance * 10) / 10,
    totalTravelMinutes,
    inputDistanceMiles: orderResult.inputDistanceMiles,
    optimizedDistanceMiles: orderResult.optimizedDistanceMiles,
  };
}

function activityMatchesRouteStop(activity, routeStop) {
  if (!routeStop?.name) return true;
  const explicitPlace = activity?.cityDisplayName || activity?.city_display_name || activity?.stopName || activity?.location;
  if (!explicitPlace) return true;
  return String(explicitPlace).toLowerCase().includes(String(routeStop.name).toLowerCase());
}

// ── Main Scheduler ─────────────────────────────────────────────────────────

/**
 * Schedule a single day's activities into timed slots.
 *
 * @param {object} day - { day: "Day 1 (2026-05-21)", activities: [...] }
 * @param {object[]} suggestedActivities - full activity objects from AI
 * @param {object} enrichedMap - { activityName: placesData } from Google Places
 * @param {string} dateStr - "2026-05-21"
 * @returns {object} scheduled day with timed activities
 */
function buildMealCard(mealType, mealData, enrichedMap, fallbackName, dayOfWeek = null, earliestStart = 0) {
  // mealData can be: { name, cuisine, note } (new AI format) or a string (legacy)
  if (!mealData && !fallbackName) return null;

  const name = typeof mealData === "object" ? (mealData.name || fallbackName) : (mealData || fallbackName);
  const cuisine = typeof mealData === "object" ? mealData.cuisine : null;
  const note = typeof mealData === "object" ? mealData.note : null;
  const enriched = enrichedMap[name] || null;

  const timeSlots = {
    breakfast: { start: 480, end: 540 },   // 8:00 - 9:00
    lunch:     { start: 720, end: 810 },    // 12:00 - 1:30
    dinner:    { start: 1080, end: 1170 },  // 6:00 - 7:30
  };
  const slot = timeSlots[mealType] || timeSlots.lunch;
  let startTime = Math.max(slot.start, earliestStart);
  let endTime = startTime + slot.end - slot.start;
  let warning = null;
  let openingHoursStr = null;

  // Check enriched opening hours — don't schedule before restaurant opens
  if (enriched?.openingHours && dayOfWeek !== null) {
    const hours = getOpeningHoursForDay(enriched.openingHours, dayOfWeek);
    if (!hours.isOpen) {
      warning = `${name} is closed on this day`;
    } else if (hours?.open && hours.open > startTime) {
      // Restaurant opens later than default slot — shift to opening time
      startTime = hours.open;
      endTime = startTime + (slot.end - slot.start);
      warning = `Opens at ${formatTime(hours.open)} — adjusted from default ${mealType} time`;
    }
    if (hours?.open && hours?.close) {
      openingHoursStr = `${formatTime(hours.open)} - ${formatTime(hours.close)}`;
    }
  }

  return {
    name,
    category: "dining",
    mealType,
    cuisine,
    note,
    scheduledStart: formatTime(startTime),
    scheduledEnd: formatTime(endTime),
    duration: endTime - startTime,
    status: "meal",
    isMeal: true,
    warning,
    openingHours: openingHoursStr,
    enriched: enriched ? {
      rating: enriched.rating,
      address: enriched.address,
      phone: enriched.phone,
      website: enriched.website,
      photos: enriched.photos,
      mapsUrl: enriched.mapsUrl,
      priceLevel: enriched.priceLevel,
      latitude: enriched.latitude,
      longitude: enriched.longitude,
    } : null,
  };
}

const DEFAULT_MAX_ACTIVITY_END_TIME = 1200; // 8:00 PM for adults-only / unspecified trips
const FAMILY_MAX_ACTIVITY_END_TIME = 1080; // 6:00 PM for trips with children
const MIN_VISIBLE_ACTIVITIES_PER_DAY = 2;
const TARGET_VISIBLE_ACTIVITIES_PER_DAY = 3;

function countNonMealActivities(scheduled) {
  return (scheduled || []).filter((item) => !item?.isMeal && item?.status !== "closed").length;
}

const TIP_CLOCK_TIME = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b/gi;

/**
 * The model writes each timing tip before the scheduler picks the slot. A tip that names a clock time
 * outside the slot ("Ideal at 5:30 PM" on a 9:00 AM stop) contradicts the plan, so it is dropped.
 */
function timingTipForSlot(tip, startTime, endTime) {
  const text = String(tip || "");
  for (const match of text.matchAll(TIP_CLOCK_TIME)) {
    const minutes = (Number(match[1]) % 12 + (match[3].toLowerCase() === "p" ? 12 : 0)) * 60 + Number(match[2] || 0);
    if (minutes < startTime - 30 || minutes > endTime) return "";
  }
  return text;
}

function buildScheduledActivity(activity, {
  name,
  enriched,
  duration,
  startTime,
  endTime,
  travelFromPreviousMinutes = 0,
  closeWarning = null,
  openingHours = null,
  repeatAcrossTrip = false,
}) {
  return {
    ...activity,
    ...(activity && "timingTip" in activity ? { timingTip: timingTipForSlot(activity.timingTip, startTime, endTime) } : {}),
    name,
    scheduledStart: formatTime(startTime),
    scheduledEnd: formatTime(endTime),
    duration,
    travelFromPreviousMinutes,
    status: "scheduled",
    warning: closeWarning,
    openingHours,
    ...(repeatAcrossTrip ? { repeatAcrossTrip: true } : {}),
    enriched: enriched ? {
      rating: enriched.rating,
      address: enriched.address,
      phone: enriched.phone,
      website: enriched.website,
      photos: enriched.photos,
      mapsUrl: enriched.mapsUrl,
      priceLevel: enriched.priceLevel,
      latitude: enriched.latitude,
      longitude: enriched.longitude,
    } : null,
  };
}

// Day notes are written with the plan, before scheduling moves or drops stops. Keep only sentences that do not
// name a known stop (a planned activity or a shortlisted place) that is missing from this day.
function notesForScheduledDay(notes, scheduled, suggestedActivities = [], candidates = []) {
  if (typeof notes !== "string" || !notes.trim()) return notes;
  const key = value => String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’‘]/g, "'").trim();
  const onDay = new Set(scheduled.filter(item => item.scheduledStart).map(item => key(item.name)));
  const elsewhere = [
    ...(suggestedActivities || []).map(activity => activity?.name || activity?.title),
    ...(Array.isArray(candidates) ? candidates : []).map(place => place?.canonical_name || place?.name),
  ].map(key).filter(name => name.length >= 5 && !onDay.has(name))
    .map(name => new RegExp(`(?:^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^\\p{L}\\p{N}])`, "u"));
  const sentences = notes.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter(sentence => !elsewhere.some(pattern => pattern.test(key(sentence))));
  return kept.length === sentences.length ? notes : kept.join(" ").trim();
}

function scheduleDay(day, suggestedActivities, enrichedMap, dateStr, usedActivityIds = null, options = {}) {
  const activityMap = {};
  const activityNameMap = {};
  (suggestedActivities || []).forEach((a) => {
    if (a.id) activityMap[a.id] = a;
    if (a.name) activityNameMap[a.name.toLowerCase()] = a;
  });

  const rawActivities = day.activities || [];
  const resolvedActivities = rawActivities
    .map((actRef) => resolveActivityReference(actRef, activityMap, activityNameMap))
    .filter(Boolean);
  const orderResult = orderActivitiesForDay(resolvedActivities, enrichedMap);
  const orderedActivities = orderResult.activities;
  const dayOfWeek = dateStr ? new Date(dateStr + "T12:00:00Z").getDay() : null;

  // Parse meals (new format: { breakfast, lunch, dinner } or legacy string)
  const meals = typeof day.meals === "object" ? day.meals : {};

  const arrivalLeg = dateStr === options.routeStop?.arrivalDate
    ? options.routePlan?.transitLegs?.find(leg => leg.toStopId === options.routeStop.id && leg.mode === "train")
    : null;
  const railMinutes = Math.max(0, Math.round((Number(arrivalLeg?.estimatedHours) || 0) * 60));
  let currentTime = parseTime(DEFAULT_SLOTS.morning.start) + railMinutes;
  const scheduled = [];
  const warnings = [];
  const deferredDuplicates = [];
  const maxActivityEndTime = options.hasChildren
    ? FAMILY_MAX_ACTIVITY_END_TIME
    : Number(options.maxActivityEndTime) || DEFAULT_MAX_ACTIVITY_END_TIME;
  const minimumVisibleActivities = Math.max(
    MIN_VISIBLE_ACTIVITIES_PER_DAY,
    Math.min(TARGET_VISIBLE_ACTIVITIES_PER_DAY, rawActivities.length),
  );

  // No breakfast/lunch — families find those on their own
  // Only dinner is scheduled (at 7 PM)
  let dinnerInserted = false;
  let previousTravelActivity = null;

  if (orderResult.orderedBy === "spatial") {
    warnings.push({
      type: "spatial_order",
      message: "Reordered this day to reduce cross-town backtracking.",
    });
  }

  for (const activity of orderedActivities) {
    if (!activity) continue;

    const name = activity.name || activity.title || "Activity";
    const enriched = enrichedForActivity(activity, enrichedMap);
    const duration = durationForActivity(activity);

    if (!activityMatchesRouteStop(activity, options.routeStop)) {
      warnings.push({
        activity: name,
        type: "wrong_route_stop",
        message: `${name} belongs outside ${options.routeStop.name}, so it was not scheduled on this day.`,
      });
      continue;
    }

    // The list names places outside Kyoto, so it only applies when the city is Kyoto or not known.
    const tripCity = String(options.routeStop?.name || options.destination || "");
    if (options.cityOnly && (!tripCity || /\bkyoto\b/i.test(tripCity.split(",")[0])) && OUTSIDE_KYOTO_CITY.test(name)) {
      const city = tripCity.split(",")[0].trim() || "Kyoto";
      warnings.push({ activity: name, type: "outside_city", message: `${name} requires travel outside ${city}.` });
      continue;
    }

    const hours = activityHours(name, enriched, dayOfWeek, options.cachedAttractions);

    const travelFromPreviousMinutes = previousTravelActivity
      ? estimateTravelMinutes(previousTravelActivity, { activity, enriched })
      : travelFromCenterMinutes(activity, enriched, options.center);

    const centerMiles = milesFromCenter(activity, enriched, options.center);
    if (Number.isFinite(centerMiles) && centerMiles > DAY_TRIP_MILES) {
      warnings.push({
        activity: name,
        type: "day_trip",
        message: `${name} is about ${Math.round(centerMiles)} miles from the trip's base, so it is a day trip with about ${Math.round(travelFromCenterMinutes(activity, enriched, options.center) / 60 * 2) / 2} hours of driving each way.`,
      });
    }

    // Determine start time
    let startTime = currentTime + travelFromPreviousMinutes;

    if (hours?.intervals.length === 0) {
      warnings.push({
        activity: name,
        type: "closed",
        message: `${name} is closed on this day`,
      });
      scheduled.push({
        ...activity,
        name,
        scheduledStart: null,
        scheduledEnd: null,
        duration,
        status: "closed",
        warning: `Closed on this day — consider swapping`,
        enriched: enriched ? {
          rating: enriched.rating,
          address: enriched.address,
          phone: enriched.phone,
          website: enriched.website,
          photos: enriched.photos,
          mapsUrl: enriched.mapsUrl,
          priceLevel: enriched.priceLevel,
        } : null,
      });
      continue;
    }

    if (hours?.intervals.length) startTime = Math.max(startTime, hours.intervals[0][0]);

    // ── Insert dinner when crossing 7 PM (1260 min) ──
    if (!dinnerInserted && startTime >= 1140) {
      const dinnerCard = buildMealCard("dinner", meals.dinner, enrichedMap, "Dinner", dayOfWeek, currentTime + (previousTravelActivity ? 20 : 0));
      if (dinnerCard) {
        scheduled.push(dinnerCard);
        startTime = Math.max(startTime, parseAmPm(dinnerCard.scheduledEnd) + estimateTravelMinutes());
        dinnerInserted = true;
      }
    }

    if (startTime >= maxActivityEndTime) break;

    const slot = findOpenSlot(hours, startTime, duration);
    if (!slot) {
      warnings.push({ activity: name, type: "closes_early", message: `${name} could not fit within its opening hours.` });
      continue;
    }
    startTime = slot.start;
    const endTime = slot.end;
    if (endTime > maxActivityEndTime) {
      const message = `${name} needs ${Math.round(duration / 60)} hours and would run past ${formatTime(maxActivityEndTime)}. Move it earlier or give it its own day.`;
      warnings.push({ activity: name, type: "too_late", message });
      continue;
    }

    // ── Cross-day dedup — skip activities already used on previous days ──
    const actId = activity.id || name;
    if (usedActivityIds && usedActivityIds.has(actId)) {
      deferredDuplicates.push({ actId, activity, name, enriched, duration, hours });
      continue;
    }

    scheduled.push(buildScheduledActivity(activity, {
      name,
      enriched,
      duration,
      startTime,
      endTime,
      travelFromPreviousMinutes,
      openingHours: slot.openingHours,
    }));

    // Track this activity as used for cross-day dedup
    if (usedActivityIds) usedActivityIds.add(actId);

    previousTravelActivity = { activity, enriched };
    currentTime = endTime;
  }

  while (
    countNonMealActivities(scheduled) < minimumVisibleActivities &&
    deferredDuplicates.length > 0 &&
    currentTime < maxActivityEndTime
  ) {
    const duplicate = deferredDuplicates.shift();
    if (!duplicate) break;

    const travelFromPreviousMinutes = previousTravelActivity
      ? estimateTravelMinutes(previousTravelActivity, { activity: duplicate.activity, enriched: duplicate.enriched })
      : travelFromCenterMinutes(duplicate.activity, duplicate.enriched, options.center);
    let startTime = currentTime + travelFromPreviousMinutes;
    if (startTime >= maxActivityEndTime) break;

    const slot = findOpenSlot(duplicate.hours, startTime, duplicate.duration);
    if (!slot) continue;
    startTime = slot.start;
    const endTime = slot.end;
    if (endTime > maxActivityEndTime) {
      warnings.push({
        activity: duplicate.name,
        type: "too_late",
        message: `${duplicate.name} needs ${Math.round(duplicate.duration / 60)} hours and would run past ${formatTime(maxActivityEndTime)}. Move it earlier or give it its own day.`,
      });
      continue;
    }
    const repeatWarning = "Also appears on another day of this trip.";

    scheduled.push(buildScheduledActivity(duplicate.activity, {
      name: duplicate.name,
      enriched: duplicate.enriched,
      duration: duplicate.duration,
      startTime,
      endTime,
      travelFromPreviousMinutes,
      closeWarning: repeatWarning,
      openingHours: slot.openingHours,
      repeatAcrossTrip: true,
    }));

    warnings.push({
      activity: duplicate.name,
      type: "repeat_fallback",
      message: `${duplicate.name} was reused to keep this day from becoming too sparse.`,
    });

    previousTravelActivity = { activity: duplicate.activity, enriched: duplicate.enriched };
    currentTime = endTime;
  }

  // ── Guarantee dinner even if no activity triggered it ──
  if (!dinnerInserted) {
    const dinnerCard = buildMealCard("dinner", meals.dinner, enrichedMap, "Dinner", dayOfWeek, currentTime + (previousTravelActivity ? 20 : 0));
    if (dinnerCard) scheduled.push(dinnerCard);
  }

  const routeMeta = buildDayRouteMeta(scheduled, orderResult);
  if (routeMeta.mappedStopCount >= 2 && (routeMeta.totalDistanceMiles > 60 || routeMeta.totalTravelMinutes > 150)) {
    warnings.push({
      type: "high_travel",
      message: `This day covers about ${routeMeta.totalDistanceMiles} miles between mapped stops. Consider splitting it into neighborhoods.`,
    });
  }

  return {
    day: day.day,
    date: dateStr,
    scheduled,
    warnings,
    notes: notesForScheduledDay(day.notes, scheduled, suggestedActivities, options.cachedAttractions),
    routeMeta,
  };
}

/**
 * Schedule an entire trip's itinerary.
 *
 * @param {object} tripPlan - AI-generated plan with dailyItinerary + suggestedActivities
 * @param {object} enrichedMap - { activityName: placesData }
 * @param {string} startDate - "2026-05-21"
 * @returns {object[]} Array of scheduled days
 */
export function scheduleItinerary(tripPlan, enrichedMap = {}, startDate = null, options = {}) {
  const { dailyItinerary = [], suggestedActivities = [] } = tripPlan;
  const usedActivityIds = new Set(); // Cross-day dedup

  return dailyItinerary.map((day, i) => {
    let dateStr = null;
    if (startDate) {
      const d = new Date(startDate + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + i);
      dateStr = d.toISOString().split("T")[0];
    }
    return scheduleDay(day, suggestedActivities, enrichedMap, dateStr, usedActivityIds, options);
  });
}

/**
 * Batch enrich activities and build the enrichedMap.
 *
 * @param {object[]} suggestedActivities - from AI plan
 * @param {string} destination - trip destination
 * @param {function} enrichFn - enrichActivity function (injected for testing)
 * @returns {object} { activityName: placesData }
 */
export async function batchEnrich(suggestedActivities, destination, enrichFn, dailyItinerary = []) {
  const enrichedMap = {};

  // Collect all items to enrich: activities + restaurant names from meals
  const enrichTargets = [];

  // Activities (up to 10)
  const activities = (suggestedActivities || []).slice(0, 10);
  for (const activity of activities) {
    const name = activity.name || activity.title || "";
    if (name) {
      enrichTargets.push({ name, category: activity.category, id: activity.id });
    }
  }

  // Restaurant names from meal suggestions (up to 9 = 3 meals × 3 days)
  const seenRestaurants = new Set();
  for (const day of (dailyItinerary || []).slice(0, 5)) {
    const meals = typeof day.meals === "object" ? day.meals : {};
    for (const mealType of ["breakfast", "lunch", "dinner"]) {
      const meal = meals[mealType];
      if (meal && typeof meal === "object" && meal.name && !seenRestaurants.has(meal.name)) {
        seenRestaurants.add(meal.name);
        enrichTargets.push({ name: meal.name, category: "restaurant", id: null });
      }
    }
  }

  // Enrich all in parallel (capped at 20)
  const capped = enrichTargets.slice(0, 20);
  await Promise.allSettled(
    capped.map(async ({ name, category, id }) => {
      try {
        const data = await enrichFn(name, destination, category);
        if (data) {
          enrichedMap[name] = data;
          if (id) enrichedMap[id] = data;
        }
      } catch (err) {
        log.warn("Enrich failed", { name, error: err.message });
      }
    })
  );

  log.info("Batch enrich complete", {
    activities: activities.length,
    restaurants: seenRestaurants.size,
    enriched: Object.keys(enrichedMap).length,
    destination,
  });

  return enrichedMap;
}
