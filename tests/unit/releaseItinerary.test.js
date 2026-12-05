import assert from 'node:assert/strict';
import test from 'node:test';
import { assertItinerary, assertRepeat, cases } from '../../scripts/lib/release-itinerary.mjs';

function europe() {
  const testCase = cases[1];
  const paris = { id: 'p', name: 'Paris, France', countryCode: 'FR', arrivalDate: '2027-09-06' };
  const brussels = { id: 'b', name: 'Brussels', countryCode: 'BE', arrivalDate: '2027-09-07' };
  const amsterdam = { id: 'a', name: 'Amsterdam', countryCode: 'NL', arrivalDate: '2027-09-08' };
  const days = [
    [paris, '2027-09-06', 'Montmartre', '9:00 AM', '10:00 AM'],
    [brussels, '2027-09-07', 'Atomium', '12:30 PM', '2:00 PM'],
    [amsterdam, '2027-09-08', 'Rijksmuseum', '12:30 PM', '2:00 PM'],
    [amsterdam, '2027-09-09', 'Jordaan', '9:00 AM', '10:00 AM'],
  ];
  return [testCase, {
    _accountTripId: 'original',
    trip: { startDate: '2027-09-06', endDate: '2027-09-09' },
    routePlan: {
      stops: [paris, brussels, amsterdam],
      transitLegs: [
        { fromStopId: 'p', toStopId: 'b', mode: 'train', estimatedHours: 3.5 },
        { fromStopId: 'b', toStopId: 'a', mode: 'train', estimatedHours: 3.5 },
      ],
    },
    scheduledItinerary: days.map(([stop, date, name, scheduledStart, scheduledEnd], index) => ({
      date, routeDate: date, routeDay: index + 1, stopId: stop.id,
      scheduled: [{ name, scheduledStart, scheduledEnd }],
    })),
  }];
}

test('release itinerary assertions accept a correct route and exact cached repeat', () => {
  const [testCase, snapshot] = europe();
  assertItinerary(testCase, snapshot);
  assertRepeat(snapshot, structuredClone(snapshot), []);
});

for (const [label, mutate, expected] of [
  ['changed date', s => { s.scheduledItinerary[1].date = '2027-09-08'; }, /calendar dates/],
  ['substituted stop', s => { s.routePlan.stops[0].name = 'San Francisco'; }, /route order/],
  ['wrong day allocation', s => { s.scheduledItinerary[1].stopId = 'p'; }, /wrong city/],
  ['wrong country', s => { s.routePlan.stops[1].countryCode = 'FR'; }, /route order or country/],
  ['flight substitution', s => { s.routePlan.transitLegs[0].mode = 'flight'; }, /rail legs/],
  ['missed opening window', s => { s.scheduledItinerary[1].scheduled[0].scheduledEnd = '6:30 PM'; }, /operating or admission hours/],
  ['last admission', s => { Object.assign(s.scheduledItinerary[1].scheduled[0], { scheduledStart: '5:45 PM', scheduledEnd: '6:00 PM' }); }, /admission hours/],
  ['explicit venue hours', s => { s.scheduledItinerary[0].scheduled[0].openingHours = '10:00 AM - 5:00 PM'; }, /published hours/],
  ['closed market', s => { s.scheduledItinerary[0].scheduled[0].name = 'Marché des Enfants Rouges'; }, /operating or admission hours/],
  ['rail overlap', s => { s.scheduledItinerary[1].scheduled[0].scheduledStart = '12:00 PM'; }, /overlaps the rail transfer/],
  ['missing activities', s => { s.scheduledItinerary[0].scheduled = []; }, /no visit scheduled/],
]) {
  test(`release gate fails on ${label}`, () => {
    const [testCase, snapshot] = europe();
    mutate(snapshot);
    assert.throws(() => assertItinerary(testCase, snapshot), expected);
  });
}

test('release gate fails if a repeat makes any planning request or changes trip identity', () => {
  const [, snapshot] = europe();
  assert.throws(() => assertRepeat(snapshot, snapshot, ['/api/v1/trip/stream']), /planning requests/);
  assert.throws(() => assertRepeat(snapshot, { ...snapshot, _accountTripId: 'new' }, []), /different trip/);
});

for (const excursion of ['Byodo-in', 'Uji matcha tasting', 'Kameoka onsen', 'Hozu River boat ride']) {
  test(`release gate fails on a Kyoto-only plan that includes ${excursion}`, () => {
    const testCase = cases[2];
    const dates = ['2027-10-04', '2027-10-05', '2027-10-06'];
    const snapshot = {
      trip: { destination: 'Kyoto', countryCode: 'JP', startDate: dates[0], endDate: dates[2] },
      routePlan: { stops: [] },
      scheduledItinerary: dates.map((date, index) => ({
        date, scheduled: [{ name: index === 1 ? excursion : 'Gion walk', scheduledStart: '10:00 AM', scheduledEnd: '11:00 AM' }],
      })),
    };
    assert.throws(() => assertItinerary(testCase, snapshot), /outside Kyoto city/);
  });
}
