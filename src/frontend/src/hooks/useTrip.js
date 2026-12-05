import {beginJourney,markJourney} from '../services/journeyTrace.js';
import { useState, useCallback, useRef, useEffect } from "react";
import { plannerKey, loadLocalTrip } from "../utils/plannerStorage.js";
import { STORAGE_KEYS, saveJSON } from "../utils/storage.js";
import { addRecentTrip } from "../utils/recentTrips.js";
import { analytics } from "../utils/analytics.js";
import { needsAgeConfirmation, withConfirmedAges, withSkippedAges, shouldFetchCarSeat } from "../utils/childAges.js";
import { hasCompleteRoute } from "../utils/routeCompleteness.js";
import {
  parseInput,
  prefetchRouteAttractions,
  streamTripPlan,
  generatePackingList,
  getTravelSafety,
  petTravelCheck,
  getCarSeatGuidance,
} from "../services/api.js";

function singleTripPetMode(parsed, trip, countryCode) {
  if (countryCode !== "US") return "fly";
  const coordinates = [parsed.originLat, parsed.originLon, trip.lat, trip.lon];
  if (!coordinates.every(Number.isFinite)) return "drive";
  const [originLat, originLon, lat, lon] = coordinates.map(value => value * Math.PI / 180);
  const a = Math.sin((lat - originLat) / 2) ** 2 +
    Math.cos(originLat) * Math.cos(lat) * Math.sin((lon - originLon) / 2) ** 2;
  const miles = 3958.8 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  return miles > 300 ? "fly" : "drive";
}

function compactText(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

function compactPrefetchedAttraction(attraction) {
  if (!attraction || typeof attraction !== "object") return null;
  const canonicalName = compactText(attraction.canonical_name || attraction.canonicalName || attraction.name, 80);
  if (!canonicalName) return null;
  const kidAppealScore = Number(attraction.kid_appeal_score || attraction.kidAppealScore || 0);
  return {
    canonical_name: canonicalName,
    name: canonicalName,
    category: compactText(attraction.category || "general", 40).toLowerCase() || "general",
    city_display_name: compactText(attraction.city_display_name || attraction.cityDisplayName, 80),
    short_summary: compactText(attraction.short_summary || attraction.shortSummary, 120),
    what_it_is: compactText(attraction.what_it_is || attraction.whatItIs, 120),
    why_recommended: compactText(attraction.why_recommended || attraction.whyRecommended, 120),
    timing_tip: compactText(attraction.timing_tip || attraction.timingTip, 100),
    indoor_outdoor: compactText(attraction.indoor_outdoor || attraction.indoorOutdoor, 20),
    duration_bucket: compactText(attraction.duration_bucket || attraction.durationBucket, 30),
    verification_status: compactText(attraction.verification_status || attraction.verificationStatus || "unverified", 30),
    stroller_friendly: Boolean(attraction.stroller_friendly || attraction.strollerFriendly),
    pet_friendly: Boolean(attraction.pet_friendly || attraction.petFriendly),
    kid_appeal_score: Number.isFinite(kidAppealScore) ? Math.max(0, Math.min(10, kidAppealScore)) : 0,
  };
}

function compactPrefetchedAttractionsByStopId(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw)
      .map(([stopId, attractions]) => [
        stopId,
        Array.isArray(attractions)
          ? attractions.slice(0, 12).map(compactPrefetchedAttraction).filter(Boolean)
          : [],
      ])
      .filter(([, attractions]) => attractions.length > 0),
  );
}

const REPEAT_TRIP_WINDOW_MS = 10 * 60_000;

export function useTrip(owner) {
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const generatedCache = useRef(null);
  const pendingRouteRepeat = useRef(null);
  // The repeat key of a submit paused on the children's ages question, so the plan made after the answer can reopen.
  const pendingAgesRepeat = useRef(null);
  const [screen, setScreen] = useState("input"); // "input" | "generating" | "results"
  const [tripInput, setTripInput] = useState("");
  const [parsedInput, setParsedInput] = useState(null);
  const [tripData, setTripData] = useState(null);
  const [packingList, setPackingList] = useState(null);
  const [packingError, setPackingError] = useState(null);
  const [safetyData, setSafetyData] = useState(null);
  const [petSafetyData, setPetSafetyData] = useState(null);
  const [carSeatData, setCarSeatData] = useState(null);
  const [routePrefetch, setRoutePrefetch] = useState({ tripRequestId: null, statusByStopId: {}, attractionsByStopId: {} });
  const [progress, setProgress] = useState({});
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  const prefetchSeqRef = useRef(0);

  const STEPS = ["resolve", "weather", "itinerary", "packing", "safety"];

  const markStep = (step, status) => setProgress(p => ({ ...p, [step]: status }));

  const screenRef = useRef(screen);
  const finishedEntry = useRef(null);
  const submittedPrompt = useRef("");

  useEffect(() => {
    const onPopState = ({ state }) => {
      const result = finishedEntry.current;
      if (state?.screen === "results" && result &&
          state.tripId === result.id && result.owner === ownerRef.current) {
        screenRef.current = "results";
        setScreen("results");
        return;
      }
      if (!result) abortRef.current?.abort();
      screenRef.current = "input";
      setScreen("input");
      if (state?.screen !== "input") window.history.replaceState({ screen: "input" }, "");
    };
    window.addEventListener("popstate", onPopState);
    window.history.replaceState({ screen: "input" }, "");
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const setScreenWithHistory = useCallback((next, tripId) => {
    const current = screenRef.current;
    screenRef.current = next;
    setScreen(next);
    if (current === next && window.history.state?.tripId === tripId) return;
    const state = tripId ? { screen: next, tripId } : { screen: next };
    // A finished request replaces its transient loading screen in browser history.
    if (current === "generating") window.history.replaceState(state, "");
    else window.history.pushState(state, "");
  }, []);

  const startRouteAttractionPrefetch = useCallback((parsed, signal) => {
    const stops = Array.isArray(parsed?.stops) ? parsed.stops.filter((stop) => stop?.name) : [];
    if (!["multi_stop", "country_tour"].includes(parsed?.tripShape) || stops.length === 0) return;

    const seq = prefetchSeqRef.current + 1;
    prefetchSeqRef.current = seq;
    const tripRequestId = `${Date.now()}-${seq}`;
    setRoutePrefetch({
      tripRequestId,
      statusByStopId: Object.fromEntries(stops.map((stop) => [stop.id, "loading"])),
      attractionsByStopId: {},
    });

    prefetchRouteAttractions({
      tripRequestId,
      stops: stops.map((stop) => ({
        id: stop.id,
        name: stop.name,
        countryCode: stop.countryCode || parsed?.countryTour?.countryCode || null,
      })),
      childrenAges: parsed.childrenAges || [],
      pets: (parsed.pets || []).map((pet) => ({ type: pet.type || pet.species })),
      vibe: parsed.vibe || "",
      pace: parsed.pacePreference || "",
      accessibilityNeeds: parsed.accessibilityNeeds || [],
    }, { signal })
      .then((result) => {
        if (signal?.aborted || prefetchSeqRef.current !== seq) return;
        setRoutePrefetch({
          tripRequestId: result.tripRequestId || tripRequestId,
          statusByStopId: result.statusByStopId || {},
          attractionsByStopId: compactPrefetchedAttractionsByStopId(result.attractionsByStopId),
        });
      })
      .catch(() => {
        if (signal?.aborted || prefetchSeqRef.current !== seq) return;
        setRoutePrefetch({
          tripRequestId,
          statusByStopId: Object.fromEntries(stops.map((stop) => [stop.id, "error"])),
          attractionsByStopId: {},
        });
      });
  }, []);

  const submitTrip = useCallback(async (text, geolocation, savedProfile = null) => {
    const clientDate = new Date().toLocaleDateString("en-CA");
    const lat = geolocation?.lat ?? null;
    const lon = geolocation?.lon ?? null;
    const ownerAtSubmit = ownerRef.current;
    const repeatKey = JSON.stringify([text, lat, lon, savedProfile, clientDate]);
    const cached = generatedCache.current;
    const routeStops = tripData?.routePlan?.stops;
    const hasSafety = data => routeStops?.length
      ? routeStops.every(stop => data?.byStop?.[stop.id])
      : Boolean(data);
    // Reopen this tab's current result. Local itinerary edits, unconfirmed choices and
    // unfinished background requests must never silently become a new plan.
    if (ownerAtSubmit !== undefined && cached?.owner === ownerAtSubmit &&
        cached.repeatKey === repeatKey && Date.now() < cached.expiresAt &&
        cached.id === tripData?._accountTripId && tripData._complete && !tripData._generatedItinerary &&
        tripData.scheduledItinerary?.length && (tripData.weather || hasCompleteRoute(tripData)) && !error &&
        progress.packing === "done" && packingList && !packingError &&
        progress.safety === "done" && hasSafety(safetyData) &&
        (!shouldFetchCarSeat(tripData.parsed) || hasSafety(carSeatData)) &&
        (!tripData.parsed.pets?.length || hasSafety(petSafetyData))) {
      setScreenWithHistory("results", cached.id);
      return;
    }
    generatedCache.current = null;
    pendingRouteRepeat.current = null;
    pendingAgesRepeat.current = null;
    // Abort any in-flight background fetches from a previous submission
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();
    abortRef.current._startTime = Date.now();
    const journeySignal = abortRef.current.signal;
    beginJourney(journeySignal);

    submittedPrompt.current = text;
    finishedEntry.current = null;
    setParsedInput(null);
    setTripInput(text);
    analytics.tripSearched(text, { hasProfile: !!savedProfile });
    setError(null);
    setTripData(null);
    setPackingList(null);
    setPackingError(null);
    setSafetyData(null);
    setPetSafetyData(null);
    setCarSeatData(null);
    setRoutePrefetch({ tripRequestId: null, statusByStopId: {}, attractionsByStopId: {} });
    setScreenWithHistory("generating");
    setProgress({});

    try {
      // Step 1: Parse input via AI
      markStep("resolve", "active");
      const parsed = await parseInput({
        text,
        detectedLat: lat,
        detectedLon: lon,
        clientDate,
      }, { signal: abortRef.current.signal });
      if (journeySignal.aborted) return;
      const parsedWithContext = {
        ...parsed,
        originLat: geolocation?.lat ?? null,
        originLon: geolocation?.lon ?? null,
        savedProfile: savedProfile || null,
      };
      setParsedInput(parsedWithContext);
      analytics.tripParsed(parsedWithContext);
      markJourney(journeySignal,'parsed');
      markStep("resolve", "done");

      // The server guessed the children's ages: ask before planning, so car seat
      // guidance is never built from a guess. GeneratingScreen shows the question.
      if (needsAgeConfirmation(parsedWithContext)) {
        // Time spent on the question is the traveler's, not the planner's; the trace marks both ends.
        markJourney(journeySignal, 'ages_asked');
        pendingAgesRepeat.current = {
          parsed: parsedWithContext,
          repeatKey: ownerAtSubmit === ownerRef.current ? repeatKey : undefined,
        };
        return;
      }

      await continueAfterAges(parsedWithContext, ownerAtSubmit === ownerRef.current ? repeatKey : undefined);
    } catch (err) {
      if (err.name === "AbortError") return;
      analytics.tripError(err.name || "trip_generation_failed");
      setError(err.message || "Something went wrong");
    }
  }, [setScreenWithHistory, startRouteAttractionPrefetch, tripData, error, progress, packingList, packingError, safetyData, carSeatData, petSafetyData]);

  // Everything after the parse that can pause for the traveler: choosing a
  // destination, reviewing a route, then planning.
  async function continueAfterAges(parsed, repeatKey) {
    if (!parsed.destination) {
      if (parsed.suggestedDestinations?.length > 0) return; // Show destination picker
      setError("We couldn't determine a destination from your input. Try being more specific, like 'beach trip to San Diego' or 'weekend in Boca Raton'.");
      return;
    }

    if (["multi_stop", "country_tour"].includes(parsed.tripShape)) {
      pendingRouteRepeat.current = { parsed, repeatKey };
      markStep("weather", "idle");
      startRouteAttractionPrefetch(parsed, abortRef.current?.signal);
      return;
    }

    await generateTrip(parsed, repeatKey);
  }

  // `ages` are the ages the traveler chose. null means they skipped the question:
  // planning goes ahead with the guess, and car seat guidance is left out.
  const confirmAges = useCallback(async (ages) => {
    if (!parsedInput || !needsAgeConfirmation(parsedInput) || parsedInput.carSeatSuppressed) return;
    const updated = Array.isArray(ages) ? withConfirmedAges(parsedInput, ages) : withSkippedAges(parsedInput);
    markJourney(abortRef.current?.signal, 'ages_answered');
    const pending = pendingAgesRepeat.current;
    pendingAgesRepeat.current = null;
    setParsedInput(updated);
    try {
      await continueAfterAges(updated, pending?.parsed === parsedInput ? pending.repeatKey : undefined);
    } catch (err) {
      if (err.name === "AbortError") return;
      analytics.tripError(err.name || "trip_generation_failed");
      setError(err.message || "Something went wrong");
    }
  }, [parsedInput, startRouteAttractionPrefetch]);

  const selectDestination = useCallback(async (destinationName) => {
    if (!parsedInput) return;
    const updated = { ...parsedInput, destination: destinationName, suggestedDestinations: [] };
    setParsedInput(updated);
    try {
      await generateTrip(updated);
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err.message || "Something went wrong");
    }
  }, [parsedInput]);

  const confirmRouteTrip = useCallback(async (routeDraft = {}) => {
    if (!parsedInput) return;
    const stops = routeDraft.stops || parsedInput.stops || [];
    const selectedIdeas = Object.fromEntries(stops.map(stop => [
      stop.id, routePrefetch.attractionsByStopId[stop.id],
    ]));
    const updated = {
      ...parsedInput,
      ...routeDraft,
      tripShape: routeDraft.tripShape || parsedInput.tripShape,
      stops,
      countryTour: routeDraft.countryTour !== undefined ? routeDraft.countryTour : parsedInput.countryTour || null,
      prefetchedAttractionsByStopId: compactPrefetchedAttractionsByStopId(selectedIdeas),
    };
    const pending = pendingRouteRepeat.current;
    pendingRouteRepeat.current = null;
    setParsedInput(updated);
    try {
      await generateTrip(updated, pending?.parsed === parsedInput ? pending.repeatKey : undefined);
    } catch (err) {
      if (err.name === "AbortError") return;
      setError(err.message || "Something went wrong");
    }
  }, [parsedInput, routePrefetch.attractionsByStopId]);

  async function generateTrip(parsed, repeatKey) {
    setError(null);
    markStep("weather", "active");

    const pets = parsed.pets || [];
    const selectedActivities = typeof parsed.vibe === "string" && parsed.vibe.trim()
      ? [parsed.vibe.trim()]
      : [];
    const formData = {
      destination: parsed.destination,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      adults: parsed.adults,
      childrenAges: parsed.childrenAges,
      activities: selectedActivities,
      foodPreferences: parsed.foodPreferences || null,
      pets,
      tripGoals: parsed.tripGoals || [],
      mustHaves: parsed.mustHaves || [],
      avoidances: parsed.avoidances || [],
      pacePreference: parsed.pacePreference || "unknown",
      budgetSignals: parsed.budgetSignals || [],
      accommodationPreferences: parsed.accommodationPreferences || [],
      transportPreferences: parsed.transportPreferences || [],
      cityOnly: parsed.cityOnly === true,
      accessibilityNeeds: parsed.accessibilityNeeds || [],
      scheduleConstraints: parsed.scheduleConstraints || [],
      celebrationContext: parsed.celebrationContext || null,
      specialNotes: parsed.specialNotes || [],
      extraContext: parsed.extraContext || [],
      tripShape: parsed.tripShape || "single_destination",
      stops: parsed.stops || [],
      routeOptimizationMode: parsed.routeOptimizationMode,
      countryTour: parsed.countryTour || null,
      prefetchedAttractionsByStopId: compactPrefetchedAttractionsByStopId(parsed.prefetchedAttractionsByStopId),
      savedProfile: parsed.savedProfile || null,
    };

    const signal = abortRef.current?.signal;

    const tripId = crypto.randomUUID();
    const generationOwner = ownerRef.current;
    const prompt = submittedPrompt.current;

    // Packing is independent of itinerary AI; start as soon as trip dates are known.
    void fetchPackingInBackground(formData, signal);
    let routeForSafety;
    const safetyStarted = new Set();
    let completedSafetyStops = 0;
    const startSafety = (result, stop = null) => {
      const key = stop?.id || null;
      if (safetyStarted.has(key) || signal?.aborted) return;
      safetyStarted.add(key);
      markStep("safety", "active");
      void fetchTripSafety(parsed, result, stop, signal).then(() => {
        completedSafetyStops++;
        if (!signal?.aborted && completedSafetyStops >= (result?.routePlan?.stops?.length || 1)) {
          markStep("safety", "done");
        }
      });
    };

    // Use SSE streaming for progressive rendering
    const streamResult = await streamTripPlan(formData, (event) => {
      if (signal?.aborted) return;

      switch (event.type) {
        case "route":
          routeForSafety = event.data;
          markStep("weather", "active");
          setTripData(prev => ({
            ...prev,
            _accountTripId: tripId,
            trip: event.data.trip,
            routePlan: event.data.routePlan,
            parsed,
          }));
          setScreenWithHistory("results", tripId);
          analytics.tripResultsViewed(event.data?.routePlan?.title || parsed?.destination, Date.now() - (abortRef.current?._startTime || Date.now()));
          break;

        case "stop-weather":
          if (routeForSafety && event.data.stop) startSafety(routeForSafety, event.data.stop);
          markStep("weather", "active");
          setTripData(prev => ({
            ...prev,
            stopWeather: {
              ...(prev?.stopWeather || {}),
              [event.data.stop.id]: event.data.weather,
            },
          }));
          break;

        case "stop-itinerary":
          markStep("itinerary", "active");
          setTripData(prev => ({
            ...prev,
            stopItineraries: {
              ...(prev?.stopItineraries || {}),
              [event.data.stop.id]: event.data.tripPlan,
            },
            scheduledByStop: event.data.scheduledItinerary
              ? {
                ...(prev?.scheduledByStop || {}),
                [event.data.stop.id]: event.data.scheduledItinerary,
              }
              : prev?.scheduledByStop,
            tripPlan: event.accumulated?.tripPlan || prev?.tripPlan,
            scheduledItinerary: event.accumulated?.scheduledItinerary || prev?.scheduledItinerary,
          }));
          break;

        case "destination":
          startSafety({ trip: event.data });
          markStep("weather", "active");
          // Show results screen IMMEDIATELY with destination data
          setTripData(prev => ({
            ...prev,
            _accountTripId: tripId,
            trip: event.data,
            parsed,
          }));
          // Skip the generating screen — go straight to results
          setScreenWithHistory("results", tripId);
          analytics.tripResultsViewed(event.data?.destination, Date.now() - (abortRef.current?._startTime || Date.now()));
          break;

        case "weather":
          markStep("weather", "done");
          setTripData(prev => ({
            ...prev,
            weather: event.data,
          }));
          break;

        case "itinerary":
          markStep("itinerary", "done");
          setTripData(prev => ({
            ...prev,
            tripPlan: event.data,
            scheduledItinerary: event.scheduledItinerary || null,
            _totalChunks: event.totalChunks || 1,
            _receivedChunks: 1,
          }));
          // Results screen already shown from destination event
          break;

        case "itinerary-update":
          // Subsequent chunks — merge more days into existing itinerary
          setTripData(prev => ({
            ...prev,
            tripPlan: event.data,
            scheduledItinerary: event.scheduledItinerary || prev?.scheduledItinerary,
            _receivedChunks: event.chunk || ((prev?._receivedChunks || 1) + 1),
          }));
          break;

        case "packing":
          markStep("packing", "done");
          setPackingList(event.data?.categories ? event.data : event.data);
          break;

        case "fallback":
          // SSE failed, falling back to bundle -- show a brief status
          markStep("weather", "active");
          break;

        case "done": {
          // Final: ensure all data is set from accumulated result
          const result = event.data;
          const fullData = {
            trip: result.trip,
            weather: result.weather,
            tripPlan: result.tripPlan,
            scheduledItinerary: result.scheduledItinerary || null,
            routePlan: result.routePlan || null,
            stopWeather: result.stopWeather || {},
            stopItineraries: result.stopItineraries || {},
            scheduledByStop: result.scheduledByStop || {},
            parsed,
            // The stream is finished: nothing will replace the itinerary now, so it can be edited.
            _complete: true,
            _accountTripId: tripId,
          };
          setTripData(fullData);
          finishedEntry.current = { id: tripId, owner: generationOwner };
          generatedCache.current = {
            id: tripId, owner: generationOwner,
            repeatKey: (result.routePlan
              ? hasCompleteRoute(result)
              : result._totalChunks && result._receivedChunks === result._totalChunks) ? repeatKey : undefined,
            expiresAt: Date.now() + REPEAT_TRIP_WINDOW_MS,
          };
          const key = plannerKey(STORAGE_KEYS.trip, generationOwner);
          if (key) saveJSON(key, { ...fullData, packingList: result.packingList || null });
          if (result.packingList) {
            setPackingList(result.packingList);
          }
          if (generationOwner !== undefined) addRecentTrip({
            destination: parsed?.destination,
            startDate: parsed?.startDate,
            endDate: parsed?.endDate,
            prompt,
          }, generationOwner);
          analytics.tripCompleted(parsed?.destination, fullData.trip?.duration);
          markStep("weather", "done");
          markStep("itinerary", "done");
          // Only transition if not already on results (destination event handles this)
          if (screenRef.current !== "results") setScreenWithHistory("results", tripId);
          break;
        }
      }
    }, signal);

    // Bundle fallbacks and streams without individual stop events finish here.
    if (streamResult?.routePlan?.stops?.length) {
      streamResult.routePlan.stops.forEach(stop => startSafety(streamResult, stop));
    } else {
      startSafety(streamResult);
    }
  }

  // Background fetchers -- run after results screen is shown
  async function fetchPackingInBackground(formData, signal) {
    markStep("packing", "active");
    setPackingError(null);
    try {
      const packData = await generatePackingList(formData, { signal });
      if (signal?.aborted) return;
      setPackingList(packData.packingList || packData);
    } catch (err) {
      if (err.name === "AbortError" || signal?.aborted) return;
      console.warn("Packing list error (non-blocking):", err.message);
      setPackingError(err.message || "Failed to generate packing list");
    }
    markStep("packing", "done");
  }

  async function fetchTripSafety(parsed, result, stop, signal) {
    const route = result?.routePlan;
    // Each result is keyed by the stop that requested it, including when a
    // sibling request fails or completes later. Single trips keep their saved format.
    const fetchForStop = async (request, setData) => {
      try {
        const value = await request();
        if (signal?.aborted) return;
        if (stop) {
          setData(previous => ({ byStop: { ...previous?.byStop, [stop.id]: value } }));
        } else {
          setData(value);
        }
      } catch (err) {
        if (err.name !== "AbortError" && !signal?.aborted) console.warn("Safety request failed:", err.message);
      }
    };
    const trip = result?.trip || {};
    const destination = stop ? stop.name : trip.destination || parsed.destination;
    const country = stop ? stop.countryCode : trip.countryCode;
    const countryCode = /^[a-z]{2}$/i.test(country || "") ? country.toUpperCase() : "";
    // A single-destination bundle cannot establish the jurisdiction of a multi-stop route.
    if (!countryCode || (!stop && ["multi_stop", "country_tour"].includes(parsed.tripShape))) return;
    const startDate = stop?.arrivalDate || trip.startDate || parsed.startDate;
    const endDate = stop?.departureDate || trip.endDate || parsed.endDate;
    const options = { signal };
    const requests = [fetchForStop(() => getTravelSafety({
      destination, countryCode, startDate, endDate, childrenAges: parsed.childrenAges,
    }, options), setSafetyData)];
    if (shouldFetchCarSeat(parsed)) {
      requests.push(fetchForStop(() => getCarSeatGuidance({
        destination, countryCode, jurisdictionCode: (stop ? stop.regionCode : trip.jurisdictionCode) || "",
        tripDate: startDate, children: parsed.childrenAges.map(age => ({ age })),
      }, options), setCarSeatData));
    }
    if (parsed.pets?.length) {
      const mode = route?.transitLegs?.find(leg => leg.toStopId === stop?.id)?.mode;
      const travelMode = stop
        ? ({ flight: "fly", drive: "drive", train: "train" }[mode] || "unknown")
        : singleTripPetMode(parsed, trip, countryCode);
      requests.push(fetchForStop(() => petTravelCheck({
        pets: parsed.pets, destination, countryCode, travelMode, startDate,
      }, options), setPetSafetyData));
    }
    await Promise.all(requests);
  }

  const retryPacking = useCallback(async () => {
    if (!tripData?.parsed) return;
    const parsed = tripData.parsed;
    const selectedActivities = typeof parsed.vibe === "string" && parsed.vibe.trim()
      ? [parsed.vibe.trim()]
      : [];
    const formData = {
      destination: parsed.destination,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      adults: parsed.adults,
      childrenAges: parsed.childrenAges,
      activities: selectedActivities,
      foodPreferences: parsed.foodPreferences || null,
      pets: parsed.pets || [],
    };
    await fetchPackingInBackground(formData, abortRef.current?.signal);
  }, [tripData]);

  // Edits to the finished itinerary (move, remove, add a block). `edit` takes the
  // scheduled days and returns new ones. The plan as generated is kept so the
  // traveler can undo one step or go back to it.
  const editPlan = useCallback((edit) => {
    setTripData((prev) => {
      const days = prev?.scheduledItinerary;
      if (!Array.isArray(days)) return prev;
      const next = edit(days);
      if (next === days) return prev;
      return {
        ...prev,
        scheduledItinerary: next,
        _generatedItinerary: prev._generatedItinerary || days,
        _previousItinerary: days,
      };
    });
  }, []);

  const undoPlanEdit = useCallback(() => {
    setTripData((prev) => (prev?._previousItinerary
      ? { ...prev, scheduledItinerary: prev._previousItinerary, _previousItinerary: null }
      : prev));
  }, []);

  const resetPlanEdits = useCallback(() => {
    setTripData((prev) => (prev?._generatedItinerary
      ? { ...prev, scheduledItinerary: prev._generatedItinerary, _generatedItinerary: null, _previousItinerary: null }
      : prev));
  }, []);

  useEffect(() => {
    const cached = generatedCache.current;
    if (!cached || !tripData?._complete || cached.id !== tripData._accountTripId || cached.owner !== owner) return;
    const key = plannerKey(STORAGE_KEYS.trip, owner);
    if (key) saveJSON(key, { ...tripData, packingList, safetyData, carSeatData, petSafetyData });
  }, [owner, tripData, packingList, safetyData, carSeatData, petSafetyData]);

  const restoreSavedTrip = useCallback(({id,snapshot}) => {
    abortRef.current?.abort();
    generatedCache.current = null;
    const data = snapshot.tripData;
    setTripData({...data,_complete:true,_accountTripId:id});
    setParsedInput(data.parsed || data.trip);
    setPackingList(data.packingList || null);
    setPackingError(null);
    setError(null);
    setSafetyData(data.safetyData || null);
    setPetSafetyData(data.petSafetyData || null);
    setCarSeatData(data.carSeatData || null);
    setProgress({ resolve: 'done', itinerary: 'done', weather: 'done', packing: 'done', safety: 'done' });
    finishedEntry.current = { id, owner: ownerRef.current };
    setScreenWithHistory('results', id);
  },[setScreenWithHistory]);

  const resumeTrip = () => {
    const data = loadLocalTrip(owner);
    if (data) {
      const id = data._accountTripId || crypto.randomUUID();
      restoreSavedTrip({ id, snapshot: { tripData: data } });
      generatedCache.current = { id, owner };
    }
  };

  const goBack = useCallback(({ endSession = false } = {}) => {
    if (endSession) generatedCache.current = null;
    if (endSession || !finishedEntry.current) abortRef.current?.abort();
    setScreenWithHistory("input");
    if (!finishedEntry.current) {
      setParsedInput(null);
      setProgress({});
      setError(null);
      setPackingError(null);
    }
    setRoutePrefetch({ tripRequestId: null, statusByStopId: {}, attractionsByStopId: {} });
  }, [setScreenWithHistory]);

  return {
    screen, tripInput, parsedInput, tripData, packingList, packingError, safetyData, petSafetyData, carSeatData, routePrefetch,
    progress, error, STEPS,
    submitTrip, confirmAges, selectDestination, confirmRouteTrip, goBack, retryPacking,
    editPlan, undoPlanEdit, resetPlanEdits, restoreSavedTrip, resumeTrip,
  };
}
