import { safeText } from "../utils/safeRender.js";
import { navigateTabs } from "../utils/tabNavigation.js";
import WebMcpExperiment from "../webmcp/Experiment.jsx";
import { useState, useMemo } from "react";
import HeroTile from "../components/mosaic/HeroTile";
import WeatherTile from "../components/mosaic/WeatherTile";
import ItineraryTile from "../components/mosaic/ItineraryTile";
import SafetyTile from "../components/mosaic/SafetyTile";
import CarSeatCard from "../components/mosaic/CarSeatCard.jsx";
import PetSafetyTile from "../components/mosaic/PetSafetyTile";
import RouteTimelineTile from "../components/mosaic/RouteTimelineTile";
import PremiumRouteMap from "../components/maps/PremiumRouteMap.jsx";
import ActivityDetailPanel from "../components/ActivityDetailPanel";
import PackingChecklist from "../components/PackingChecklist";
import { Icon } from "../components/Icon.jsx";
import { pointsFromActivities, pointsFromStops, toMapPoint } from "../utils/mapGeometry.js";
import { calendarEventCount, downloadIcs } from "../utils/calendarExport.js";
import { buildReportMailto } from "../utils/reportProblem.js";
import { carSeatRowCount } from "../utils/carSeatPresentation.js";

function resolveItinerary(rawDays, suggestedActivities) {
  if (!rawDays || rawDays.length === 0) return [];
  const activityMap = {};
  const activityNameMap = {};
  (suggestedActivities || []).forEach((a) => {
    if (a.id) activityMap[a.id] = a;
    if (a.name) activityNameMap[a.name.toLowerCase()] = a;
  });
  return rawDays.map((day) => {
    const rawActivities = day.activities || day.items || [];
    const resolvedActivities = rawActivities.map((act) =>
      typeof act === "string"
        ? activityMap[act] || activityNameMap[act.toLowerCase()] || { name: act, description: "" }
        : act
    );
    return {
      date: day.day || day.date || null,
      activities: resolvedActivities,
      meals: day.meals,
      notes: day.notes,
    };
  });
}

function parseRouteDay(value) {
  const direct = Number(value);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const match = String(value || "").match(/\bday\s+(\d+)/i);
  return match ? Number(match[1]) : null;
}

function findRouteStopForDay(routePlan, day, dayIndex = 0) {
  const stops = routePlan?.stops || [];
  if (!stops.length) return null;

  const stopId = day?.stopId || day?.routeStopId;
  if (stopId) {
    const byId = stops.find((stop) => stop.id === stopId);
    if (byId) return byId;
  }

  const stopName = String(day?.stopName || day?.cityDisplayName || "").toLowerCase();
  if (stopName) {
    const byName = stops.find((stop) =>
      String(stop.name || stop.displayName || "").toLowerCase() === stopName
    );
    if (byName) return byName;
  }

  const routeDay = parseRouteDay(day?.routeDay || day?.day || day?.date) || dayIndex + 1;
  const byDay = stops.find((stop) =>
    routeDay >= (Number(stop.dayStart) || 1) &&
    routeDay <= (Number(stop.dayEnd) || Number(stop.dayStart) || 1)
  );
  return byDay || stops[Math.min(dayIndex, stops.length - 1)] || null;
}

function TabButton({ id, activeTab, setActiveTab, icon, label, count }) {
  const active = activeTab === id;
  return (
    <button
      role="tab"
      id={`trip-tab-${id}`}
      aria-controls={`trip-panel-${id}`}
      tabIndex={active ? 0 : -1}
      aria-selected={active}
      onClick={() => setActiveTab(id)}
      className={`inline-flex items-center gap-2 px-4 sm:px-5 py-3 text-sm font-semibold cursor-pointer transition border-b-2 -mb-px ${
        active
          ? "border-[#0F6B40] text-[#0F6B40]"
          : "border-transparent text-[#5C6E63] hover:text-[#102018]"
      }`}
    >
      <Icon name={icon} size={15} />
      {label}
      {count != null && count > 0 && (
        <span
          className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-bold ${
            active ? "bg-[#0F6B40] text-white" : "bg-[#F2F5F1] text-[#3E5247]"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

const STEP_LABELS = {
  resolve: "Understanding your trip",
  weather: "Checking the weather",
  itinerary: "Crafting your itinerary",
  packing: "Building packing list",
  safety: "Looking up safety info",
};

function LoadingBanner({ progress, steps }) {
  if (!progress || !steps?.length) return null;
  const done = steps.filter((s) => progress[s] === "done").length;
  const pct = Math.round((done / steps.length) * 100);
  if (pct === 100) return null;
  return (
    <div className="bg-meadow-50 border-b border-meadow-200 px-4 py-2">
      <div className="max-w-7xl mx-auto flex flex-col gap-1.5">
        <div className="flex items-center gap-3">
          <div className="h-1 flex-1 bg-meadow-100 rounded-full overflow-hidden">
            <div
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Trip generation progress"
              className="h-full bg-meadow-600 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-meadow-800 whitespace-nowrap">
            Building your trip plan
          </p>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          {steps.map((s) => {
            const status = progress[s];
            const color =
              status === "done"
                ? "text-meadow-500"
                : status === "active"
                ? "text-meadow-800 font-semibold"
                : "text-meadow-700/60";
            return (
              <span key={s} className={`text-[11px] ${color}`}>
                {STEP_LABELS[s] || s}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const COACH_KEY = "sr:tabsCoachSeen";

function shouldShowTabsCoach(readOnly) {
  if (readOnly || typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("coach") === "1") return true;
  try {
    return localStorage.getItem(COACH_KEY) !== "1";
  } catch {
    return false;
  }
}

function SafetyTickerStrip({ destination, safetyData, petSafetyData, progress, onOpenSafety }) {
  const [paused, setPaused] = useState(false);
  const items = [];
  if (safetyData && safetyData.source !== "fallback") {
    if (safetyData.emergencyNumber) items.push(`Emergency: ${safetyData.emergencyNumber}`);
    (safetyData.healthTips || []).slice(0, 2).forEach((t) => items.push(t));
    (safetyData.familyTips || []).slice(0, 2).forEach((t) => items.push(t));
    (safetyData.localCustoms || []).slice(0, 1).forEach((t) => items.push(t));
  }
  if (petSafetyData?.summary) items.push(`Pet tip: ${petSafetyData.summary}`);

  const hasItems = items.length > 0;
  const fallbackText =
    progress?.safety === "done"
      ? "Safety guidance is unavailable. Check local sources before travel."
      : "Gathering location-specific safety & car-seat guidance…";

  return (
    <section
      className="mt-2 rounded-xl border border-[#C2D0C5] bg-[#E5FAEE]/75 px-3 py-1.5 flex items-center gap-3"
      aria-label="Safety for your trip"
      aria-live="polite"
    >
      <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#0F6B40] text-white px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase tracking-wider">
        <Icon name="shield" size={11} />
        Safety{destination ? ` · ${destination.split(",")[0]}` : ""}
      </span>

      {hasItems ? (
        <div className="sr-ticker-viewport flex-1 min-w-0" data-paused={paused}>
          <div className="sr-ticker-track text-[12.5px] font-medium text-[#102018]">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-6 shrink-0" aria-hidden={dup === 1}>
                {items.map((tip, i) => (
                  <span key={`${dup}-${i}`} className="inline-flex items-center gap-2 whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#19A95E] shrink-0" />
                    {safeText(tip)}
                  </span>
                ))}
                <span className="text-[11px] text-[#3E5247] whitespace-nowrap">
                  AI-generated guidance — verify locally
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="flex-1 min-w-0 text-[12.5px] text-[#3E5247] truncate">{fallbackText}</p>
      )}

      {hasItems && <button type="button" className="sr-motion-control text-xs font-semibold text-[#0F6B40]" onClick={() => setPaused(!paused)} aria-label={paused ? "Play safety ticker" : "Pause safety ticker"}>
        {paused ? "Play" : "Pause"}
      </button>}
      <button
        type="button"
        onClick={onOpenSafety}
        className="shrink-0 text-[12px] font-semibold text-[#0F6B40] hover:text-[#0B5432] underline underline-offset-2 cursor-pointer whitespace-nowrap"
      >
        View all safety tips
      </button>
    </section>
  );
}

export default function ResultsScreen({
  tripData,
  parsedInput,
  packingList,
  packingError,
  error,
  onRetry,
  safetyData: tripSafety,
  petSafetyData: tripPetSafety,
  carSeatData: tripCarSeat,
  enrichedData,
  enrich,
  onGoBack,
  onRetryPacking,
  onEditPlan,
  onUndoPlanEdit,
  onResetPlanEdits,
  progress,
  steps,
  readOnly = false,
  belowHeader = null,
}) {
  const [activeTab, setActiveTab] = useState("plan");
  const [showTabsCoach, setShowTabsCoach] = useState(() => shouldShowTabsCoach(readOnly));
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [activeDayMap, setActiveDayMap] = useState({ activities: [], day: null, dayIndex: 0 });

  const dismissCoach = () => {
    setShowTabsCoach(false);
    try {
      localStorage.setItem(COACH_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    if (tabId !== "plan" && showTabsCoach) dismissCoach();
  };

  const forecast = useMemo(() => {
    const direct = tripData?.weather?.forecast || tripData?.weather;
    if (Array.isArray(direct) && direct.length) return direct;
    return (tripData?.routePlan?.stops || []).flatMap(stop =>
      (tripData?.stopWeather?.[stop.id]?.forecast || []).filter(day =>
        (!day.date || !stop.arrivalDate || day.date >= stop.arrivalDate) &&
        (!day.date || !stop.departureDate || day.date <= stop.departureDate))
    );
  }, [tripData?.weather, tripData?.routePlan, tripData?.stopWeather]);
  const routePlan = tripData?.routePlan || null;
  const [safetyStopId, setSafetyStopId] = useState(null);
  const safetyStop = routePlan?.stops?.find(stop => stop.id === safetyStopId) || routePlan?.stops?.[0];
  // Older saved routes contain one unscoped response. Only display advice
  // associated with this stop, even when an old response is present.
  const safetyData = safetyStop ? tripSafety?.byStop?.[safetyStop.id] : tripSafety;
  const petSafetyData = safetyStop ? tripPetSafety?.byStop?.[safetyStop.id] : tripPetSafety;
  const carSeatData = safetyStop ? tripCarSeat?.byStop?.[safetyStop.id] : tripCarSeat;
  const stopWeather = tripData?.stopWeather || {};
  const rawItinerary =
    tripData?.tripPlan?.dailyItinerary ||
    tripData?.itinerary?.dailyItinerary ||
    tripData?.itinerary ||
    [];
  const suggestedActivities = tripData?.tripPlan?.suggestedActivities || [];
  const scheduledItinerary = tripData?.scheduledItinerary || null;
  const dailyItinerary = useMemo(
    () => resolveItinerary(rawItinerary, suggestedActivities),
    [rawItinerary, suggestedActivities]
  );
  const destination =
    tripData?.parsed?.destination || tripData?.trip?.destination;
  const hasPets = (tripData?.trip?.pets?.length || tripData?.parsed?.pets?.length || parsedInput?.pets?.length || 0) > 0;
  const carSeatSkipped = !!(tripData?.parsed?.carSeatSuppressed || parsedInput?.carSeatSuppressed);
  const childCount = tripData?.parsed?.childrenAges?.length || parsedInput?.childrenAges?.length || 0;
  const routeMapPoints = useMemo(() => pointsFromStops(routePlan?.stops || []), [routePlan]);
  const activeDayPoints = useMemo(
    () => pointsFromActivities(activeDayMap.activities || []),
    [activeDayMap.activities],
  );
  const tripCenter = useMemo(
    () => toMapPoint({
      id: "destination",
      name: destination || "Destination",
      lat: tripData?.trip?.lat,
      lon: tripData?.trip?.lon,
    }, 0),
    [destination, tripData?.trip?.lat, tripData?.trip?.lon],
  );
  const activeDayFallbackCenter = useMemo(() => {
    const routeStop = findRouteStopForDay(routePlan, activeDayMap.day, activeDayMap.dayIndex);
    return routeStop ? toMapPoint(routeStop, activeDayMap.dayIndex || 0) : tripCenter;
  }, [activeDayMap.day, activeDayMap.dayIndex, routePlan, tripCenter]);

  // Pack count = total items
  const packCount = useMemo(() => {
    if (!packingList?.categories) return 0;
    return packingList.categories.reduce((sum, c) => sum + (c.items?.length || 0), 0);
  }, [packingList]);

  // Safety count = rough sum of advisories / tips / pet / car-seat (F4 count badge)
  const safetyCount = useMemo(() => {
    let n = 0;
    if (safetyData) {
      n += (safetyData.healthTips?.length || 0) + (safetyData.familyTips?.length || 0) + (safetyData.localCustoms?.length || 0);
      if (safetyData.advisoryLevel && safetyData.advisoryLevel !== "low") n += 1;
    }
    n += carSeatRowCount(carSeatData);
    if (petSafetyData) n += 1;
    return n;
  }, [safetyData, carSeatData, petSafetyData]);

  const handleActivityTap = (activity) => {
    setSelectedActivity(activity);
    const activityName = activity.name || activity.title || "";
    if (activityName && destination) {
      enrich?.(activityName, destination, activity.category);
    }
  };

  const selectedKey = selectedActivity
    ? `${selectedActivity.name || selectedActivity.title || ""}||${destination}`
    : null;

  return (
    <div className="w-full max-w-7xl mx-auto">
      {!readOnly && !error && <WebMcpExperiment activities={suggestedActivities} />}
      {!error && <LoadingBanner progress={progress} steps={steps} />}

      {error && <div role="alert" className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p>{error}</p>
        <div className="mt-2 flex gap-4">
          {onRetry && <button onClick={onRetry} className="font-semibold underline">Retry trip</button>}
          <button onClick={onGoBack} className="font-semibold underline">Edit trip</button>
        </div>
      </div>}
      <div className="px-2.5 pt-2.5 sm:px-3.5">
        <HeroTile tripData={tripData} parsedInput={parsedInput} onEdit={readOnly ? undefined : onGoBack} hideTravelers={readOnly} />
        {belowHeader}
      </div>
      {/* Tab bar — valid ARIA tablist, Bright Sunlit Botanical */}
      <div className="relative sticky top-[61px] z-20 bg-[#FCFBF7] border-b border-[#E1E8E2]">
        <div
          className="flex items-center justify-between gap-2 px-3 sm:px-4"
        >
          <div role="tablist" aria-label="Trip sections" onKeyDown={navigateTabs} className="flex gap-0">
            <TabButton id="plan" activeTab={activeTab} setActiveTab={handleSelectTab} icon="calendar" label="Plan" />
            {(!readOnly || packingList) && <TabButton id="pack" activeTab={activeTab} setActiveTab={handleSelectTab} icon="bag" label="Pack" count={packCount} />}
            {!readOnly && <TabButton id="safety" activeTab={activeTab} setActiveTab={handleSelectTab} icon="shield" label="Safety" count={safetyCount} />}
          </div>
          {!readOnly && tripData?._complete && calendarEventCount(scheduledItinerary) > 0 && (
            <button
              type="button"
              onClick={() => downloadIcs({ days: scheduledItinerary, destination })}
              className="hidden sm:inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0F6B40] hover:bg-[#E5FAEE] border border-[#C2D0C5] rounded-lg px-2.5 py-1 transition cursor-pointer"
            >
              <Icon name="calendar" size={12} /> Add to calendar
            </button>
          )}
        </div>

        {/* First-time guided coachmark pointing to Pack & Safety tabs */}
        {showTabsCoach && activeTab === "plan" && (
          <div
            role="note"
            className="sr-coach-pop absolute left-28 sm:left-32 top-full mt-2 z-30 max-w-sm bg-[#102018] text-white rounded-2xl px-3.5 py-2.5 border border-[#19A95E]/40 flex items-center gap-3"
          >
            <svg width="26" height="22" viewBox="0 0 26 22" fill="none" aria-hidden="true" className="shrink-0 -mt-1 text-[#F4A61D]">
              <path d="M4 18C6 10 12 6 20 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M15 2L21 5L16 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="text-[12px] leading-snug text-[#F2F5F1]">
              Don&rsquo;t miss <strong className="text-[#F4A61D]">Pack</strong> for weather-smart gear &amp;{" "}
              <strong className="text-[#E5FAEE]">Safety</strong> for car-seat and pet rules.
            </p>
            <button
              type="button"
              onClick={dismissCoach}
              className="shrink-0 text-[11px] font-semibold bg-white/15 hover:bg-white/25 text-white rounded-lg px-2.5 py-1 cursor-pointer transition"
            >
              Got it
            </button>
          </div>
        )}
      </div>

      {/* Plan tab */}
      {activeTab === "plan" && (
        <div id="trip-panel-plan" role="tabpanel" aria-labelledby="trip-tab-plan" tabIndex={0} className="p-2.5 sm:p-3.5">
          {/* Slim horizontal scrolling safety ticker strip — saves ~120px vertical space */}
          {!readOnly && (
            <SafetyTickerStrip
              destination={safetyStop?.name || destination}
              safetyData={safetyData}
              petSafetyData={petSafetyData}
              progress={progress}
              onOpenSafety={() => handleSelectTab("safety")}
            />
          )}

          {routePlan && (
            <div className="mt-3 space-y-3">
              <PremiumRouteMap
                eyebrow="Trip route"
                title={routePlan.title}
                points={routeMapPoints}
                totalDays={routePlan.totalDays}
              />
              <RouteTimelineTile
                routePlan={routePlan}
                stopWeather={stopWeather}
                receivedStopCount={readOnly ? routePlan.stops.length : Object.keys(tripData?.stopItineraries || {}).length}
              />
            </div>
          )}

          {/* Itinerary with weather folded into the day header (F4) */}
          <div className="mt-3 sr-workspace-grid">
            <ItineraryTile
              dailyItinerary={dailyItinerary}
              scheduledItinerary={scheduledItinerary}
              forecast={forecast}
              onActivityTap={handleActivityTap}
              initialDay={activeDayMap.dayIndex}
              onDayChange={(activities, day, dayIndex) => setActiveDayMap({ activities, day, dayIndex })}
              hasPets={hasPets}
              totalChunks={tripData?._totalChunks || 1}
              receivedChunks={tripData?._receivedChunks || 1}
              tips={tripData?.tripPlan?.tips || []}
              destination={destination}
              tripDuration={tripData?.trip?.duration || 0}
              childCount={childCount}
              onOpenSafety={() => setActiveTab("safety")}
              isItineraryComplete={progress?.itinerary === "done"}
              onEditPlan={readOnly || !tripData?._complete ? undefined : onEditPlan}
              onUndoPlanEdit={onUndoPlanEdit}
              onResetPlanEdits={onResetPlanEdits}
              canUndo={!!tripData?._previousItinerary}
              isEdited={!!tripData?._generatedItinerary}
            />
            <PremiumRouteMap
              compact
              eyebrow="Day map"
              title={`Day ${activeDayMap.day?.routeDay || (activeDayMap.dayIndex || 0) + 1} route`}
              points={activeDayPoints}
              fallbackCenter={activeDayFallbackCenter}
              routeMeta={activeDayMap.day?.routeMeta || null}
              minHeight="min-h-[440px]"
              className="sr-workspace-aside"
            />
          </div>

          {/* Full weather strip below itinerary for users who want the whole outlook */}
          <div className="mt-3">
            <WeatherTile
              forecast={forecast}
              tripStart={tripData?.parsed?.startDate || parsedInput?.startDate}
            />
          </div>

          {/* Feedback & Report problem — bottom of Plan (F5) */}
          {!readOnly && (
            <>
              <div className="mt-3 text-center">
                <a
                  href={buildReportMailto({
                    destination,
                    startDate: tripData?.parsed?.startDate,
                    endDate: tripData?.parsed?.endDate,
                  })}
                  className="inline-flex items-center gap-1.5 text-[12px] text-[#5C6E63] hover:text-[#102018] underline underline-offset-2"
                >
                  Report a problem with this plan
                </a>
              </div>
            </>
          )}
        </div>
      )}

      {/* Pack tab */}
      {activeTab === "pack" && (
        <div id="trip-panel-pack" role="tabpanel" aria-labelledby="trip-tab-pack" tabIndex={0}>
          {packingList ? (
            <PackingChecklist key={tripData?._accountTripId || "shared"} tripId={tripData?._accountTripId} packingList={packingList} readOnly={readOnly} />
          ) : packingError ? (
            <div className="p-8 text-center text-gray-500" role="alert">
              <div className="mx-auto w-10 h-10 flex items-center justify-center rounded-full bg-red-50 text-red-600 mb-3">
                <Icon name="bag" size={18} />
              </div>
              <p className="font-medium text-red-600 mb-2">{packingError}</p>
              {onRetryPacking && (
                <button
                  onClick={onRetryPacking}
                  className="px-4 py-2 rounded-lg bg-meadow-600 text-white text-sm font-medium hover:bg-meadow-700 transition"
                >
                  Retry
                </button>
              )}
            </div>
          ) : (
            <div className="p-8 text-center text-gray-500">
              <div className="mx-auto w-10 h-10 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 mb-3">
                <Icon name="bag" size={18} />
              </div>
              <p className="font-medium">{progress?.packing === "done" ? "No packing list was saved with this trip." : "Generating packing list…"}</p>
            </div>
          )}
        </div>
      )}

      {/* Safety tab — F4: own tab, not a bottom tile on Plan */}
      {activeTab === "safety" && (
        <div id="trip-panel-safety" role="tabpanel" aria-labelledby="trip-tab-safety" tabIndex={0} className="sr-workspace-grid p-3 sm:p-4">
          <div className="space-y-3">
            {safetyStop && (
              <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                Safety destination
                <select className="rounded-lg border border-line bg-white px-3 py-2" value={safetyStop.id} onChange={event => setSafetyStopId(event.target.value)}>
                  {routePlan.stops.map(stop => <option key={stop.id} value={stop.id}>{stop.name}{stop.countryCode ? ` (${stop.countryCode})` : ""}</option>)}
                </select>
              </label>
            )}
            {safetyData && <SafetyTile safetyData={safetyData} />}
            {!safetyData && <p className="rounded-xl border border-line bg-white p-4 text-sm text-ink-secondary">{progress?.safety === "done" ? "Destination safety guidance is unavailable." : "Gathering safety info…"}</p>}
          </div>
          <aside className="sr-workspace-aside space-y-3">
            <CarSeatCard carSeatData={carSeatData} destination={safetyStop?.name || destination} skipped={carSeatSkipped} />
            {progress?.safety === "done" && childCount > 0 && !carSeatSkipped && !carSeatData && (
              <p className="text-sm text-ink-secondary">Car seat guidance is unavailable for this destination.</p>
            )}
            {progress?.safety === "done" && hasPets && !petSafetyData && (
              <p className="text-sm text-ink-secondary">Pet travel guidance is unavailable for this destination.</p>
            )}
            {petSafetyData && <PetSafetyTile petSafetyData={petSafetyData} />}
          </aside>
        </div>
      )}

      {["plan", ...(!readOnly || packingList ? ["pack"] : []), ...(!readOnly ? ["safety"] : [])]
        .filter(id => id !== activeTab)
        .map(id => <div key={id} role="tabpanel" id={`trip-panel-${id}`} aria-labelledby={`trip-tab-${id}`} hidden />)}
      <ActivityDetailPanel
        activity={selectedActivity}
        placesData={selectedKey ? enrichedData?.[selectedKey] : null}
        isOpen={!!selectedActivity}
        onClose={() => setSelectedActivity(null)}
      />
    </div>
  );
}
