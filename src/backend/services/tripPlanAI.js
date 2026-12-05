// AI service: generates a structured trip itinerary in JSON.
// Uses aiClient.js abstraction — supports Anthropic (Haiku) and DeepSeek V3 via AI_PROVIDER env var.
import { callModel } from "../utils/aiClient.js";
import { log } from "../utils/logger.js";
import { sanitizeDestination, sanitizeActivities, isAiResponseSafe } from "./inputSafety.js";
import { buildCachedAttractionsSummary } from "./attractionMemory.js";
import { attachGroundingToPlan, enforceOpeningHours } from "./groundedAttractions.js";
import {
  extractJsonCandidates,
} from "../utils/aiHelpers.js";
import { inclusiveDayCount } from "../utils/dateCalc.js";

const MAX_TOKENS = 16384;
const CHUNK_SIZE_DAYS = 3;
const REPAIR_INPUT_MAX_CHARS = 28000;
const MAX_QUALITY_ISSUES_IN_PROMPT = 8;
const MIN_FAMILY_ACTIVITIES_PER_DAY = 4;

function sanitizeBoolean(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "yes") return true;
    if (lower === "false" || lower === "no") return false;
  }
  return fallback;
}

function normalizeMealField(meals) {
  if (!meals) return "";
  if (typeof meals === "string") return meals.trim();
  if (typeof meals !== "object") return String(meals);

  const normalizeMeal = (value) => {
    if (!value) return "";
    if (typeof value === "string") return value.trim();
    if (typeof value !== "object") return String(value);
    return {
      name: String(value.name || value.title || "").trim(),
      cuisine: value.cuisine ? String(value.cuisine).trim() : undefined,
      note: value.note ? String(value.note).trim() : undefined,
    };
  };

  const normalized = {
    breakfast: normalizeMeal(meals.breakfast),
    lunch: normalizeMeal(meals.lunch),
    dinner: normalizeMeal(meals.dinner),
  };

  if (!normalized.breakfast && !normalized.lunch && !normalized.dinner) {
    return "";
  }

  return normalized;
}

function isMajorThemeParkActivity(activity) {
  const name = String(activity?.name || activity?.title || "").toLowerCase();
  const category = String(activity?.category || "").toLowerCase().replace(/\s+/g, "_");
  return (
    category === "theme_park" ||
    category === "theme_parks" ||
    /\b(disneyland|disneysea|disney world|universal studios|universal orlando|legoland|six flags|theme park|amusement park)\b/.test(name)
  );
}

function normalizeActivityDuration(activity) {
  const rawDuration = String(activity?.duration || "2 hours").trim();
  if (isMajorThemeParkActivity(activity)) return "full day";
  return rawDuration;
}

function normalizeTripPlanShape(parsed, { expectedDays = null, maxActivities = null } = {}) {
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Trip plan response was not an object");
  }

  const rawActivities = Array.isArray(parsed.suggestedActivities)
    ? parsed.suggestedActivities
    : Array.isArray(parsed.activities)
      ? parsed.activities
      : [];

  const suggestedActivities = rawActivities
    .map((activity, index) => {
      const safe = typeof activity === "string" ? { name: activity } : (activity || {});
      const fallbackName = String(safe.name || safe.title || `Activity ${index + 1}`).trim();
      return {
        id: String(safe.id || `act-${index + 1}`),
        name: fallbackName,
        category: String(safe.category || "general").trim().toLowerCase().replace(/\s+/g, "_"),
        description: String(safe.description || safe.reason || "").trim(),
        whatItIs: String(safe.whatItIs || safe.description || safe.summary || "").trim(),
        whyRecommended: String(safe.whyRecommended || safe.reason || "").trim(),
        timingTip: String(safe.timingTip || safe.bestTime || "").trim(),
        duration: normalizeActivityDuration(safe),
        kidFriendly: sanitizeBoolean(safe.kidFriendly, true),
        weatherDependent: sanitizeBoolean(safe.weatherDependent, false),
        ...(safe.petFriendly !== undefined ? { petFriendly: sanitizeBoolean(safe.petFriendly, false) } : {}),
      };
    })
    .filter((activity) => activity.name);

  const trimmedActivities = maxActivities
    ? suggestedActivities.slice(0, maxActivities)
    : suggestedActivities;
  const validIds = new Set(trimmedActivities.map((activity) => activity.id));

  const rawDays = Array.isArray(parsed.dailyItinerary)
    ? parsed.dailyItinerary
    : Array.isArray(parsed.itinerary)
      ? parsed.itinerary
      : [];

  const dailyItinerary = rawDays
    .map((day, index) => {
      const safe = day && typeof day === "object" ? day : { day: `Day ${index + 1}`, activities: [] };
      const rawDayActivities = Array.isArray(safe.activities)
        ? safe.activities
        : Array.isArray(safe.items)
          ? safe.items
          : [];

      const activities = rawDayActivities
        .map((entry, entryIndex) => {
          if (typeof entry === "string") return entry;
          if (entry && typeof entry === "object") {
            if (entry.id && validIds.has(String(entry.id))) return String(entry.id);
            if (entry.name) {
              const match = trimmedActivities.find((activity) => activity.name === entry.name);
              if (match) return match.id;
              const fallbackId = `day-${index + 1}-activity-${entryIndex + 1}`;
              if (!validIds.has(fallbackId)) {
                trimmedActivities.push({
                  id: fallbackId,
                  name: String(entry.name).trim(),
                  category: String(entry.category || "general").trim().toLowerCase().replace(/\s+/g, "_"),
                  description: String(entry.description || "").trim(),
                  whatItIs: String(entry.whatItIs || entry.description || "").trim(),
                  whyRecommended: String(entry.whyRecommended || entry.reason || "").trim(),
                  timingTip: String(entry.timingTip || entry.bestTime || "").trim(),
                  duration: String(entry.duration || "2 hours").trim(),
                  kidFriendly: sanitizeBoolean(entry.kidFriendly, true),
                  weatherDependent: sanitizeBoolean(entry.weatherDependent, false),
                  ...(entry.petFriendly !== undefined ? { petFriendly: sanitizeBoolean(entry.petFriendly, false) } : {}),
                });
                validIds.add(fallbackId);
              }
              return fallbackId;
            }
          }
          return null;
        })
        .filter(Boolean);

      return {
        day: String(safe.day || safe.date || `Day ${index + 1}`).trim(),
        activities,
        meals: normalizeMealField(safe.meals),
        notes: String(safe.notes || "").trim(),
      };
    })
    .filter((day) => day.activities.length > 0 || day.meals || day.notes);

  if (trimmedActivities.length === 0 || dailyItinerary.length === 0) {
    throw new Error("Missing required trip-plan arrays");
  }

  return {
    overview: String(parsed.overview || parsed.summary || "").trim(),
    suggestedActivities: trimmedActivities,
    dailyItinerary: expectedDays ? dailyItinerary.slice(0, expectedDays) : dailyItinerary,
    tips: Array.isArray(parsed.tips)
      ? parsed.tips.map((tip) => String(tip).trim()).filter(Boolean).slice(0, 5)
      : [],
  };
}

function parseTripPlanResponse(responseText, options = {}) {
  // Attempts tolerant parsing because model output may include markdown wrappers.
  const candidates = extractJsonCandidates(responseText);

  let lastError = null;
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      return normalizeTripPlanShape(parsed, options);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("AI returned invalid format. Please try again.");
}

function analyzeTripPlanQuality(tripPlan) {
  const activityMap = new Map(
    toActivityArray(tripPlan?.suggestedActivities).map((activity) => [String(activity.id), activity]),
  );
  const duplicates = [];
  const seenByName = new Map();

  for (const day of tripPlan?.dailyItinerary || []) {
    for (const activityId of day.activities || []) {
      const activity = activityMap.get(String(activityId));
      const normalizedName = String(activity?.name || activityId || "").trim().toLowerCase();
      if (!normalizedName) continue;
      const seenOnDay = seenByName.get(normalizedName);
      if (seenOnDay && seenOnDay !== day.day) {
        duplicates.push({
          name: activity?.name || String(activityId),
          firstDay: seenOnDay,
          repeatedDay: day.day,
        });
      } else if (!seenOnDay) {
        seenByName.set(normalizedName, day.day);
      }
    }
  }

  return {
    duplicates,
  };
}

function toActivityArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeActivityKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ");
}

function slugifyActivityId(value) {
  return normalizeActivityKey(value).replace(/\s+/g, "-").replace(/^-+|-+$/g, "");
}

function mapDurationBucket(durationBucket) {
  const lower = String(durationBucket || "").trim().toLowerCase();
  if (!lower) return "2 hours";
  if (lower === "under_1h") return "45 minutes";
  if (lower === "1_2h") return "1-2 hours";
  if (lower === "2_4h") return "2-4 hours";
  if (lower === "half_day") return "half day";
  if (lower === "full_day") return "full day";
  return lower.replace(/_/g, " ");
}

function buildCachedReplacementActivity(attraction, index, { hasPets = false } = {}) {
  const name = String(attraction?.canonical_name || attraction?.canonicalName || attraction?.name || "").trim();
  const slug = slugifyActivityId(name) || `cached-activity-${index + 1}`;
  const category = String(attraction?.category || "general").trim().toLowerCase().replace(/\s+/g, "_");
  const summary = String(
    attraction?.short_summary || attraction?.shortSummary || attraction?.what_it_is || attraction?.whatItIs || "",
  ).trim();
  const whyRecommended = String(attraction?.why_recommended || attraction?.whyRecommended || summary || "").trim();
  const timingTip = String(attraction?.timing_tip || attraction?.timingTip || "").trim();
  const kidAppeal = Number(attraction?.kid_appeal_score || 0);
  const indoorOutdoor = String(attraction?.indoor_outdoor || attraction?.indoorOutdoor || "").trim().toLowerCase();

  return {
    id: `cache-${slug}-${index + 1}`,
    name,
    category,
    description: summary,
    whatItIs: String(attraction?.what_it_is || attraction?.whatItIs || summary).trim(),
    whyRecommended,
    timingTip,
    duration: normalizeActivityDuration({
      name,
      category,
      duration: mapDurationBucket(attraction?.duration_bucket || attraction?.durationBucket),
    }),
    kidFriendly: Boolean(attraction?.stroller_friendly || kidAppeal >= 6),
    weatherDependent: indoorOutdoor ? indoorOutdoor !== "indoor" : true,
    ...(hasPets ? { petFriendly: Boolean(attraction?.pet_friendly || attraction?.petFriendly) } : {}),
  };
}

function buildCachedDayPools(cachedAttractions, expectedDays, { maxPerDay = 4 } = {}) {
  const totalDays = Math.max(1, Math.min(expectedDays || 1, 7));
  const pools = Array.from({ length: totalDays }, () => []);
  const candidateLimit = Math.min(cachedAttractions.length, totalDays * maxPerDay * 2);
  const candidates = toActivityArray(cachedAttractions).slice(0, candidateLimit);

  candidates.forEach((attraction, index) => {
    const category = normalizeActivityKey(attraction?.category);
    const area = normalizeActivityKey(attraction?.city_display_name || attraction?.cityDisplayName);
    let bestPoolIndex = 0;
    let bestScore = Number.NEGATIVE_INFINITY;

    pools.forEach((pool, poolIndex) => {
      const sameCategoryCount = pool.filter((item) => item.category === category).length;
      const sameAreaCount = area ? pool.filter((item) => item.area === area).length : 0;
      const fillScore = (maxPerDay - Math.min(pool.length, maxPerDay)) * 3;
      const diversityScore = (sameCategoryCount * -3) + (sameAreaCount * -2);
      const balanceScore = poolIndex * -0.1;
      const totalScore = fillScore + diversityScore + balanceScore;
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestPoolIndex = poolIndex;
      }
    });

    pools[bestPoolIndex].push({
      attraction,
      index,
      name: String(attraction?.canonical_name || attraction?.canonicalName || attraction?.name || "").trim(),
      category: String(attraction?.category || "general").trim().toLowerCase(),
      area,
    });
  });

  return pools;
}

function buildReplacementPool(suggestedActivities, cachedAttractions, options = {}) {
  const pool = [];
  const byName = new Map();
  const dayPools = buildCachedDayPools(cachedAttractions, options.expectedDays, { maxPerDay: options.maxPerDay || 4 });

  toActivityArray(suggestedActivities).forEach((activity) => {
    const normalizedName = normalizeActivityKey(activity?.name);
    if (normalizedName && !byName.has(normalizedName)) {
      byName.set(normalizedName, activity);
    }
    pool.push({ ...activity, _source: "existing" });
  });

  dayPools.forEach((dayPool, dayIndex) => {
    dayPool.forEach(({ attraction, index }) => {
      const candidate = buildCachedReplacementActivity(attraction, index, options);
      const normalizedName = normalizeActivityKey(candidate.name);
      if (normalizedName && byName.has(normalizedName)) return;
      if (normalizedName) byName.set(normalizedName, candidate);
      pool.push({ ...candidate, _source: "cache", _preferredDayIndex: dayIndex });
    });
  });

  return pool;
}

function scoreReplacementCandidate(candidate, duplicateActivity, {
  usedIds,
  seenNames,
  sameDayNames,
  preferredDayIndex = null,
  dayCategories = new Set(),
} = {}) {
  if (!candidate?.id) return Number.NEGATIVE_INFINITY;

  const normalizedName = normalizeActivityKey(candidate.name);
  if (!normalizedName) return Number.NEGATIVE_INFINITY;
  if (usedIds.has(String(candidate.id))) return Number.NEGATIVE_INFINITY;
  if (seenNames.has(normalizedName)) return Number.NEGATIVE_INFINITY;
  if (sameDayNames.has(normalizedName)) return Number.NEGATIVE_INFINITY;

  let score = 0;
  if (duplicateActivity?.category && candidate.category === duplicateActivity.category) score += 6;
  if (duplicateActivity?.kidFriendly === candidate.kidFriendly) score += 1.5;
  if (duplicateActivity?.weatherDependent === candidate.weatherDependent) score += 1;
  if (candidate._source === "existing") score += 0.5;
  if (preferredDayIndex !== null && candidate._preferredDayIndex === preferredDayIndex) score += 4;
  if (dayCategories.has(candidate.category)) score += 2;
  else score += 0.75;

  return score;
}

function repairTripPlanDuplicates(tripPlan, cachedAttractions = [], options = {}) {
  const clonedPlan = {
    ...tripPlan,
    suggestedActivities: toActivityArray(tripPlan?.suggestedActivities).map((activity) => ({ ...activity })),
    dailyItinerary: toActivityArray(tripPlan?.dailyItinerary).map((day) => ({
      ...day,
      activities: Array.isArray(day?.activities) ? [...day.activities] : [],
    })),
  };
  const activityMap = new Map(
    clonedPlan.suggestedActivities.map((activity) => [String(activity.id), activity]),
  );
  const replacementPool = buildReplacementPool(clonedPlan.suggestedActivities, cachedAttractions, options);
  const seenNames = new Map();
  const usedIds = new Set();
  let replacements = 0;
  let topUps = 0;
  const minimumActivitiesPerDay = Math.max(0, options.minimumActivitiesPerDay || 0);

  clonedPlan.dailyItinerary.forEach((day, dayIndex) => {
    const reservedNames = new Set(clonedPlan.dailyItinerary.slice(dayIndex + 1)
      .flatMap(later => later.activities || [])
      .map(id => normalizeActivityKey(activityMap.get(String(id))?.name)).filter(Boolean));
    const originalDayActivities = (day.activities || [])
      .map((activityId) => activityMap.get(String(activityId)))
      .filter(Boolean);
    const originalDayCategories = new Set(
      originalDayActivities.map((activity) => activity.category).filter(Boolean),
    );
    const sameDayNames = new Set(
      (day.activities || [])
        .map((activityId) => activityMap.get(String(activityId))?.name)
        .map((name) => normalizeActivityKey(name))
        .filter(Boolean),
    );

    day.activities = (day.activities || []).map((activityId) => {
      const currentId = String(activityId);
      const currentActivity = activityMap.get(currentId);
      const normalizedName = normalizeActivityKey(currentActivity?.name || currentId);

      if (!normalizedName) {
        usedIds.add(currentId);
        return currentId;
      }

      if (!seenNames.has(normalizedName)) {
        seenNames.set(normalizedName, day.day);
        usedIds.add(currentId);
        return currentId;
      }

      sameDayNames.delete(normalizedName);

      let bestCandidate = null;
      let bestScore = Number.NEGATIVE_INFINITY;
      for (const candidate of replacementPool) {
        if (reservedNames.has(normalizeActivityKey(candidate.name))) continue;
        const candidateScore = scoreReplacementCandidate(candidate, currentActivity, {
          usedIds,
          seenNames,
          sameDayNames,
          preferredDayIndex: dayIndex,
          dayCategories: originalDayCategories,
        });
        if (candidateScore > bestScore) {
          bestScore = candidateScore;
          bestCandidate = candidate;
        }
      }

      if (!bestCandidate || bestScore === Number.NEGATIVE_INFINITY) {
        sameDayNames.add(normalizedName);
        usedIds.add(currentId);
        return currentId;
      }

      if (!activityMap.has(String(bestCandidate.id))) {
        clonedPlan.suggestedActivities.push({ ...bestCandidate });
        activityMap.set(String(bestCandidate.id), bestCandidate);
      }

      const replacementName = normalizeActivityKey(bestCandidate.name);
      if (replacementName) {
        seenNames.set(replacementName, day.day);
        sameDayNames.add(replacementName);
      }
      usedIds.add(String(bestCandidate.id));
      replacements += 1;
      return String(bestCandidate.id);
    });

    const currentDayNames = new Set(
      (day.activities || [])
        .map((activityId) => activityMap.get(String(activityId))?.name)
        .map((name) => normalizeActivityKey(name))
        .filter(Boolean),
    );
    const currentDayCategories = new Set(
      (day.activities || [])
        .map((activityId) => activityMap.get(String(activityId))?.category)
        .filter(Boolean),
    );
    const targetActivities = Math.max(
      minimumActivitiesPerDay,
      Math.min(Math.max(originalDayActivities.length, day.activities.length), 6),
    );

    while ((day.activities || []).length < targetActivities) {
      let bestCandidate = null;
      let bestScore = Number.NEGATIVE_INFINITY;

      for (const candidate of replacementPool) {
        if (reservedNames.has(normalizeActivityKey(candidate.name))) continue;
        const candidateScore = scoreReplacementCandidate(candidate, null, {
          usedIds,
          seenNames,
          sameDayNames: currentDayNames,
          preferredDayIndex: dayIndex,
          dayCategories: currentDayCategories.size > 0 ? currentDayCategories : originalDayCategories,
        });
        if (candidateScore > bestScore) {
          bestScore = candidateScore;
          bestCandidate = candidate;
        }
      }

      if (!bestCandidate || bestScore === Number.NEGATIVE_INFINITY) break;

      if (!activityMap.has(String(bestCandidate.id))) {
        clonedPlan.suggestedActivities.push({ ...bestCandidate });
        activityMap.set(String(bestCandidate.id), bestCandidate);
      }

      day.activities.push(String(bestCandidate.id));
      usedIds.add(String(bestCandidate.id));
      const normalizedName = normalizeActivityKey(bestCandidate.name);
      if (normalizedName) {
        currentDayNames.add(normalizedName);
        seenNames.set(normalizedName, day.day);
      }
      if (bestCandidate.category) currentDayCategories.add(bestCandidate.category);
      topUps += 1;
    }
  });

  return replacements > 0 || topUps > 0 ? clonedPlan : tripPlan;
}

function buildDaySpecificShortlist(cachedAttractions, expectedDays, { maxPerDay = 4 } = {}) {
  return buildCachedDayPools(cachedAttractions, expectedDays, { maxPerDay })
    .map((pool, index) => {
      if (!pool.length) return null;
      const items = pool
        .map((item) => `${item.name} [${item.category || "general"}]`)
        .join("; ");
      return `- Day ${index + 1} primary pool: ${items}`;
    })
    .filter(Boolean)
    .join("\n");
}

function assertTripPlanQuality(tripPlan) {
  const quality = analyzeTripPlanQuality(tripPlan);
  if (quality.duplicates.length > 0) {
    const issueSummary = quality.duplicates
      .slice(0, MAX_QUALITY_ISSUES_IN_PROMPT)
      .map((dup) => `${dup.name} appears on ${dup.firstDay} and ${dup.repeatedDay}`)
      .join("; ");
    const error = new Error(`Trip plan repeats activities across days: ${issueSummary}`);
    error.code = "TRIP_PLAN_REPEATS";
    error.quality = quality;
    throw error;
  }
  return tripPlan;
}

function getTripPlanMaxTokens(startDate, endDate, { compact = false } = {}) {
  const days = inclusiveDayCount(startDate, endDate);
  return Math.min(MAX_TOKENS, Math.max(12000, days * 2200));
}

async function requestTripPlan({ system, user, maxTokens, timeoutMs, signal, validateResponse }, deps, { cache = false } = {}) {
  // Shared model-call wrapper — delegates to aiClient for provider-agnostic model calls.
  // cache=true enables Anthropic prompt caching on the system message (first attempt only).
  return callModel({ system, user, maxTokens, timeoutMs, signal, validateResponse, temperature: 0, caller: "tripPlan", provider: process.env.AI_PROVIDER_TRIP_PLAN || "openai", cacheSystemPrompt: cache }, deps);
}

function buildRepairPrompt(brokenText) {
  // Repair prompt constrains schema so downstream UI can trust required arrays.
  const text = (brokenText || "").slice(0, REPAIR_INPUT_MAX_CHARS);
  return {
    system: `You are a JSON repair tool. Fix the malformed JSON and return ONLY valid JSON with this exact shape:
{
  "overview": "string",
  "suggestedActivities": [
    {
      "id": "string",
      "name": "string",
      "category": "string",
      "description": "string",
      "whatItIs": "string",
      "whyRecommended": "string",
      "timingTip": "string",
      "duration": "string",
      "kidFriendly": true,
      "weatherDependent": false
    }
  ],
  "dailyItinerary": [
    {
      "day": "string",
      "activities": ["string"],
      "meals": "string",
      "notes": "string"
    }
  ],
  "tips": ["string"]
}

Rules:
- Preserve existing meaning as much as possible.
- Do not add markdown fences or commentary.
- Ensure booleans remain booleans.
- If a field is missing, use short sensible defaults.
- Output valid JSON only.`,
    user: `Malformed JSON:\n${text}`,
  };
}

async function repairTripPlanJson(brokenText, deps, options = {}) {
  // Last-resort recovery path — uses the same aiClient abstraction.
  const { system, user } = buildRepairPrompt(brokenText);
  return callModel({ system, user, maxTokens: MAX_TOKENS, temperature: 0, caller: "tripPlan:repair", ...options }, deps);
}

function buildQualityRetryPrompt(basePrompt, qualityError) {
  const duplicateLines = qualityError?.quality?.duplicates?.slice(0, MAX_QUALITY_ISSUES_IN_PROMPT)
    .map((dup) => `- ${dup.name}: ${dup.firstDay} and ${dup.repeatedDay}`)
    .join("\n");

  return {
    system: `${basePrompt.system}

QUALITY FAILURE FROM PRIOR ATTEMPT:
- The previous itinerary reused the same attractions on multiple days.
- This is invalid. Regenerate the ENTIRE itinerary so every activity appears on only one day.
- If you need variety, choose different real attractions in the same destination.
- Do not recycle attractions just to fill the day count.`,
    user: `${basePrompt.user}

The last attempt failed quality checks because these activities were repeated across different days:
${duplicateLines || "- repeated activities were detected"}

Regenerate the full trip plan as strict JSON. Every day must be distinct and no activity may appear on multiple days.`,
  };
}

export async function generateTripPlan(tripData, weatherForecast, deps = {}) {
  const {
    destination: rawDestination, startDate, endDate, activities: rawActivities,
    children = [], tripType = null, countryCode = "US", foodPreferences = null,
    pets = [], plannerSummary = "", cachedAttractions = [], cityOnly = false, routeStop = null, routePlan = null, _continuationContext = "",
  } = tripData;
  if (deps.requireVerifiedPool && !cachedAttractions.length) throw new Error("Verified places unavailable for this trip segment");
  const expectedDays = inclusiveDayCount(startDate, endDate);
  const maxActivities = Math.max(expectedDays * 6, 10);
  const destination = sanitizeDestination(rawDestination);
  const activities = sanitizeActivities(rawActivities);
  const options = { tripType, countryCode, foodPreferences, pets, plannerSummary, cachedAttractions, cityOnly, routeStop, routePlan, continuationContext: _continuationContext };
  const primaryPrompt = buildTripPlanPrompt(destination, startDate, endDate, activities, children, weatherForecast, options);
  const configuredTimeout = Number(process.env.AI_TRIP_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? Math.min(configuredTimeout, 180_000) : 150_000;
  const deadlineAt = Date.now() + timeoutMs;
  let lastError;
  let repairSource = "";
  let validatedPlan;

  const validateResponse = (text) => {
    repairSource = text;
    if (!isAiResponseSafe(text)) throw new Error("AI response failed safety check");
    let parsed;
    try { parsed = parseTripPlanResponse(text, { expectedDays, maxActivities }); }
    catch { throw new Error("Trip plan returned invalid JSON or schema"); }
    const ids = new Set(parsed.suggestedActivities.map(activity => activity.id));
    if (parsed.dailyItinerary.length !== expectedDays ||
        parsed.dailyItinerary.some(day => !day.activities.length || day.activities.some(id => !ids.has(id)))) {
      throw new Error("Trip plan has missing days or invalid activity references");
    }
    const checked = assertTripPlanQuality(repairTripPlanDuplicates(parsed, cachedAttractions, {
      hasPets: pets.length > 0, expectedDays,
      minimumActivitiesPerDay: children.length > 0 ? MIN_FAMILY_ACTIVITIES_PER_DAY : 3,
    }));
    const { tripPlan: onTime, changes } = enforceOpeningHours(checked, cachedAttractions, { startDate });
    if (changes.length) log.info("trip-plan:hours-corrected", { destination, changes: changes.slice(0, 10) });
    const { tripPlan, stats } = attachGroundingToPlan(onTime, cachedAttractions);
    if (stats) {
      log.info("trip-plan:grounding", { destination, total: stats.total, matched: stats.matched, ratio: Number(stats.ratio.toFixed(2)), unmatched: stats.unmatched.slice(0, 8) });
      tripPlan.grounding = { total: stats.total, matched: stats.matched, ratio: stats.ratio };
    }
    validatedPlan = tripPlan;
  };

  // Provider recovery runs inside validation. One compact regeneration and one
  // repair remain available, but all work shares a single user-facing deadline.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (deps.signal?.aborted || deps.shouldAbort?.()) throw Object.assign(new Error("Trip generation cancelled"), { name: "AbortError" });
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) break;
    const prompt = attempt === 0 ? primaryPrompt : lastError?.code === "TRIP_PLAN_REPEATS"
      ? buildQualityRetryPrompt(primaryPrompt, lastError)
      : buildTripPlanPrompt(destination, startDate, endDate, activities, children, weatherForecast, { ...options, compact: true });
    try {
      await requestTripPlan({ ...prompt, maxTokens: getTripPlanMaxTokens(startDate, endDate),
        timeoutMs: Math.max(1, Math.floor(remainingMs * 0.8)), signal: deps.signal, validateResponse,
      }, deps, { cache: attempt === 0 });
      return validatedPlan;
    } catch (error) {
      lastError = error;
      if (deps.signal?.aborted || deps.shouldAbort?.()) throw Object.assign(error, { name: "AbortError" });
      log.warn("Trip generation attempt exhausted its provider chain", { attempt: attempt + 1, error: error.message });
    }
  }

  const remainingMs = deadlineAt - Date.now();
  if (repairSource && remainingMs > 0) {
    try {
      await repairTripPlanJson(repairSource, deps, { timeoutMs: remainingMs, signal: deps.signal, validateResponse });
      return validatedPlan;
    } catch (error) { lastError = error; }
  }
  if (deps.signal?.aborted || deps.shouldAbort?.()) throw Object.assign(lastError || new Error("Trip generation cancelled"), { name: "AbortError" });
  throw new Error("Failed to generate a complete trip plan: " + (lastError?.message || "generation deadline exceeded"));
}

// ── Progressive itinerary batches ───────────────────────────────────────────

/**
 * Split an inclusive date range into small batches for progressive results.
 * @param {string} startDate — YYYY-MM-DD
 * @param {string} endDate — YYYY-MM-DD
 * @returns {Array<{startDate, endDate, dayOffset, chunkIndex, totalChunks}>}
 */
export function computeChunks(startDate, endDate) {
  const start = new Date(startDate + "T12:00:00Z");
  const end = new Date(endDate + "T12:00:00Z");
  const totalDays = inclusiveDayCount(startDate, endDate);

  if (totalDays <= CHUNK_SIZE_DAYS) {
    return [{ startDate, endDate, dayOffset: 0, chunkIndex: 0, totalChunks: 1 }];
  }

  const chunks = [];
  let cursor = new Date(start);
  let offset = 0;

  while (cursor <= end) {
    const chunkEnd = new Date(cursor);
    chunkEnd.setUTCDate(chunkEnd.getUTCDate() + CHUNK_SIZE_DAYS - 1);
    const actualEnd = chunkEnd > end ? end : chunkEnd;

    chunks.push({
      startDate: cursor.toISOString().split("T")[0],
      endDate: actualEnd.toISOString().split("T")[0],
      dayOffset: offset,
      chunkIndex: chunks.length,
      totalChunks: 0, // filled below
    });

    offset += CHUNK_SIZE_DAYS;
    cursor = new Date(actualEnd);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  // Fill totalChunks
  for (const c of chunks) c.totalChunks = chunks.length;
  return chunks;
}

/**
 * Merge multiple chunk results into a single tripPlan.
 * @param {Array<object>} chunkResults — array of parseTripPlanResponse outputs
 * @returns {object} merged tripPlan with combined dailyItinerary, activities, tips
 */
export function mergeTripPlanChunks(chunkResults) {
  if (chunkResults.length === 1) return chunkResults[0];

  const merged = {
    overview: chunkResults[0].overview || "",
    suggestedActivities: [],
    dailyItinerary: [],
    tips: [],
  };

  const seenActivityIds = new Set();

  for (const chunk of chunkResults) {
    // Merge activities (deduplicate by id)
    for (const act of (chunk.suggestedActivities || [])) {
      if (!seenActivityIds.has(act.id)) {
        seenActivityIds.add(act.id);
        merged.suggestedActivities.push(act);
      }
    }

    // Append daily itinerary
    merged.dailyItinerary.push(...(chunk.dailyItinerary || []));

    // Collect tips
    merged.tips.push(...(chunk.tips || []));
  }

  // Deduplicate tips
  merged.tips = [...new Set(merged.tips)];

  return merged;
}

/**
 * Generate a trip plan in batches of at most three days.
 * Returns results one chunk at a time via the onChunk callback.
 *
 * @param {object} tripData — full trip data
 * @param {object} weather — weather forecast
 * @param {function} onChunk — called with (chunkTripPlan, chunkMeta) for each chunk
 * @param {object} deps — DI for testing
 */
/**
 * The model is told which places earlier batches used, but may still repeat one. Swap each repeat for an unused
 * shortlisted place, drop it when its day has other stops, and keep it only when it is the day's single stop.
 */
function replaceEarlierRepeats(plan, wasUsed, pool = [], options = {}) {
  const activities = new Map((plan?.suggestedActivities || []).map(activity => [String(activity.id), activity]));
  const isRepeat = id => wasUsed(normalizeActivityKey(activities.get(String(id))?.name || ""));
  const planNames = new Set([...activities.values()].map(activity => normalizeActivityKey(activity.name)));
  const spares = (Array.isArray(pool) ? pool : [])
    .map((attraction, index) => buildCachedReplacementActivity(attraction, index, options))
    .filter(activity => activity.name && !planNames.has(normalizeActivityKey(activity.name)) && !wasUsed(normalizeActivityKey(activity.name)));
  if (!(plan?.dailyItinerary || []).some(day => (day.activities || []).some(isRepeat))) return plan;
  const added = [];
  const swap = (day, onlyRepeats) => {
    const ids = day.activities || [];
    const fresh = ids.filter(id => !isRepeat(id));
    if (onlyRepeats !== !fresh.length) return day;
    const next = ids.flatMap(id => {
      if (!isRepeat(id)) return [id];
      const spare = spares.shift();
      if (spare) { added.push(spare); return [spare.id]; }
      return fresh.length ? [] : [id];
    });
    return { ...day, activities: [...new Set(next)] };
  };
  // Days that hold nothing but repeats get the spare places first, since the others can simply drop theirs.
  const dailyItinerary = plan.dailyItinerary.map(day => swap(day, true)).map(day => swap(day, false));
  return { ...plan, suggestedActivities: [...plan.suggestedActivities, ...added], dailyItinerary };
}

export async function generateTripPlanChunked(tripData, weather, onChunk, deps = {}) {
  const generateTripPlanFn = deps.generateTripPlanFn || generateTripPlan;
  const throwIfAborted = () => {
    if (!deps?.shouldAbort?.()) return;
    const err = new Error("Trip generation aborted");
    err.name = "AbortError";
    throw err;
  };
  const chunks = computeChunks(tripData.startDate, tripData.endDate);

  if (chunks.length === 1) {
    throwIfAborted();
    // Short trip — single generation
    const result = await generateTripPlanFn(tripData, weather, deps);
    throwIfAborted();
    onChunk(result, { chunk: 1, totalChunks: 1, dayOffset: 0 });
    return result;
  }

  // Multi-chunk generation
  const chunkResults = [];
  for (const chunk of chunks) {
    throwIfAborted();
    const chunkData = {
      ...tripData,
      startDate: chunk.startDate,
      endDate: chunk.endDate,
    };

    const totalDays = inclusiveDayCount(tripData.startDate, tripData.endDate);
    // The client shows chunk 1's overview for the whole trip, so chunk 1 must know the full length.
    if (chunk.chunkIndex === 0) {
      const chunkDays = inclusiveDayCount(chunk.startDate, chunk.endDate);
      chunkData._continuationContext = `This is days 1-${chunkDays} of a ${totalDays}-day trip (${tripData.startDate} to ${tripData.endDate}); the remaining days are planned separately. Write the overview for the whole ${totalDays}-day trip, not just these days.`;
    }

    // For chunk 2+, add continuation context
    let wasUsed = null;
    if (chunk.chunkIndex > 0 && chunkResults.length > 0) {
      const prevDays = chunkResults.flatMap(r => r.dailyItinerary || []);
      const prevActivities = chunkResults.flatMap(r => (r.suggestedActivities || []).map(a => a.name));
      const chunkDays = inclusiveDayCount(chunk.startDate, chunk.endDate);
      const used = prevActivities.map(normalizeActivityKey).filter(Boolean);
      wasUsed = (name) => used.some((u) => u === name || u.startsWith(`${name} `) || name.startsWith(`${u} `));
      // Take places already used out of this chunk's shortlist. The cache backfill and the model both drew
      // from the full list, which is how a stop came back on a later day.
      if (Array.isArray(tripData.cachedAttractions)) {
        chunkData.cachedAttractions = tripData.cachedAttractions.filter((attraction) => {
          const name = normalizeActivityKey(attraction?.canonical_name || attraction?.canonicalName || attraction?.name);
          return !name || !wasUsed(name);
        });
      }
      chunkData._continuationContext = `This is days ${chunk.dayOffset + 1}-${chunk.dayOffset + chunkDays} of a ${inclusiveDayCount(tripData.startDate, tripData.endDate)}-day trip. Previous days already planned: ${prevDays.map(d => d.day).join(", ")}. Activities already suggested: ${prevActivities.join(", ")}. Avoid repeating the same activities. Continue with new experiences.`;
    }

    let generated = await generateTripPlanFn(chunkData, weather, deps);
    if (wasUsed) generated = replaceEarlierRepeats(generated, wasUsed, chunkData.cachedAttractions, { hasPets: (tripData.pets || []).length > 0 });
    // Every model call starts its IDs and day labels locally. Namespace them
    // before streaming or merging so later days keep their own attractions.
    const idMap = new Map((generated.suggestedActivities || []).map(activity => [activity.id, `chunk-${chunk.chunkIndex + 1}:${activity.id}`]));
    const dayNumbers = new Map((generated.dailyItinerary || []).map((day, index) => [
      String(day.day).match(/^Day\s+(\d+)/i)?.[1], index + chunk.dayOffset + 1,
    ]));
    // Continuations may already use global day numbers. Date order, rather
    // than the model's chosen numbering, determines the final day label.
    const globalDay = label => String(label).replace(/^Day\s+(\d+)/i, (original, day) =>
      dayNumbers.has(day) ? `Day ${dayNumbers.get(day)}` : original);
    const result = {
      ...generated,
      suggestedActivities: (generated.suggestedActivities || []).map(activity => ({
        ...activity, id: idMap.get(activity.id),
        ...(Array.isArray(activity.bestDays) ? { bestDays: activity.bestDays.map(globalDay) } : {}),
      })),
      dailyItinerary: (generated.dailyItinerary || []).map((day, index) => ({
        ...day, day: String(day.day).replace(/^Day\s+\d+/i, `Day ${index + chunk.dayOffset + 1}`),
        activities: day.activities.map(id => idMap.get(id) || id),
      })),
    };
    throwIfAborted();
    chunkResults.push(result);

    onChunk(result, {
      chunk: chunk.chunkIndex + 1,
      totalChunks: chunk.totalChunks,
      dayOffset: chunk.dayOffset,
    });
  }

  return mergeTripPlanChunks(chunkResults);
}

export function buildTripPlanPrompt(
  destination,
  startDate,
  endDate,
  activities,
  children,
  weatherForecast,
  options = {},
) {
  // Returns { system, user } so static instructions are isolated from user-controlled data,
  // which prevents injected content in trip fields from overriding model instructions.
  const {
    compact = false,
    tripType = null,
    countryCode = "US",
    foodPreferences = null,
    pets = [],
    plannerSummary = "",
    cachedAttractions = [],
    cityOnly = false,
    routeStop = null,
    routePlan = null,
    continuationContext = "",
  } = options;

  const isCruise = tripType === "cruise";
  const isInternational = countryCode && countryCode !== "US" && countryCode !== "CA";
  const isAdultsOnly = children.length === 0;
  const hasShortlist = Array.isArray(cachedAttractions) && cachedAttractions.length > 0;
  const expectedDays = inclusiveDayCount(startDate, endDate);
  const shortlistMaxItems = Math.min(cachedAttractions.length, Math.max(expectedDays * 4, 20), 28);
  const daySpecificShortlist = hasShortlist
    ? buildDaySpecificShortlist(cachedAttractions, expectedDays, { maxPerDay: 4 })
    : "";
  const childrenInfo = isAdultsOnly
    ? "Adults-only trip, no children"
    : children.map((c) => `age ${c.age}`).join(", ");
  const otherRouteStops = routeStop && Array.isArray(routePlan?.stops)
    ? routePlan.stops
      .map((stop) => stop?.name)
      .filter((name) => name && name !== routeStop.name)
    : [];

  const sizeGuardrail = compact
    ? `**Output Size Limits (strict):**
1. Suggest at least ${expectedDays * 4} activities total, with distinct activities for every day.
2. Keep dailyItinerary to exactly ${expectedDays} day objects.
3. Keep each activity description <= 80 characters.
4. Keep tips to max 4 items.`
    : `**Output Rules:**
1. Suggest 4-6 activities per day (NOT including meals). Activities should include sightseeing, tours, outdoor, cultural, and entertainment.
2. ${hasShortlist ? "Plan only from the shortlist. Do not add walking tours or any other activity that is not on it." : `For short city trips (2-3 days), MUST include a half-day walking/city tour as one activity that covers 4-5 landmarks in one go (e.g., "Downtown Walking Tour covering Times Square, Rockefeller Center, Grand Central, Bryant Park, and the Public Library"). This is how real families explore cities.`}
3. Keep dailyItinerary to max 7 day objects.
4. Activity descriptions: 1-2 sentences.${hasShortlist ? " For shortlisted attractions, keep descriptions brief." : ""}
5. Meals: SPECIFIC real restaurant as {name, cuisine, note}.
6. Include 5-8 practical tips including money-saving hacks (CityPASS, free days, combo tickets).
7. Keep JSON compact.${hasShortlist && cachedAttractions.length >= 5 ? "\n8. Use verified shortlist attractions — do not re-discover what's already provided." : ""}`;

  // Cruise-specific itinerary format instructions
  const cruiseInstructions = isCruise ? `
**CRUISE FORMAT RULES (strictly required):**
- Day 1 is embarkation day at the departure port. Label: "Day 1: Embarkation"
- Sea days (no port): Label as "Day N: Sea Day"
- Port days: Label as "Day N: Port — [Port City, Country]"
- Disembarkation is the final day. Label: "Day N: Disembarkation"
- For port days, suggest 2-3 shore excursions and note they require booking ahead
- For sea days, suggest onboard activities: pool, spa, entertainment, specialty dining
- Note tender ports (smaller ships required) when applicable
- Include advice about staying near the ship for shorter port stops` : "";

  // Pet-aware planning context
  const hasPets = Array.isArray(pets) && pets.length > 0;
  const petContext = hasPets ? `
**PETS TRAVELING:**
${pets.map((p) => `- ${p.name || "Unnamed pet"}: ${p.breed || p.type}, ${p.weightLb || p.weightLbs || "unknown"} lbs${p.specialNeeds ? ", " + p.specialNeeds : ""}`).join("\n")}

**PET-AWARE PLANNING RULES:**
1. All restaurant suggestions MUST be pet-friendly (outdoor seating or explicitly pet-welcoming)
2. Include at least 2 off-leash dog parks or pet exercise areas per day for dogs
3. For cats/small animals: suggest activities where pet stays safely at accommodation
4. Suggest one pet daycare/boarding option per day for activities that don't allow pets
5. Never suggest leaving pets in vehicles
6. Note pet-restricted venues clearly with a warning
7. Consider pet anxiety/energy levels when planning activity density
8. Include pet supply stores near accommodation for emergencies` : "";

  // International context additions
  const internationalContext = isInternational ? `
**INTERNATIONAL TRAVEL CONTEXT:**
- Mention local currency and rough USD equivalents where helpful
- Note any entry requirements or useful language phrases if destination is non-English-speaking
- Include a tip about local emergency number (e.g., EU 112, UK 999) in the tips array
- Consider time zone adjustment in the first-day itinerary if cross-continental travel` : "";

  const railArrival = routePlan?.transitLegs?.find(leg => leg.mode === "train" && leg.toStopId === routeStop?.id);
  const routeStopContext = routeStop ? `
**MULTI-STOP ROUTE STOP RULES (strict):**
- This itinerary generation is ONLY for ${routeStop.name}.
- Global route days for this stop: ${routeStop.dayStart || 1}-${routeStop.dayEnd || routeStop.dayStart || 1}.
- Arrival date: ${routeStop.arrivalDate || startDate}; departure/transfer date: ${routeStop.departureDate || endDate}.
- Do NOT schedule activities in ${otherRouteStops.length ? otherRouteStops.join(", ") : "other route stops"}.
- Do NOT repeat the whole route inside this stop. This stop should feel like staying in ${routeStop.name}, then moving on.
- Transit between cities belongs in the route timeline, not as multiple city activities inside the same day.
${railArrival ? "- On the arrival date, use short visits close to each other after the train ride. Avoid full-day and half-day activities on arrival." : ""}
- If this is a theme park day, use "full day" duration; do not compress major parks into 1-2 hour blocks.` : "";

  const profileContext = plannerSummary
    ? `
**USER'S SAVED TRAVEL PROFILE (MUST respect — this is personalized data):**
- These preferences are from the user's imported travel profile. They STRONGLY influence the trip.
- Dietary restrictions: apply to ALL dinner recommendations.
- Activity preferences and avoidances: prioritize what they like, AVOID what they don't.
- Pace preference: controls how many activities per day and travel gaps.
- If they avoid crowds, don't suggest peak-hour attractions.
- If they prefer budget options, include free/cheap activities and mention costs.`
    : "";

  const attractionMemoryContext = hasShortlist
    ? `
**MANDATORY ATTRACTION LIST — USE THESE (do not invent replacements):**
${buildCachedAttractionsSummary(cachedAttractions, {
  maxItems: shortlistMaxItems,
  compact: true,
})}

${daySpecificShortlist ? `DAY-SPECIFIC PLANNING POOLS (use these first to keep each day distinct):
${daySpecificShortlist}
` : ""}

CRITICAL RULES FOR ATTRACTIONS:
- Every suggestedActivities entry must be a place from this list. Never invent a venue. Each place on this list has been checked to exist.
- If you need more variety, pick from different categories above. Do not add places that are not listed.
- Keep each attraction name EXACTLY as shown above (do not rename, abbreviate, or paraphrase).
- This list has no opening hours. Do not state or imply when a place opens or closes, and do not call a place open or closed.
- Plan each stop for 45 minutes to 3 hours. Use the duration shown when there is one.
- Places marked "trending" are popular with visitors right now. Include one or two when they suit this family.
- No formal fine dining when any child is under 8, unless the traveler asked for it.
- Any timing tip you write must agree with the time you scheduled for that stop. Never contradict the schedule.
- Each day should draw primarily from its own day-specific pool before borrowing from another day.
- If you borrow from another day pool, immediately backfill that other day with a different unused shortlisted attraction.
- This saves significant processing time — the places are already researched and verified.`
    : "";

  const system = `You are a helpful travel planning assistant${isAdultsOnly ? "" : " specialising in family trips"}. Generate trip itineraries as strict JSON only.

Generate a trip plan with the following structure:

{
  "overview": "Brief 2-3 sentence overview of the trip",
  "suggestedActivities": [
    {
      "id": "unique-id",
      "name": "Activity Name",
      "category": "one of: beach, hiking, city, museums, parks, dining, shopping, sports, water, wildlife, theme_park, camping${isCruise ? ", cruise, shore_excursion" : ""}",
      "description": "Very short description",
      "whatItIs": "Short factual explainer of the attraction",
      "whyRecommended": "Short reason this fits this specific trip",
      "timingTip": "Short timing advice like best time to go",
      "duration": "Estimated duration (e.g., '2-3 hours', 'half day', 'full day')",
      "kidFriendly": true,${hasPets ? `
      "petFriendly": true,` : ""}
      "weatherDependent": false
    }
  ],
  "dailyItinerary": [
    {
      "day": "${isCruise ? "Day 1: Embarkation" : "Day 1 (date)"}",
      "activities": ["activity-id-1", "activity-id-2", "activity-id-3"],
      "meals": {
        "dinner": { "name": "A must-visit, highly recommended restaurant", "cuisine": "Type", "note": "Why it's special — not a chain" }
      },
      "notes": "Short note"
    }
  ],
  "tips": [
    "Include 6-10 practical tips covering: booking advice, timing tips, money-saving hacks (city passes, free days at museums, combo tickets, happy hour deals, free activities), local customs, safety, transportation, and family-specific advice"
  ]
}
${cruiseInstructions}
${internationalContext}
${routeStopContext}
${cityOnly ? "Stay within the destination city's municipal limits. Do not include nearby towns, out-of-city attractions, or excursions that start outside the city." : ""}
${petContext}
${profileContext}
${attractionMemoryContext}
**CRITICAL Requirements (MUST follow ALL of these):**
1. Include a mix of indoor and outdoor activities based on weather.
2. ${isAdultsOnly ? "This is an adults-only trip — recommend activities suited for adults, including dining, nightlife, cultural experiences, and local attractions" : "Consider children's ages when recommending activities"}
3. Prioritise activities that match their stated interests.
4. Include weather-appropriate suggestions (rainy day alternatives, sun protection needs).
5. Be specific to the destination — only suggest REAL places that actually exist.
6. EVERY DAY must have 4-6 activities (NOT counting meals). Activities should include: major attractions, ${hasShortlist ? "" : "walking/city tours, "}parks, museums, neighborhoods to explore, viewpoints, shopping areas, etc.
7. **ABSOLUTE RULE — DAY COUNT**: The number of day objects in dailyItinerary MUST EXACTLY EQUAL the number of days in the trip. Dates ${startDate} to ${endDate} = you must return exactly that many day objects.
8. ${hasShortlist ? "For city trips of 1-3 days: group nearby shortlisted places into one walkable cluster per day." : `For city trips of 1-3 days: include at least one "City Walking Tour" or "Hop-On Hop-Off Bus Tour" that covers 4-5 landmarks as a single activity.`}
9. **ABSOLUTE RULE — NO REPEATS**: NEVER use the same activity on multiple days. Each activity ID must appear in ONLY ONE day's activities array. Before returning JSON, CHECK every day — if any activity name appears in more than one day, REPLACE the duplicate with a different attraction. Going to the same beach/park/museum twice across the trip is INVALID.
10. **SCHEDULING**: Start activities in the MORNING (9 AM). All activities must finish by 7 PM. A family day: activity 9AM → activity 11AM → activity 1PM → activity 3PM → activity 5PM → dinner 7PM. NO activities after 7 PM for trips with children.
11. **VARIETY**: Each day MUST have a DIFFERENT theme/area. Day 1: downtown/waterfront. Day 2: theme park/zoo. Day 3: beaches/nature. Day 4: museums/culture. Cover the FULL breadth — not the same neighborhood repeated.
12. For every activity, include a short "whatItIs" and "whyRecommended".
13. **DINNER ONLY**: Suggest ONLY dinner (no breakfast or lunch). The dinner must be a highly-rated, locally famous restaurant — NOT a chain like Olive Garden, Denny's, IHOP, or California Pizza Kitchen. Match the user's dietary preferences. One dinner per day as {"name": "Famous Local Restaurant", "cuisine": "Type", "note": "Why it's a must-visit"}.
14. Do not suggest places you know have closed for good.
15. **TRAVEL TIME**: Count the travel time between stops. Keep consecutive stops within about 30 minutes of each other, and treat anything more than an hour from the base as the day's main outing.
16. **SUNSET**: When the forecast gives a sunset time, place a viewpoint, beach or waterfront stop in the hour before sunset if that fits the day's end time, and finish outdoor stops by sunset.
${children.some((child) => Number(child?.age) < 4) ? "17. **NAPS**: A child under 4 is travelling. Leave about 1-3 PM free for a nap, or use that slot for a short, quiet stop near the previous one.\n" : ""}${foodPreferences ? `8. FOOD PREFERENCES (must respect):
   - Dietary: ${foodPreferences.dietary?.length ? foodPreferences.dietary.join(", ") : "none specified"}
   - Preferred cuisines: ${foodPreferences.cuisines?.length ? foodPreferences.cuisines.join(", ") : "open to all"}
   - Avoidances: ${foodPreferences.avoidances?.length ? foodPreferences.avoidances.join(", ") : "none"}
   - Kid-friendly foods: ${foodPreferences.kidFoods?.length ? foodPreferences.kidFoods.join(", ") : "standard kid options"}
   - Budget: ${foodPreferences.budget || "moderate"}
   All restaurant suggestions MUST accommodate these dietary needs.` : ""}
${sizeGuardrail}
Return ONLY the JSON, no additional text.`;

  const user = `Generate a detailed trip itinerary for ${isCruise ? "a cruise trip" : isAdultsOnly ? "an adults-only trip" : "a family trip"}.

**Trip Details:**
- Destination: ${destination}${isCruise ? " (cruise itinerary)" : ""}
- Trip Type: ${tripType || "general"}
- Dates: ${startDate} to ${endDate} (${(() => {
    const s = new Date(startDate + "T12:00:00Z");
    const e = new Date(endDate + "T12:00:00Z");
    const days = Math.max(1, Math.ceil((e - s) / 86400000) + 1); // Inclusive: Apr 4-5 = 2 days
    const dates = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(s);
      d.setUTCDate(d.getUTCDate() + i);
      dates.push(d.toISOString().split("T")[0]);
    }
    return `${days} days: ${dates.join(", ")}`;
  })()})
- **YOU MUST RETURN EXACTLY ${Math.max(1, Math.ceil((new Date(endDate + "T12:00:00Z") - new Date(startDate + "T12:00:00Z")) / 86400000) + 1)} DAY OBJECTS in dailyItinerary. One for each date listed above.**
${routeStop ? `- Route stop: ${routeStop.name}
- Global route days: ${routeStop.dayStart || 1}-${routeStop.dayEnd || routeStop.dayStart || 1}
- Other route stops to avoid in this stop plan: ${otherRouteStops.length ? otherRouteStops.join(", ") : "none"}` : ""}
- Interested Activities: ${activities.join(", ")}
- ${isAdultsOnly ? "Travelers: Adults only (no children)" : `Children: ${children.length} child(ren) - ${childrenInfo}`}
${plannerSummary ? `

**Known Traveler Preferences:**
${plannerSummary}` : ""}
${Array.isArray(cachedAttractions) && cachedAttractions.length > 0 ? `
- Verified attraction candidates already provided in the system shortlist: ${cachedAttractions.length}` : ""}

**Weather Forecast:**
${continuationContext ? `Itinerary context: ${continuationContext}\n` : ""}
${weatherForecast.summary}

${weatherForecast.forecast
  .slice(0, 7)
  .map(
    (f) =>
      `${f.name}: ${f.high}°F, ${f.condition}, ${f.precipitation}% rain chance${f.sunset ? `, sunset ${f.sunset}` : ""}`,
  )
  .join("\n")}`;

  return { system, user };
}
