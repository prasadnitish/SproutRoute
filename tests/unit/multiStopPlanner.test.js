import test from "node:test";
import assert from "node:assert/strict";
import { planRouteStops } from "../../src/backend/services/multiStopPlanner.js";

test("planRouteStops geocodes and plans each stop independently", async () => {
  const calls = [];
  const routePlan = {
    tripShape: "multi_stop",
    totalDays: 5,
    stops: [
      { id: "amsterdam", name: "Amsterdam", displayName: "Amsterdam", arrivalDate: "2026-06-01", departureDate: "2026-06-03", nights: 2, dayStart: 1, dayEnd: 2, role: "must_visit" },
      { id: "berlin", name: "Berlin", displayName: "Berlin", arrivalDate: "2026-06-03", departureDate: "2026-06-05", nights: 2, dayStart: 3, dayEnd: 4, role: "must_visit" },
    ],
    transitLegs: [],
    warnings: [],
  };

  const events = [];
  const result = await planRouteStops({
    routePlan,
    baseTrip: {
      activities: ["international"],
      children: [],
      pets: [],
      foodPreferences: null,
      plannerSummary: "likes trains",
    },
    geocodeLocationFn: async (name) => {
      calls.push(["geocode", name]);
      return { lat: name === "Amsterdam" ? 52.37 : 52.52, lon: name === "Amsterdam" ? 4.9 : 13.4, displayName: `${name}, Test`, countryCode: name === "Amsterdam" ? "NL" : "DE" };
    },
    getWeatherForecastFn: async (lat, lon, countryCode, startDate, endDate) => {
      calls.push(["weather", countryCode, startDate, endDate]);
      return { summary: `${countryCode} weather`, forecast: [{ date: startDate, high: 70, condition: "Clear" }] };
    },
    generateTripPlanChunkedFn: async (tripInput, weather, onChunk) => {
      calls.push(["plan", tripInput.destination, weather.summary]);
      const plan = {
        overview: `Plan for ${tripInput.destination}`,
        suggestedActivities: [{ id: `${tripInput.destination}-museum`, name: `${tripInput.destination} Museum`, category: "museum" }],
        dailyItinerary: [{ day: "Day 1", activities: [`${tripInput.destination}-museum`], notes: "" }],
        tips: [`Tip for ${tripInput.destination}`],
      };
      onChunk(plan, { chunk: 1, totalChunks: 1, dayOffset: tripInput.dayOffset || 0 });
      return plan;
    },
    scheduleItineraryFn: (plan) => plan.dailyItinerary.map((day) => ({ ...day, scheduled: [] })),
    onEvent: (event, payload) => events.push([event, payload]),
  });

  assert.deepEqual(calls.filter(([kind]) => kind === "geocode").map(([, name]) => name), ["Amsterdam", "Berlin"]);
  for (const stop of routePlan.stops) assert.deepEqual(events.filter(([,payload])=>payload.stop.id===stop.id).map(([event])=>event), ["stop-weather", "stop-itinerary"]);
  assert.equal(result.stopWeather.amsterdam.summary, "NL weather");
  assert.equal(result.stopItineraries.berlin.overview, "Plan for Berlin");
  assert.equal(result.tripPlan.dailyItinerary.length, 2);
  assert.equal(result.tripPlan.tips.length, 2);
});

test("planRouteStops plans one city at a time without overlapping departure days", async () => {
  const planInputs = [];
  const routePlan = {
    tripShape: "country_tour",
    totalDays: 8,
    stops: [
      { id: "tokyo", name: "Tokyo", displayName: "Tokyo", arrivalDate: "2026-11-01", departureDate: "2026-11-03", nights: 2, dayStart: 1, dayEnd: 2, role: "suggested" },
      { id: "kyoto", name: "Kyoto", displayName: "Kyoto", arrivalDate: "2026-11-03", departureDate: "2026-11-05", nights: 2, dayStart: 3, dayEnd: 4, role: "suggested" },
      { id: "osaka", name: "Osaka", displayName: "Osaka", arrivalDate: "2026-11-05", departureDate: "2026-11-07", nights: 2, dayStart: 5, dayEnd: 6, role: "suggested" },
      { id: "hakone", name: "Hakone", displayName: "Hakone", arrivalDate: "2026-11-07", departureDate: "2026-11-08", nights: 1, dayStart: 7, dayEnd: 8, role: "suggested" },
    ],
    transitLegs: [],
    warnings: [],
  };

  const result = await planRouteStops({
    routePlan,
    baseTrip: {
      activities: ["international"],
      children: [],
      pets: [],
      foodPreferences: null,
      plannerSummary: "",
    },
    geocodeLocationFn: async (name) => ({ lat: 35, lon: 139, displayName: `${name}, Japan`, countryCode: "JP" }),
    getWeatherForecastFn: async (lat, lon, countryCode, startDate, endDate) => ({ summary: `${startDate} to ${endDate}`, forecast: [{ date: startDate, high: 70, condition: "Clear" }] }),
    generateTripPlanChunkedFn: async (tripInput, weather, onChunk) => {
      planInputs.push({ destination: tripInput.destination, startDate: tripInput.startDate, endDate: tripInput.endDate, routeStop: tripInput.routeStop });
      const plan = {
        overview: `Plan for ${tripInput.destination}`,
        suggestedActivities: [
          { id: `${tripInput.destination}-a`, name: `${tripInput.destination} only activity`, category: "city", duration: "2 hours" },
        ],
        dailyItinerary: [
          { day: "Day 1", activities: [`${tripInput.destination}-a`], notes: "" },
          { day: "Day 2", activities: [`${tripInput.destination}-a`], notes: "" },
          { day: "Day 3", activities: [`${tripInput.destination}-a`], notes: "should be trimmed for non-overlap" },
        ],
        tips: [`Tip for ${tripInput.destination}`],
      };
      onChunk(plan, { chunk: 1, totalChunks: 1, dayOffset: 0 });
      return plan;
    },
    scheduleItineraryFn: (plan) => plan.dailyItinerary.map((day) => ({ ...day, scheduled: [] })),
  });

  assert.deepEqual(
    planInputs.map((input) => [input.destination, input.startDate, input.endDate]),
    [
      ["Tokyo", "2026-11-01", "2026-11-02"],
      ["Kyoto", "2026-11-03", "2026-11-04"],
      ["Osaka", "2026-11-05", "2026-11-06"],
      ["Hakone", "2026-11-07", "2026-11-08"],
    ],
  );
  assert.deepEqual(
    result.tripPlan.dailyItinerary.map((day) => day.day),
    [
      "Day 1: Tokyo",
      "Day 2: Tokyo",
      "Day 3: Kyoto",
      "Day 4: Kyoto",
      "Day 5: Osaka",
      "Day 6: Osaka",
      "Day 7: Hakone",
      "Day 8: Hakone",
    ],
  );
  assert.equal(result.tripPlan.dailyItinerary.length, routePlan.totalDays);
  assert.ok(planInputs.every((input) => input.routeStop?.name === input.destination));
});

test("planRouteStops passes prefetched attraction candidates to the matching stop", async () => {
  const cachedByStopId = {
    tokyo: [{ canonical_name: "Tokyo Disneyland", category: "theme_park" }],
    kyoto: [{ canonical_name: "Fushimi Inari", category: "culture" }],
  };
  const seen = {};
  const routePlan = {
    tripShape: "country_tour",
    totalDays: 4,
    stops: [
      { id: "tokyo", name: "Tokyo", arrivalDate: "2026-11-01", departureDate: "2026-11-03", nights: 2, dayStart: 1, dayEnd: 2, role: "suggested" },
      { id: "kyoto", name: "Kyoto", arrivalDate: "2026-11-03", departureDate: "2026-11-04", nights: 1, dayStart: 3, dayEnd: 4, role: "suggested" },
    ],
    transitLegs: [],
    warnings: [],
  };

  await planRouteStops({
    routePlan,
    baseTrip: {
      activities: ["international"],
      children: [],
      pets: [],
      cachedAttractionsByStopId: cachedByStopId,
    },
    geocodeLocationFn: async (name) => ({ lat: 35, lon: 139, displayName: `${name}, Japan`, countryCode: "JP" }),
    getWeatherForecastFn: async () => ({ summary: "Clear", forecast: [] }),
    generateTripPlanChunkedFn: async (tripInput) => {
      seen[tripInput.routeStop.id] = tripInput.cachedAttractions;
      return {
        overview: tripInput.destination,
        suggestedActivities: [],
        dailyItinerary: [{ day: "Day 1", activities: [], notes: "" }],
        tips: [],
      };
    },
    scheduleItineraryFn: (plan) => plan.dailyItinerary,
  });

  assert.deepEqual(seen.tokyo, cachedByStopId.tokyo);
  assert.deepEqual(seen.kyoto, cachedByStopId.kyoto);
});

test("planRouteStops loads verified places for a stop the client did not prefetch", async () => {
  // Without these the model invents activity names with no coordinates, and the map has nothing to pin.
  const seen = {};
  const loaded = [];
  const routePlan = {
    tripShape: "multi_stop",
    totalDays: 4,
    stops: [
      { id: "orlando", name: "Orlando, FL", arrivalDate: "2026-12-15", departureDate: "2026-12-17", nights: 2, dayStart: 1, dayEnd: 2, role: "must_visit" },
      { id: "miami", name: "Miami, FL", arrivalDate: "2026-12-17", departureDate: "2026-12-18", nights: 1, dayStart: 3, dayEnd: 4, role: "must_visit" },
    ],
    transitLegs: [],
    warnings: [],
  };
  const prefetched = { miami: [{ canonical_name: "Zoo Miami", lat: 25.6, lon: -80.4 }] };

  await planRouteStops({
    routePlan,
    baseTrip: { activities: [], children: [{ age: 6 }], pets: [], cachedAttractionsByStopId: prefetched },
    geocodeLocationFn: async (name) => ({ lat: name.startsWith("Orlando") ? 28.5 : 25.8, lon: -81, countryCode: "US" }),
    getWeatherForecastFn: async () => ({ summary: "Clear", forecast: [] }),
    loadStopAttractionsFn: async ({ stop, coords }) => {
      loaded.push([stop.id, coords.lat]);
      if (stop.id === "orlando") return [{ canonical_name: "Magic Kingdom Park", lat: 28.41, lon: -81.58 }];
      throw new Error("should not load a prefetched stop");
    },
    generateTripPlanChunkedFn: async (tripInput) => {
      seen[tripInput.routeStop.id] = tripInput.cachedAttractions.map((row) => row.canonical_name);
      return { overview: "", suggestedActivities: [], dailyItinerary: [{ day: "Day 1", activities: [], notes: "" }], tips: [] };
    },
    scheduleItineraryFn: (plan) => plan.dailyItinerary,
  });

  assert.deepEqual(loaded, [["orlando", 28.5]]);
  assert.deepEqual(seen.orlando, ["Magic Kingdom Park"]);
  assert.deepEqual(seen.miami, ["Zoo Miami"]);
});

test("planRouteStops still plans a stop when loading its places fails", async () => {
  const routePlan = {
    tripShape: "multi_stop", totalDays: 2, transitLegs: [], warnings: [],
    stops: [{ id: "orlando", name: "Orlando, FL", arrivalDate: "2026-12-15", departureDate: "2026-12-16", nights: 1, dayStart: 1, dayEnd: 2, role: "must_visit" }],
  };
  let planned = 0;
  await planRouteStops({
    routePlan,
    baseTrip: { activities: [], children: [], pets: [] },
    geocodeLocationFn: async () => ({ lat: 28.5, lon: -81, countryCode: "US" }),
    getWeatherForecastFn: async () => ({ summary: "Clear", forecast: [] }),
    loadStopAttractionsFn: async () => { throw new Error("database down"); },
    generateTripPlanChunkedFn: async (tripInput) => {
      planned += 1;
      assert.deepEqual(tripInput.cachedAttractions, []);
      return { overview: "", suggestedActivities: [], dailyItinerary: [{ day: "Day 1", activities: [], notes: "" }], tips: [] };
    },
    scheduleItineraryFn: (plan) => plan.dailyItinerary,
  });
  assert.equal(planned, 1);
});

test("planRouteStops passes route context into stop schedulers", async () => {
  const schedulerOptions = [];
  const routePlan = {
    tripShape: "country_tour",
    totalDays: 4,
    stops: [
      { id: "tokyo", name: "Tokyo", arrivalDate: "2026-11-01", departureDate: "2026-11-03", nights: 2, dayStart: 1, dayEnd: 2, role: "suggested" },
      { id: "kyoto", name: "Kyoto", arrivalDate: "2026-11-03", departureDate: "2026-11-04", nights: 1, dayStart: 3, dayEnd: 4, role: "suggested" },
    ],
    transitLegs: [],
    warnings: [],
  };

  await planRouteStops({
    routePlan,
    baseTrip: {
      activities: ["international"],
      children: [{ age: 5 }],
      pets: [],
    },
    geocodeLocationFn: async (name) => ({ lat: 35, lon: 139, displayName: `${name}, Japan`, countryCode: "JP" }),
    getWeatherForecastFn: async () => ({ summary: "Clear", forecast: [] }),
    generateTripPlanChunkedFn: async (tripInput, weather, onChunk) => {
      const plan = {
        overview: tripInput.destination,
        suggestedActivities: [{ id: "a1", name: `${tripInput.destination} Museum`, category: "museums", duration: "2 hours" }],
        dailyItinerary: [{ day: "Day 1", activities: ["a1"], notes: "" }],
        tips: [],
      };
      onChunk(plan, { chunk: 1, totalChunks: 1, dayOffset: 0 });
      return plan;
    },
    scheduleItineraryFn: (plan, enrichedMap, startDate, options) => {
      schedulerOptions.push(options);
      return plan.dailyItinerary;
    },
  });

  assert.ok(schedulerOptions.length >= 2);
  assert.ok(schedulerOptions.every((options) => options.hasChildren === true));
  assert.ok(schedulerOptions.every((options) => options.routePlan?.stops?.length === 2));
  assert.deepEqual(schedulerOptions.map((options) => options.routeStop.name).sort(), ["Kyoto", "Kyoto", "Tokyo", "Tokyo"]);
});

test('route planning overlaps at most two stops and merges in route order',async()=>{
 let active=0,peak=0;const started=[];let releaseFirst;
 const gate=new Promise(resolve=>{releaseFirst=resolve});
 const stops=['A','B','C'].map((name,i)=>({id:name,name,arrivalDate:`2026-12-0${i+1}`,dayStart:i+1,dayEnd:i+1}));
 const result=await planRouteStops({routePlan:{stops},baseTrip:{},geocodeLocationFn:async()=>({lat:35,lon:139,countryCode:'JP'}),getWeatherForecastFn:async()=>({forecast:[]}),scheduleItineraryFn:()=>[],generateTripPlanChunkedFn:async(trip)=>{
 active++;peak=Math.max(peak,active);started.push(trip.destination);
 if(trip.destination==='A')await Promise.race([gate,new Promise((_,reject)=>setTimeout(()=>reject(new Error('stops remained serial')),100))]);
 if(trip.destination==='B')releaseFirst();
 active--;
 return {suggestedActivities:[],dailyItinerary:[{activities:[]}],tips:[]};
 }});
 assert.equal(peak,2);
 assert.deepEqual(result.tripPlan.dailyItinerary.map(d=>d.stopId),['A','B','C']);
});
test('streamed city chunks namespace shared activity IDs',async()=>{
 const emitted=[];
 await planRouteStops({routePlan:{stops:['Tokyo','Kyoto'].map((name,i)=>({id:name,name,arrivalDate:'2026-12-01',dayStart:i+1,dayEnd:i+1}))},baseTrip:{},geocodeLocationFn:async()=>({lat:35,lon:139}),getWeatherForecastFn:async()=>({forecast:[]}),scheduleItineraryFn:()=>[],onEvent:(type,payload)=>{if(type==='stop-itinerary')emitted.push(payload)},generateTripPlanChunkedFn:async(t,w,emit)=>{const p={suggestedActivities:[{id:'a1',name:t.destination}],dailyItinerary:[{activities:['a1']}],tips:[]};emit(p,{});return p}});
 const ids=emitted.flatMap(e=>e.tripPlan.suggestedActivities.map(a=>a.id));assert.equal(new Set(ids).size,2);
 for(const e of emitted)assert.equal(e.tripPlan.dailyItinerary[0].activities[0],e.tripPlan.suggestedActivities[0].id);
});
test('geocodes the city instead of an AI annotation in its route label',async()=>{
 let query;
 await planRouteStops({routePlan:{stops:[{id:'hakone',name:'Hakone (Hot Springs)',arrivalDate:'2026-12-01',dayStart:1,dayEnd:1}]},baseTrip:{},geocodeLocationFn:async q=>{query=q;return{lat:35,lon:139}},getWeatherForecastFn:async()=>({forecast:[]}),scheduleItineraryFn:()=>[],generateTripPlanChunkedFn:async()=>({suggestedActivities:[],dailyItinerary:[],tips:[]})});
 assert.equal(query,'Hakone');
});

test('route-stop batches pass cancellation and schedule each batch from its actual date',async()=>{
  const controller=new AbortController();const dates=[];let providerSignal;
  await planRouteStops({
    routePlan:{stops:[{id:'orlando',name:'Orlando',arrivalDate:'2026-12-20',departureDate:'2026-12-24',dayStart:1,dayEnd:4}]},
    baseTrip:{},signal:controller.signal,
    geocodeLocationFn:async()=>({lat:28.5,lon:-81.4,countryCode:'US'}),
    getWeatherForecastFn:async()=>({forecast:[]}),
    scheduleItineraryFn:(_plan,_map,start)=>{dates.push(start);return[]},
    generateTripPlanChunkedFn:async(_trip,_weather,emit,deps)=>{
      providerSignal=deps.signal;
      const plan={suggestedActivities:[],dailyItinerary:[],tips:[]};
      emit(plan,{chunk:1,totalChunks:2,dayOffset:0});
      emit(plan,{chunk:2,totalChunks:2,dayOffset:3});
      return plan;
    },
  });
  assert.equal(providerSignal,controller.signal);
  assert.deepEqual(dates.slice(0,2),['2026-12-20','2026-12-23']);
});

test("planRouteStops schedules each stop around that stop's own center", async () => {
  const centers = [];
  const routePlan = {
    tripShape: "multi_stop",
    totalDays: 2,
    stops: [
      { id: "amsterdam", name: "Amsterdam", displayName: "Amsterdam", arrivalDate: "2026-06-01", departureDate: "2026-06-02", nights: 1, dayStart: 1, dayEnd: 1, role: "must_visit" },
      { id: "berlin", name: "Berlin", displayName: "Berlin", arrivalDate: "2026-06-02", departureDate: "2026-06-03", nights: 1, dayStart: 2, dayEnd: 2, role: "must_visit" },
    ],
    transitLegs: [],
    warnings: [],
  };

  await planRouteStops({
    routePlan,
    baseTrip: { activities: [], children: [{ age: 3 }], pets: [], foodPreferences: null },
    geocodeLocationFn: async (name) => ({ lat: name === "Amsterdam" ? 52.37 : 52.52, lon: name === "Amsterdam" ? 4.9 : 13.4, countryCode: name === "Amsterdam" ? "NL" : "DE" }),
    getWeatherForecastFn: async () => ({ summary: "", forecast: [] }),
    generateTripPlanChunkedFn: async (tripInput, weather, onChunk) => {
      const plan = { suggestedActivities: [], dailyItinerary: [{ day: "Day 1", activities: [], notes: "" }], tips: [] };
      onChunk(plan, { chunk: 1, totalChunks: 1, dayOffset: 0 });
      return plan;
    },
    scheduleItineraryFn: (plan, enriched, startDate, options) => {
      centers.push([options.routeStop.id, options.center?.lat, options.center?.lon]);
      return plan.dailyItinerary.map((day) => ({ ...day, scheduled: [] }));
    },
    onEvent: () => {},
  });

  assert.ok(centers.length >= 2);
  for (const [id, lat, lon] of centers) {
    assert.deepEqual([lat, lon], id === "amsterdam" ? [52.37, 4.9] : [52.52, 13.4]);
  }
});
