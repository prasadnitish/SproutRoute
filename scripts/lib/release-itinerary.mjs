import assert from 'node:assert/strict';

export const cases = [
  {
    name: 'seattle-vancouver',
    prompt: 'Two adults by train, June 12 to June 15, 2027 inclusive. Spend June 12 and 13 in Seattle, Washington, USA, then June 14 and 15 in Vancouver, British Columbia, Canada. We like public gardens and waterfront walks. Keep this stop order.',
    start: '2027-06-12',
    cities: [['Seattle', 'US'], ['Seattle', 'US'], ['Vancouver', 'CA'], ['Vancouver', 'CA']],
  },
  {
    name: 'paris-brussels-amsterdam',
    prompt: 'Two adults traveling by train, September 6 through September 9, 2027 inclusive. September 6 in Paris, France; September 7 in Brussels, Belgium; September 8 and 9 in Amsterdam, Netherlands. Keep this exact order and day allocation. We enjoy art museums and historic neighborhoods.',
    start: '2027-09-06',
    cities: [['Paris', 'FR'], ['Brussels', 'BE'], ['Amsterdam', 'NL'], ['Amsterdam', 'NL']],
  },
  {
    name: 'kyoto',
    prompt: 'Two adults staying only in Kyoto, Japan for three days, October 4 through October 6, 2027 inclusive. Plan temples, gardens and traditional neighborhoods, with activities for each day.',
    start: '2027-10-04',
    cities: [['Kyoto', 'JP'], ['Kyoto', 'JP'], ['Kyoto', 'JP']],
  },
];

const venueRules = [
  [/^atomium$/, [600, 1080], 1050],
  [/^rijksmuseum$/, [540, 1020]],
  [/^(?:belgian comic strip center|comic art museum)$/, [600, 1080], 1020, true],
  [/^(?:het scheepvaartmuseum|national maritime museum)$/, [600, 1020]],
  [/^marche (?:couvert )?des enfants rouges$/, [510, 1230], null, true, [510, 1020]],
  [/^kinkaku-ji$|^golden pavilion$/, [540, 1020]],
];

function clock(value) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value?.trim() || '');
  assert.ok(match && +match[1] >= 1 && +match[1] <= 12 && +match[2] < 60, `Invalid activity time: ${value}`);
  return (+match[1] % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + +match[2];
}

function cityName(value) {
  const name = String(value || '').split(',')[0].trim().toLowerCase();
  return name === '京都市' ? 'kyoto' : name;
}

function verifyVisit(item, date, testCase) {
  const name = item.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s*\([^)]*\)\s*$/, '').toLowerCase();
  const start = clock(item.scheduledStart);
  const end = clock(item.scheduledEnd);
  assert.ok(end > start, `${date}: ${item.name} ends before it starts`);
  if (item.openingHours) {
    const [open, close] = item.openingHours.split(/\s+-\s+/).map(clock);
    assert.ok(start >= open && end <= close, `${date}: ${item.name} exceeds the plan's published hours`);
  }
  const rule = venueRules.find(([pattern]) => pattern.test(name));
  if (rule) {
    const [, regularHours, lastEntry, closedMonday, sundayHours] = rule;
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const [open, close] = (weekday === 0 && sundayHours) || regularHours;
    assert.ok(!(weekday === 1 && closedMonday) && start >= open && end <= close && start <= (lastEntry ?? close),
      `${date}: ${item.name} is outside independently checked operating or admission hours`);
  }
  if (testCase.name === 'kyoto') {
    assert.doesNotMatch(name, /nintendo museum|hozuga?wa river|hozu river (?:boat|cruise)|byodo-?in|\buji\b|kameoka/i,
      `${date}: ${item.name} is outside Kyoto city`);
  }
}

export function assertItinerary(testCase, snapshot) {
  const { trip, routePlan, scheduledItinerary: days } = snapshot;
  const orderedCities = testCase.cities.filter(([city], index, all) => index === 0 || city !== all[index - 1][0]);
  assert.equal(trip?.startDate, testCase.start, 'Trip start date changed');
  const dates = testCase.cities.map((_, index) => new Date(Date.parse(testCase.start) + index * 86400000).toISOString().slice(0, 10));
  assert.equal(trip?.endDate, dates.at(-1), 'Trip end date changed');
  assert.deepEqual(days?.map(day => day.date), dates, 'Scheduled calendar dates changed');
  const stops = routePlan?.stops || [];
  if (orderedCities.length > 1) {
    assert.deepEqual(stops.map(stop => [cityName(stop.name), stop.countryCode]),
      orderedCities.map(([city, country]) => [city.toLowerCase(), country]), 'Wrong route order or country');
    assert.deepEqual(routePlan.transitLegs?.map(leg => [leg.fromStopId, leg.toStopId, leg.mode]),
      stops.slice(1).map((stop, index) => [stops[index].id, stop.id, 'train']), 'Wrong rail legs');
  } else {
    assert.equal(stops.length, 0, 'City-only trip became a multi-stop route');
  }
  days.forEach((day, index) => {
    const date = dates[index];
    const stop = stops.length ? stops.find(entry => entry.id === day.stopId) : trip;
    const [city, country] = testCase.cities[index];
    assert.equal(cityName(stop?.name || stop?.destination), city.toLowerCase(), `${date}: wrong city`);
    assert.equal(stop?.countryCode, country, `${date}: wrong country`);
    if (stops.length) {
      assert.equal(day.routeDay, index + 1, `${date}: wrong route day`);
      assert.equal(day.routeDate, date, `${date}: wrong route calendar date`);
    }
    const visits = day.scheduled.filter(item => !item.isMeal && item.status !== 'closed');
    assert.ok(visits.length, `${date}: no visit scheduled`);
    visits.forEach(visit => verifyVisit(visit, date, testCase));
    const inbound = date === stop?.arrivalDate && routePlan?.transitLegs.find(leg => leg.toStopId === stop.id);
    if (inbound) {
      assert.ok(Number.isFinite(inbound.estimatedHours) && inbound.estimatedHours > 0, `${date}: missing rail estimate`);
      assert.ok(clock(visits[0].scheduledStart) >= 540 + Math.round(inbound.estimatedHours * 60),
        `${date}: sightseeing overlaps the rail transfer`);
    }
  });
}

export function assertRepeat(first, repeat, requests) {
  assert.equal(repeat._accountTripId, first._accountTripId, 'Repeat created a different trip');
  assert.deepEqual(repeat.scheduledItinerary, first.scheduledItinerary, 'Repeat changed the scheduled itinerary');
  assert.deepEqual(repeat.routePlan, first.routePlan, 'Repeat changed the confirmed route');
  assert.deepEqual(requests, [], 'Repeat sent planning requests');
}
