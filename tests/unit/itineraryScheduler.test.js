import test from "node:test";
import assert from "node:assert/strict";

import { scheduleItinerary } from "../../src/backend/services/itineraryScheduler.js";

function makeActivity(id, name, duration = "2 hours") {
  return {
    id,
    name,
    category: "general",
    description: `${name} description`,
    duration,
    kidFriendly: true,
    weatherDependent: false,
  };
}

test("scheduleItinerary reuses earlier activities as a last resort when dedup would starve later days", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "Beach Morning"),
      makeActivity("act-2", "Zoo Visit"),
      makeActivity("act-3", "Aquarium Stop"),
      makeActivity("act-4", "Boardwalk Walk"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1", "act-2", "act-3", "act-4"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
      {
        day: "Day 2",
        activities: ["act-1", "act-2", "act-3", "act-4"],
        meals: { dinner: { name: "Dinner Two" } },
        notes: "",
      },
    ],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2026-05-21");
  const day2Activities = scheduled[1].scheduled.filter((item) => !item.isMeal);

  assert.equal(scheduled[0].scheduled.filter((item) => !item.isMeal).length, 4);
  assert.ok(day2Activities.length >= 3, "later days should keep enough activities to remain usable");
  assert.ok(
    day2Activities.every((item) => item.repeatAcrossTrip === true),
    "fallback activities should be marked when they repeat across the trip",
  );
});

test("scheduleItinerary does not mark unique later-day activities as cross-trip repeats", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "Beach Morning"),
      makeActivity("act-2", "Zoo Visit"),
      makeActivity("act-3", "Aquarium Stop"),
      makeActivity("act-4", "Boardwalk Walk"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1", "act-2"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
      {
        day: "Day 2",
        activities: ["act-3", "act-4"],
        meals: { dinner: { name: "Dinner Two" } },
        notes: "",
      },
    ],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2026-05-21");
  const day2Activities = scheduled[1].scheduled.filter((item) => !item.isMeal);

  assert.equal(day2Activities.length, 2);
  assert.ok(day2Activities.every((item) => item.repeatAcrossTrip !== true));
});

test("scheduleItinerary treats full-day attractions as a real full day", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "Tokyo Disneyland", "full day"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
    ],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2026-05-21");
  const disney = scheduled[0].scheduled.find((item) => item.name === "Tokyo Disneyland");

  assert.equal(disney.duration, 480);
  assert.equal(disney.scheduledStart, "9:00 AM");
  assert.equal(disney.scheduledEnd, "5:00 PM");
});

test("scheduleItinerary treats major theme parks as full-day even when raw duration is too short", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "Tokyo Disneyland", "2 hours"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
    ],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2026-05-21", { hasChildren: true });
  const disney = scheduled[0].scheduled.find((item) => item.name === "Tokyo Disneyland");

  assert.equal(disney.duration, 480);
  assert.equal(disney.scheduledStart, "9:00 AM");
  assert.equal(disney.scheduledEnd, "5:00 PM");
});

test("scheduleItinerary keeps a full-day anchor first even when other mapped stops are closer together", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "Tokyo Disneyland", "2 hours"),
      makeActivity("act-2", "Asakusa Walk", "1 hour"),
      makeActivity("act-3", "Ueno Park", "1 hour"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1", "act-2", "act-3"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
    ],
  };
  const enrichedMap = {
    "Tokyo Disneyland": { latitude: 35.6329, longitude: 139.8804 },
    "Asakusa Walk": { latitude: 35.7148, longitude: 139.7967 },
    "Ueno Park": { latitude: 35.7148, longitude: 139.7731 },
  };

  const scheduled = scheduleItinerary(tripPlan, enrichedMap, "2026-11-01", { hasChildren: true });
  const activities = scheduled[0].scheduled.filter((item) => !item.isMeal);

  assert.equal(activities[0].name, "Tokyo Disneyland");
  assert.equal(activities[0].duration, 480);
  assert.equal(scheduled[0].routeMeta.orderedBy, "input");
});

test("scheduleItinerary does not schedule long child-trip attractions into the evening", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "Morning Museum", "2 hours"),
      makeActivity("act-2", "City Zoo", "2 hours"),
      makeActivity("act-3", "Neighborhood Park", "2 hours"),
      makeActivity("act-4", "Night Aquarium Visit", "4 hours"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1", "act-2", "act-3", "act-4"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
    ],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2026-05-21", { hasChildren: true });
  const activities = scheduled[0].scheduled.filter((item) => !item.isMeal);

  assert.equal(
    activities.some((item) => item.name === "Night Aquarium Visit"),
    false,
    "a 4-hour attraction should not start late afternoon and run into the evening on a child trip",
  );
  assert.deepEqual(activities.map((item) => item.scheduledEnd), ["11:00 AM", "1:20 PM", "3:40 PM"]);
  assert.ok(
    scheduled[0].warnings.some((warning) => warning.type === "too_late"),
    "scheduler should explain that the late long activity was skipped",
  );
});

test("scheduleItinerary skips activities outside the current route stop", () => {
  const tripPlan = {
    suggestedActivities: [
      { ...makeActivity("act-1", "Tokyo National Museum", "2 hours"), cityDisplayName: "Tokyo" },
      { ...makeActivity("act-2", "Fushimi Inari Shrine", "2 hours"), cityDisplayName: "Kyoto" },
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1", "act-2"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
    ],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2026-11-01", {
    routeStop: { id: "tokyo", name: "Tokyo" },
  });
  const activities = scheduled[0].scheduled.filter((item) => !item.isMeal);

  assert.deepEqual(activities.map((item) => item.name), ["Tokyo National Museum"]);
  assert.ok(
    scheduled[0].warnings.some((warning) => warning.type === "wrong_route_stop"),
    "scheduler should explain cross-stop activities are skipped",
  );
});

test("scheduleItinerary reorders geocoded same-day attractions to reduce backtracking", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "Old Town", "1 hour"),
      makeActivity("act-2", "Far Museum", "1 hour"),
      makeActivity("act-3", "Canal Walk", "1 hour"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1", "act-2", "act-3"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
    ],
  };
  const enrichedMap = {
    "Old Town": { latitude: 35.000, longitude: 139.000 },
    "act-1": { latitude: 35.000, longitude: 139.000 },
    "Far Museum": { latitude: 35.120, longitude: 139.120 },
    "act-2": { latitude: 35.120, longitude: 139.120 },
    "Canal Walk": { latitude: 35.010, longitude: 139.010 },
    "act-3": { latitude: 35.010, longitude: 139.010 },
  };

  const scheduled = scheduleItinerary(tripPlan, enrichedMap, "2026-11-01");
  const activities = scheduled[0].scheduled.filter((item) => !item.isMeal);

  assert.deepEqual(
    activities.map((item) => item.name),
    ["Old Town", "Canal Walk", "Far Museum"],
  );
  assert.equal(scheduled[0].routeMeta.orderedBy, "spatial");
  assert.equal(scheduled[0].routeMeta.mappedStopCount, 3);
  assert.ok(scheduled[0].routeMeta.totalTravelMinutes > 0);
  assert.ok(activities[1].travelFromPreviousMinutes > 0);
  assert.ok(
    scheduled[0].warnings.some((warning) => warning.type === "spatial_order"),
    "scheduler should explain that it smoothed the day order",
  );
});

test("scheduleItinerary warns when one mapped day has excessive cross-town travel", () => {
  const tripPlan = {
    suggestedActivities: [
      makeActivity("act-1", "North Museum", "1 hour"),
      makeActivity("act-2", "South Beach", "1 hour"),
      makeActivity("act-3", "Airport Viewpoint", "1 hour"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["act-1", "act-2", "act-3"],
        meals: { dinner: { name: "Dinner One" } },
        notes: "",
      },
    ],
  };
  const enrichedMap = {
    "North Museum": { latitude: 35.800, longitude: 139.000 },
    "act-1": { latitude: 35.800, longitude: 139.000 },
    "South Beach": { latitude: 34.800, longitude: 139.000 },
    "act-2": { latitude: 34.800, longitude: 139.000 },
    "Airport Viewpoint": { latitude: 35.550, longitude: 139.780 },
    "act-3": { latitude: 35.550, longitude: 139.780 },
  };

  const scheduled = scheduleItinerary(tripPlan, enrichedMap, "2026-11-01");

  assert.ok(scheduled[0].routeMeta.totalDistanceMiles > 60);
  assert.ok(
    scheduled[0].warnings.some((warning) => warning.type === "high_travel"),
    "scheduler should flag overly spread out mapped days",
  );
});

test('dinner never overlaps a late activity',()=>{
 const acts=[1.5,1.5,2,2.5,1.75].map((hours,i)=>makeActivity(`late-${i}`,`Stop ${i}`,`${hours} hours`));
 const result=scheduleItinerary({suggestedActivities:acts,dailyItinerary:[{day:'Day 1',activities:acts.map(a=>a.id),meals:{dinner:{name:'Dinner restaurant'}}}]},{},'2026-12-01');
 const cards=result[0].scheduled.filter(a=>a.scheduledStart&&a.scheduledEnd);
 const minutes=s=>{const [,h,m,period]=s.match(/(\d+):(\d+) (AM|PM)/);return (+h%12)*60+(period==='PM'?720:0)+ +m};
 for(let i=1;i<cards.length;i++)assert.ok(minutes(cards[i].scheduledStart)>=minutes(cards[i-1].scheduledEnd),`${cards[i].name} overlaps prior stop`);
});

// A Myrtle Beach toddler trip put Charleston, about 85 miles away, first on a day at 9:00 AM with 0 minutes
// of travel, because the first stop of a day never counted the drive from the trip's base.
const MYRTLE_BEACH_CENTER = { lat: 33.6891, lon: -78.8867 };

test("scheduleItinerary counts the drive from the trip center to a far first stop and flags it as a day trip", () => {
  const charleston = { ...makeActivity("act-1", "Charleston", "4 hours"), lat: 32.7833, lon: -79.9319 };
  const tripPlan = {
    suggestedActivities: [charleston],
    dailyItinerary: [{ day: "Day 1", activities: ["act-1"], meals: {}, notes: "" }],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2027-03-15", { center: MYRTLE_BEACH_CENTER });
  const stop = scheduled[0].scheduled.find((item) => item.name === "Charleston");

  assert.ok(stop.travelFromPreviousMinutes >= 110, `expected about 2 hours of driving, got ${stop.travelFromPreviousMinutes}`);
  assert.notEqual(stop.scheduledStart, "9:00 AM");
  const warning = scheduled[0].warnings.find((w) => w.type === "day_trip");
  assert.ok(warning, "a stop far from the trip center should carry a day_trip warning");
  assert.match(warning.message, /Charleston/);
  assert.match(warning.message, /miles/);
});

test("scheduleItinerary keeps a nearby first stop at the start of the day when the center is known", () => {
  const aquarium = { ...makeActivity("act-1", "Ripley's Aquarium", "2 hours"), lat: 33.7151, lon: -78.8784 };
  const tripPlan = {
    suggestedActivities: [aquarium],
    dailyItinerary: [{ day: "Day 1", activities: ["act-1"], meals: {}, notes: "" }],
  };

  const scheduled = scheduleItinerary(tripPlan, {}, "2027-03-15", { center: MYRTLE_BEACH_CENTER });
  const stop = scheduled[0].scheduled.find((item) => item.name === "Ripley's Aquarium");

  assert.equal(stop.scheduledStart, "9:00 AM");
  assert.equal(stop.travelFromPreviousMinutes, 0);
  assert.equal(scheduled[0].warnings.some((w) => w.type === "day_trip"), false);
});

test("uses published hours when fitting a visit and flags excursions on city-only trips", () => {
  const plan = {
    suggestedActivities: [
      makeActivity("first", "Long morning", "full day"),
      makeActivity("museum", "Rijksmuseum"),
      makeActivity("uji", "Nintendo Museum"),
    ],
    dailyItinerary: [{ day: "Day 1", activities: ["first", "museum", "uji"] }],
  };
  const [day] = scheduleItinerary(plan, {}, "2027-09-09", { cityOnly: true });
  assert.ok(day.warnings.some(warning => warning.activity === "Nintendo Museum" && warning.type === "outside_city"));
  assert.ok(!day.scheduled.some(activity => activity.name === "Rijksmuseum" && activity.scheduledEnd === "7:20 PM"));
  assert.ok(day.warnings.some(warning => warning.activity === "Rijksmuseum" && warning.type === "closes_early"));
});

test("keeps Monday closure and last admission separate from closing time", () => {
  const plan = {
    suggestedActivities: [
      makeActivity("market", "Marché des Enfants Rouges", "1 hour"),
      makeActivity("long", "Long museum visit", "full day"),
      makeActivity("comics", "Belgian Comic Strip Center", "30 minutes"),
      makeActivity("maritime", "Het Scheepvaartmuseum", "1 hour"),
    ],
    dailyItinerary: [
      { day: "Day 1", activities: ["market"] },
      { day: "Day 2", activities: ["long", "comics", "maritime"] },
    ],
  };
  const [monday, tuesday] = scheduleItinerary(plan, {}, "2027-09-06");
  assert.equal(monday.scheduled.find(activity => activity.id === "market")?.status, "closed");
  assert.ok(tuesday.scheduled.every(activity => !["comics", "maritime"].includes(activity.id)));
});

test("a rail arrival day reserves the estimated transfer before sightseeing", () => {
  const activity = makeActivity("walk", "Waterfront walk", "1 hour");
  const plan = { suggestedActivities: [activity], dailyItinerary: [{ day: "Day 1", activities: [activity.id] }] };
  const routeStop = { id: "vancouver", name: "Vancouver", arrivalDate: "2027-06-14" };
  const options = { routeStop, routePlan: { transitLegs: [{ mode: "train", toStopId: routeStop.id, estimatedHours: 3.5 }] } };
  const [arrival] = scheduleItinerary(plan, {}, "2027-06-14", options);
  const [followingDay] = scheduleItinerary(plan, {}, "2027-06-15", options);
  assert.equal(arrival.scheduled[0].scheduledStart, "12:30 PM");
  assert.equal(followingDay.scheduled[0].scheduledStart, "9:00 AM");
});

// NIT-303: a venue with known hours was compared against an undefined opening time, so every such venue
// fell out as "could not fit" and the day kept only stops without hours, ending after closing time.
test("schedules a venue with published hours inside its opening window", () => {
  const plan = {
    suggestedActivities: [makeActivity("museum", "Rijksmuseum"), makeActivity("walk", "Jordaan walk", "1 hour")],
    dailyItinerary: [{ day: "Day 1", activities: ["museum", "walk"] }],
  };
  const [day] = scheduleItinerary(plan, {}, "2027-09-08");
  const museum = day.scheduled.find(activity => activity.name === "Rijksmuseum");
  assert.ok(museum, `Rijksmuseum was dropped: ${JSON.stringify(day.warnings)}`);
  assert.equal(museum.scheduledStart, "9:00 AM");
  assert.equal(museum.scheduledEnd, "11:00 AM");
  assert.equal(museum.openingHours, "9:00 AM - 5:00 PM");
  assert.equal(day.warnings.some(warning => warning.type === "closes_early"), false);
});

test("waits for a verified venue to open and never ends a visit after it closes", () => {
  const candidates = [{
    canonical_name: "Fushimi Inari Taisha Museum",
    opening_hours: { weekdayDescriptions: ["Monday: 10:00 AM – 4:00 PM", "Tuesday: 10:00 AM – 4:00 PM"] },
  }];
  const plan = {
    suggestedActivities: [makeActivity("museum", "Fushimi Inari Taisha Museum", "2 hours"), makeActivity("late", "Long visit", "3 hours")],
    dailyItinerary: [{ day: "Day 1", activities: ["museum"] }, { day: "Day 2", activities: ["late", "museum"] }],
  };
  const [monday, tuesday] = scheduleItinerary(plan, {}, "2027-10-04", { cachedAttractions: candidates });
  const visit = monday.scheduled.find(activity => activity.id === "museum");
  assert.equal(visit?.scheduledStart, "10:00 AM");
  assert.equal(visit?.scheduledEnd, "12:00 PM");
  const minutes = value => { const [, h, m, period] = value.match(/(\d+):(\d+) (AM|PM)/); return (+h % 12) * 60 + (period === "PM" ? 720 : 0) + +m; };
  for (const activity of tuesday.scheduled.filter(item => item.id === "museum" && item.scheduledEnd)) {
    assert.ok(minutes(activity.scheduledEnd) <= 16 * 60, `${activity.name} ends at ${activity.scheduledEnd}, after 4:00 PM`);
  }
});

test("a dinner spot with opening hours gets a card instead of crashing the day", () => {
  const plan = {
    suggestedActivities: [makeActivity("walk", "Jordaan walk", "1 hour")],
    dailyItinerary: [{ day: "Day 1", activities: ["walk"], meals: { dinner: { name: "Cafe X" } } }],
  };
  const enriched = { "Cafe X": { openingHours: ["Wednesday: 5:00 PM – 10:00 PM"] } };
  const [day] = scheduleItinerary(plan, enriched, "2027-09-08");
  const dinner = day.scheduled.find(activity => activity.isMeal);
  assert.equal(dinner?.name, "Cafe X");
  assert.equal(dinner?.openingHours, "5:00 PM - 10:00 PM");
  assert.equal(dinner?.warning, null);
});

test("a dinner spot closed that day is flagged", () => {
  const plan = {
    suggestedActivities: [makeActivity("walk", "Jordaan walk", "1 hour")],
    dailyItinerary: [{ day: "Day 1", activities: ["walk"], meals: { dinner: { name: "Cafe X" } } }],
  };
  const [day] = scheduleItinerary(plan, { "Cafe X": { openingHours: ["Wednesday: Closed"] } }, "2027-09-08");
  assert.match(day.scheduled.find(activity => activity.isMeal)?.warning || "", /closed/);
});

test("a city-only trip drops Uji and Kameoka excursions and names the city in the warning", () => {
  const plan = {
    suggestedActivities: [
      makeActivity("gold", "Kinkaku-ji", "1.5 hours"),
      makeActivity("uji", "Byodo-in Temple", "2 hours"),
      makeActivity("tea", "Uji matcha tasting", "1 hour"),
      makeActivity("boat", "Hozugawa River Boat Ride from Kameoka", "2 hours"),
    ],
    dailyItinerary: [{ day: "Day 1", activities: ["gold", "uji", "tea", "boat"] }],
  };
  const [day] = scheduleItinerary(plan, {}, "2027-10-05", { cityOnly: true, destination: "Kyoto, Japan" });
  assert.deepEqual(day.scheduled.filter(activity => !activity.isMeal).map(activity => activity.id), ["gold"]);
  const outside = day.warnings.filter(warning => warning.type === "outside_city");
  assert.equal(outside.length, 3);
  assert.ok(outside.every(warning => /outside Kyoto\b/.test(warning.message)), JSON.stringify(outside));
});

test("a city-only trip to Uji keeps Uji's own sights", () => {
  const plan = {
    suggestedActivities: [
      makeActivity("uji", "Byodo-in Temple", "2 hours"),
      makeActivity("bridge", "Uji Bridge", "1 hour"),
    ],
    dailyItinerary: [{ day: "Day 1", activities: ["uji", "bridge"] }],
  };
  const [day] = scheduleItinerary(plan, {}, "2027-10-05", { cityOnly: true, destination: "Uji, Kyoto Prefecture, Japan" });
  assert.deepEqual(day.scheduled.filter(activity => !activity.isMeal).map(activity => activity.id), ["uji", "bridge"]);
  assert.equal(day.warnings.some(warning => warning.type === "outside_city"), false);
});

// NIT-316 (PQ-1): day notes are written before scheduling, so a San Diego Day 1 note named stops that ended up on
// other days. A note sentence that names a known stop missing from that day is dropped.
test("a day note never names a stop that is not on that day", () => {
  const plan = {
    suggestedActivities: [
      makeActivity("cab", "Cabrillo National Monument", "2 hours"),
      makeActivity("beach", "Coronado Beach", "2 hours"),
      makeActivity("museum", "New Children's Museum", "2 hours"),
      makeActivity("park", "Nate's Point Dog Park", "1 hour"),
    ],
    dailyItinerary: [
      {
        day: "Day 1",
        activities: ["cab", "beach"],
        notes: "Start early at Cabrillo for the tide pools. Nate's Point Dog Park is a good break for the dog. Pack sunscreen.",
      },
      { day: "Day 2", activities: ["museum", "park"], notes: "The New Children's Museum is best before lunch." },
    ],
  };
  const candidates = [{ canonical_name: "Camp Bow Wow" }];
  const [day1, day2] = scheduleItinerary(plan, {}, "2027-03-15", { cachedAttractions: candidates });
  assert.equal(day1.notes, "Start early at Cabrillo for the tide pools. Pack sunscreen.");
  assert.equal(day2.notes, "The New Children's Museum is best before lunch.");
  const [boarding] = scheduleItinerary({ ...plan, dailyItinerary: [{ ...plan.dailyItinerary[0], notes: "Camp Bow Wow can board the dog." }] }, {}, "2027-03-15", { cachedAttractions: candidates });
  assert.equal(boarding.notes, "");
});
