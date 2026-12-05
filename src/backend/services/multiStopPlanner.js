import { scheduleItinerary } from "./itineraryScheduler.js";
import { log, errorFields } from "../utils/logger.js";

function parseIsoDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function addDays(dateStr, days) {
  const date = parseIsoDate(dateStr);
  if (!date) return dateStr;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function stopDayCount(stop) {
  return Math.max(1, (Number(stop?.dayEnd) || Number(stop?.dayStart) || 1) - (Number(stop?.dayStart) || 1) + 1);
}

function planningEndDateForStop(stop) {
  return addDays(stop.arrivalDate, stopDayCount(stop) - 1);
}

function normalizeStopDays(stop, days = [], localDayOffset = 0) {
  const maxDays = Math.max(0, stopDayCount(stop) - localDayOffset);
  return days.slice(0, maxDays).map((day, index) => {
    const routeDay = (Number(stop.dayStart) || 1) + localDayOffset + index;
    return {
      ...day,
      day: `Day ${routeDay}: ${stop.name}`,
      routeDay,
      routeDate: addDays(stop.arrivalDate, localDayOffset + index),
      stopId: stop.id,
      stopName: stop.name,
    };
  });
}

function normalizeStopTripPlan(stop, tripPlan, localDayOffset = 0) {
  const prefix = `${stop.id}:`;
  const localId = id => String(id).startsWith(prefix) ? String(id) : `${prefix}${id}`;
  return {
    ...(tripPlan || {}),
    suggestedActivities: (tripPlan?.suggestedActivities || []).map((activity) => ({
      ...activity,
      id: localId(activity.id || activity.name),
      stopId: stop.id,
      stopName: stop.name,
    })),
    dailyItinerary: normalizeStopDays(stop, tripPlan?.dailyItinerary || [], localDayOffset).map(day => ({...day, activities: (day.activities || []).map(id => typeof id === "string" ? localId(id) : id)})),
  };
}

function normalizeScheduledStopDays(stop, scheduledItinerary, localDayOffset = 0) {
  if (!Array.isArray(scheduledItinerary)) return scheduledItinerary;
  return normalizeStopDays(stop, scheduledItinerary, localDayOffset);
}

function mergeStopPlans(stopPlans) {
  const suggestedActivities = [];
  const dailyItinerary = [];
  const tips = [];
  let activityCounter = 1;

  for (const { stop, tripPlan } of stopPlans) {
    const normalizedPlan = normalizeStopTripPlan(stop, tripPlan);
    const idMap = new Map();
    for (const activity of normalizedPlan?.suggestedActivities || []) {
      const originalId = String(activity.id || activity.name || `activity-${activityCounter}`);
      const id = `${stop.id}-${activityCounter}`;
      activityCounter += 1;
      idMap.set(originalId, id);
      suggestedActivities.push({
        ...activity,
        id,
        stopId: stop.id,
        stopName: stop.name,
      });
    }

    for (const day of normalizedPlan?.dailyItinerary || []) {
      dailyItinerary.push({
        ...day,
        stopId: stop.id,
        stopName: stop.name,
        activities: (day.activities || []).map((id) => idMap.get(String(id)) || String(id)),
      });
    }

    for (const tip of normalizedPlan?.tips || []) {
      tips.push(`${stop.name}: ${tip}`);
    }
  }

  return {
    overview: `Route plan across ${stopPlans.length} stops.`,
    suggestedActivities,
    dailyItinerary,
    tips: [...new Set(tips)].slice(0, 8),
  };
}

export async function planRouteStops({
  routePlan,
  baseTrip,
  geocodeLocationFn,
  getWeatherForecastFn,
  generateTripPlanChunkedFn,
  scheduleItineraryFn = scheduleItinerary,
  loadStopAttractionsFn = null,
  onEvent = () => {},
  shouldAbort = () => false,
  signal,
}) {
  const stopWeather = {};
  const stopItineraries = {};
  const scheduledByStop = {};
  const plannedStops = [];
  const enrichedStops = [];

  async function planStop(stop, index) {
    if (shouldAbort()) return;

    // Parenthetical descriptions are presentation text, not part of the city name.
    const cityQuery = stop.name.replace(/\s*\([^)]*\)/g, "").trim() || stop.name;
    const coords = await geocodeLocationFn(cityQuery);
    const enrichedStop = {
      ...stop,
      displayName: stop.displayName || stop.name,
      countryCode: coords.countryCode || stop.countryCode || null,
      regionCode: coords.regionCode || null,
      lat: coords.lat ?? null,
      lon: coords.lon ?? null,
    };
    enrichedStops.push(enrichedStop);

    const planningEndDate = planningEndDateForStop(enrichedStop);

    const weather = await getWeatherForecastFn(
      coords.lat,
      coords.lon,
      coords.countryCode || stop.countryCode || "US",
      stop.arrivalDate,
      planningEndDate,
    );
    stopWeather[stop.id] = weather;
    onEvent("stop-weather", { stop: enrichedStop, weather });

    // Verified places (with coordinates) for this city: the client's prefetch when it sent one, otherwise
    // the same attraction memory a single-city plan uses. Without them activities have no map location.
    let cachedAttractions = baseTrip?.cachedAttractionsByStopId?.[stop.id] || [];
    if (cachedAttractions.length === 0 && loadStopAttractionsFn) {
      try {
        cachedAttractions = (await loadStopAttractionsFn({ stop: enrichedStop, coords, planningEndDate })) || [];
      } catch (error) {
        log.warn("multi-stop:attractions-failed", { stopId: stop.id, ...errorFields(error) });
        cachedAttractions = [];
      }
    }

    const tripInput = {
      ...baseTrip,
      destination: stop.name,
      startDate: stop.arrivalDate,
      endDate: planningEndDate,
      countryCode: coords.countryCode || stop.countryCode || "US",
      cachedAttractions,
      routePlan,
      routeStop: enrichedStop,
      dayOffset: Math.max(0, (stop.dayStart || 1) - 1),
    };

    const tripPlan = await generateTripPlanChunkedFn(
      tripInput,
      weather,
      (chunkResult, meta) => {
        if (shouldAbort()) return;
        let scheduledItinerary = null;
        try {
          const batchStart = new Date(`${stop.arrivalDate}T12:00:00Z`);
          batchStart.setUTCDate(batchStart.getUTCDate() + (meta?.dayOffset || 0));
          scheduledItinerary = scheduleItineraryFn(chunkResult, {}, batchStart.toISOString().slice(0, 10), {
            hasChildren: (baseTrip?.children || []).length > 0,
            routePlan,
            routeStop: enrichedStop,
            center: enrichedStop,
            cachedAttractions,
          });
        } catch (scheduleErr) {
          log.warn("multi-stop:schedule-failed", { chunk: meta?.chunk, ...errorFields(scheduleErr) });
        }
        const localDayOffset = meta?.dayOffset || 0;
        const normalizedChunk = normalizeStopTripPlan(enrichedStop, chunkResult, localDayOffset);
        onEvent("stop-itinerary", {
          stop: enrichedStop,
          tripPlan: normalizedChunk,
          scheduledItinerary: normalizeScheduledStopDays(enrichedStop, scheduledItinerary, localDayOffset),
          chunk: meta?.chunk || 1,
          totalChunks: meta?.totalChunks || 1,
          dayOffset: (stop.dayStart || 1) - 1 + localDayOffset,
        });
      },
      { shouldAbort, signal },
    );

    stopItineraries[stop.id] = tripPlan;
    try {
      scheduledByStop[stop.id] = normalizeScheduledStopDays(
        enrichedStop,
        scheduleItineraryFn(tripPlan, {}, stop.arrivalDate, {
          hasChildren: (baseTrip?.children || []).length > 0,
          routePlan,
          routeStop: enrichedStop,
          center: enrichedStop,
            cachedAttractions,
        }),
      );
    } catch {
      scheduledByStop[stop.id] = null;
    }
    plannedStops[index] = { stop: enrichedStop, tripPlan };
  }

  // Bound provider traffic; completion order never changes route/day order.
  const stops = routePlan.stops || [];
  let nextIndex = 0;
  let failure = null;
  async function worker() {
    while (!failure && !shouldAbort() && nextIndex < stops.length) {
      const index = nextIndex++;
      try { await planStop(stops[index], index); }
      catch (error) { failure = error; }
    }
  }
  await Promise.all(Array.from({length: Math.min(2, stops.length)}, worker));
  if (failure) throw failure;

  const fullRoutePlan = {
    ...routePlan,
    stops: (routePlan.stops || []).map((stop) =>
      enrichedStops.find((enriched) => enriched.id === stop.id) || stop
    ),
  };

  return {
    routePlan: fullRoutePlan,
    stopWeather,
    stopItineraries,
    scheduledByStop,
    tripPlan: mergeStopPlans(plannedStops.filter(Boolean)),
  };
}
