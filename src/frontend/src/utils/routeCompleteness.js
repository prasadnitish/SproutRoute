/**
 * A finished route can be reopened on an exact repeat only when every route day has a real visit
 * and every stop has its weather and itinerary.
 */
export function hasCompleteRoute(result) {
  const stops = result?.routePlan?.stops;
  const days = result?.scheduledItinerary;
  return stops?.length > 1 && days?.length === result.routePlan.totalDays &&
    days.every((day, index) => day.routeDay === index + 1 &&
      day.scheduled?.some(activity => !activity.isMeal && activity.status !== "closed")) &&
    stops.every(stop => result.stopWeather?.[stop.id] && result.stopItineraries?.[stop.id]);
}
