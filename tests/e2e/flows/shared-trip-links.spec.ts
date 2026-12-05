import { test, expect } from '@playwright/test';
import { mockAllApis, goToResults } from '../fixtures/mock-api';
import { MOCK_TRIP_PLAN } from '../fixtures/trip-data';

const token = 'a'.repeat(43);
const ownerToken = 'b'.repeat(43);
const createdAt = new Date().toISOString();
const expiresAt = new Date(Date.parse(createdAt) + 7 * 24 * 60 * 60 * 1000).toISOString();
const snapshot = { schemaVersion: 1, tripData: { ...MOCK_TRIP_PLAN, parsed: { destination: 'Maui, Hawaii', startDate: '2026-04-12', endDate: '2026-04-19' } } };

test('creating a link shows public-access disclosure and expiry', async ({ page }) => {
  await mockAllApis(page);
  await page.route('**/api/v1/trip/shares', async route => {
    const request = route.request();
    const body = request.postDataJSON();
    expect(body.tripData.parsed.childrenAges).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('rawInput');
    expect(JSON.stringify(body)).not.toContain('savedProfile');
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ token, ownerToken, createdAt, expiresAt }) });
  });
  await goToResults(page);
  await page.getByRole('button', { name: 'Share trip summary' }).click();
  await expect(page.getByText(/Public link: anyone with the link/)).toBeVisible();
  await expect(page.getByText(/original prompt and imported profile are not shared/)).toBeVisible();
  await page.getByRole('button', { name: 'Create trip link' }).click();
  await expect(page.getByLabel('Trip link', { exact: true })).toHaveValue(new RegExp(`/s#${token}$`));
  await expect(page.getByText(/^Expires /)).toContainText(new Date(expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
  await expect(page.getByRole('button', { name: 'Stop sharing' })).toBeVisible();
});

test('shared URL renders the same itinerary with zero generation or enrichment requests', async ({ page }) => {
  const unexpected: string[] = [];
  page.on('request', request => {
    if (/parse-input|trip\/stream|trip\/bundle|places\/enrich|safety\/travel-tips/.test(request.url())) unexpected.push(request.url());
  });
  await page.route('**/api/v1/trip/shares/view', async route => {
    expect(route.request().headers()['x-trip-share-token']).toBe(token);
    expect(route.request().url()).not.toContain(token);
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ snapshot, createdAt, expiresAt }) });
  });
  await page.goto(`/s#${token}`);
  await expect(page.getByRole('heading', { name: 'Maui, Hawaii', level: 2 })).toBeVisible();
  await expect(page.getByText('Road to Hana').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Mon, Apr 13' }).click();
  await expect(page.getByText('Snorkeling at Molokini').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit trip', exact: true })).toHaveCount(0);
  await expect(page.getByText(/original prompt and imported profile are not shared/)).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('shared URL invites viewers to get the app and shows a read-only packing list', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET') writes.push(`${request.method()} ${request.url()}`); });
  const packingList = { categories: [{ name: 'Clothes', items: [{ name: 'Rain jacket', quantity: '2' }, { name: 'Sun hat', quantity: '3' }] }] };
  await page.route('**/api/v1/trip/shares/view', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ snapshot: { ...snapshot, tripData: { ...snapshot.tripData, packingList } }, createdAt, expiresAt }) }));
  await page.goto(`/s#${token}`);
  await expect(page.getByText('Planned with SproutRoute, a free family trip planner for iPhone.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Get it on the App Store' })).toHaveAttribute('href', 'https://apps.apple.com/app/id6759532704');
  await expect(page.getByRole('link', { name: 'Plan your own trip' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('tab', { name: /Safety/ })).toHaveCount(0);
  await page.getByRole('tab', { name: /Pack/ }).click();
  await expect(page.getByText('Rain jacket')).toBeVisible();
  await page.getByRole('checkbox').first().check();
  await expect(page.getByText('1 of 2 items packed')).toBeVisible();
  await expect(page.getByPlaceholder(/Add item to/)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('sproutroute_checked'))).toBeNull();
  expect(writes).toEqual([]);
});

test('shared URL without a packing list keeps the Pack tab hidden', async ({ page }) => {
  await page.route('**/api/v1/trip/shares/view', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ snapshot, createdAt, expiresAt }) }));
  await page.goto(`/s#${token}`);
  await expect(page.getByRole('heading', { name: 'Maui, Hawaii', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Pack/ })).toHaveCount(0);
});

test('an expired shared link shows a clear state without regenerating', async ({ page }) => {
  await page.route('**/api/v1/trip/shares/view', route => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'SHARE_UNAVAILABLE', message: 'This trip link has expired, was stopped, or is unavailable.' }) }));
  await page.goto(`/s#${token}`);
  await expect(page.getByRole('alert')).toContainText('expired');
  await expect(page.getByRole('link', { name: 'Plan your own trip' })).toBeVisible();
});

test('link storage failure preserves summary copying and shows an error', async ({ page }) => {
  await mockAllApis(page);
  await page.route('**/api/v1/trip/shares', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Trip links are temporarily unavailable. You can still copy the summary.' }) }));
  await goToResults(page);
  await page.getByRole('button', { name: 'Share trip summary' }).click();
  await page.getByRole('button', { name: 'Create trip link' }).click();
  await expect(page.getByRole('status')).toContainText('temporarily unavailable');
  await expect(page.getByRole('button', { name: 'Copy summary', exact: true })).toBeEnabled();
});

test('creator can stop a link and its owner credential is not in the shared URL', async ({ page }) => {
  await mockAllApis(page);
  await page.route('**/api/v1/trip/shares', async route => {
    if (route.request().method() === 'DELETE') {
      expect(route.request().headers()['x-trip-share-owner-token']).toBe(ownerToken);
      await route.fulfill({ status: 204 });
    } else await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ token, ownerToken, expiresAt }) });
  });
  await goToResults(page);
  await page.getByRole('button', { name: 'Share trip summary' }).click();
  await page.getByRole('button', { name: 'Create trip link' }).click();
  await expect(page.getByLabel('Trip link', { exact: true })).not.toHaveValue(new RegExp(ownerToken));
  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(page.getByRole('status')).toHaveText('Sharing stopped. The old link no longer opens this trip.');
});

test('a multiweek share stays available until its absolute expiry', async ({ page }) => {
  const now = new Date('2026-12-01T00:00:00Z');
  const days = (count: number) => count * 86400000;
  await page.clock.install({ time: now });
  await page.route('**/trip/shares/view', route => route.fulfill({
    json: { snapshot, expiresAt: new Date(+now + days(31)).toISOString() },
  }));
  await page.goto('/s#' + token);
  const save = page.getByRole('button', { name: 'Save trip' });
  await expect(save).toBeVisible();
  await page.clock.fastForward(days(24));
  await expect(save).toBeVisible();
  await page.clock.fastForward(days(6));
  await expect(save).toBeVisible();
  await page.clock.fastForward(days(1));
  await expect(page.getByRole('alert')).toContainText('expired');
  await expect(save).toBeHidden();
});

test('changing the share fragment clears the prior trip while the new link loads', async ({ page }) => {
  const second = 'c'.repeat(43);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/trip/shares/view', async route => {
    const isSecond = route.request().headers()['x-trip-share-token'] === second;
    if (isSecond) await pending;
    const tripData = isSecond ? { ...snapshot.tripData, trip: { ...snapshot.tripData.trip, destination: 'Seattle' },
      parsed: { ...snapshot.tripData.parsed, destination: 'Seattle' } } : snapshot.tripData;
    await route.fulfill({ json: { snapshot: { ...snapshot, tripData }, expiresAt } });
  });
  await page.goto('/s#' + token);
  await expect(page.getByRole('heading', { name: 'Maui, Hawaii' })).toBeVisible();
  await page.goto('/s#' + second);
  try {
    await expect(page.getByRole('button', { name: 'Save trip' })).toBeHidden();
  } finally { release(); }
  await expect(page.getByRole('heading', { name: 'Seattle' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Maui, Hawaii' })).toBeVisible();
});

test('leaving a pending share request cancels it before opening the next trip', async ({ page }) => {
  const second = 'd'.repeat(43);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/trip/shares/view', async route => {
    const isFirst = route.request().headers()['x-trip-share-token'] === token;
    if (isFirst) await pending;
    await route.fulfill({ json: { snapshot, expiresAt } });
  });
  const started = page.waitForRequest(request => request.headers()['x-trip-share-token'] === token);
  await page.goto('/s#' + token);
  await started;
  const cancelled = page.waitForEvent('requestfailed', request => request.headers()['x-trip-share-token'] === token);
  try {
    await page.goto('/s#' + second);
    await expect(page.getByRole('heading', { name: 'Maui, Hawaii' })).toBeVisible();
    await cancelled;
  } finally { release(); }
});
