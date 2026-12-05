import { loadJSON, STORAGE_KEYS } from "./storage.js";

// null is a guest. undefined means account initialization has not finished.
export function plannerKey(key, owner) {
  if (owner === undefined) return null;
  return owner ? `${key}:${owner}` : key;
}

export function hasAuthStorage() {
  try { return Object.keys(localStorage).some(key => /^sb-.+-auth-token$/.test(key)); }
  catch { return false; }
}

export function loadLocalTrip(owner) {
  const key = plannerKey(STORAGE_KEYS.trip, owner);
  const data = key && loadJSON(key);
  if (typeof data?.trip?.destination !== "string" || !data.trip.destination.trim()) return null;
  if (!data.tripPlan || typeof data.tripPlan !== "object" || Array.isArray(data.tripPlan)) return null;
  if (data.scheduledItinerary != null && !Array.isArray(data.scheduledItinerary)) return null;
  return data._complete === false ? null : data;
}

export function clearAccountPlannerData(owner) {
  if (!owner) return;
  try {
    for (const key of [STORAGE_KEYS.trip, "sprout:profile", "sprout:recentTrips"]) {
      localStorage.removeItem(plannerKey(key, owner));
    }
    sessionStorage.removeItem(plannerKey("sprout:lastInput", owner));
  } catch { /* storage unavailable */ }
}
