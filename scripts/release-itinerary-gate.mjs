import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { createServer } from 'node:net';
import { chromium } from '@playwright/test';
import { assertItinerary, assertRepeat, cases } from './lib/release-itinerary.mjs';

const planningPaths = new Set([
  '/api/v1/trip/parse-input', '/api/v1/trip/route-attractions', '/api/v1/trip/stream',
  '/api/v1/trip/bundle', '/api/generate', '/api/safety/travel-tips',
]);
const output = data => console.log(JSON.stringify({ gate: 'live-itineraries', ...data }));

async function choosePort() {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

async function startCandidate() {
  await access(new URL('../src/frontend/dist/index.html', import.meta.url));
  const port = await choosePort();
  const origin = `http://127.0.0.1:${port}`;
  process.env.NODE_ENV = 'production';
  process.env.ALLOWED_ORIGINS = origin;
  process.env.TRACING_ENABLED = 'false';
  const { createApp, validateEnvironmentVariables } = await import('../src/backend/server.js');
  const { createHumanCheck, readHumanCheckConfig } = await import('../src/backend/services/humanCheck.js');
  const { createCostControl, readCostControlConfig } = await import('../src/backend/middleware/costControl.js');
  const { createMemoryUsage } = await import('../src/backend/services/usageStore.js');
  const { createAttractionMemoryService } = await import('../src/backend/services/attractionMemory.js');
  const { aiProvider } = validateEnvironmentVariables({ exitOnFailure: false });
  assert.ok(aiProvider && !['disabled', 'mock'].includes(aiProvider), 'Release gate requires real planner credentials');
  // Only this loopback instance uses an in-memory quota and no Turnstile. Provider calls remain real.
  const humanCheck = createHumanCheck({ config: readHumanCheckConfig({ NODE_ENV: 'production' }) });
  const memoryUsage = createMemoryUsage();
  const costControl = createCostControl({
    humanCheck,
    store: { ...memoryUsage, purge: async cutoff => memoryUsage.purge(cutoff) },
    config: readCostControlConfig({}),
    alerts: null,
  });
  const { getPlanningCandidates } = createAttractionMemoryService({
    fillCity: async () => ({ status: 'skipped', reason: 'read-only release gate' }),
  });
  const app = createApp({ humanCheck, costControl, attractionMemoryService: { getPlanningCandidates } });
  const server = app.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, origin };
}

async function submit(page, prompt) {
  await page.getByRole('textbox', { name: 'Describe your family trip' }).fill(prompt);
  await page.getByRole('button', { name: 'Plan it', exact: true }).click();
  const consent = page.getByRole('button', { name: 'Agree and continue' });
  if (await consent.isVisible()) await consent.click();
}

async function runCase(browser, origin, testCase) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const requests = [];
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (planningPaths.has(path)) requests.push(path);
  });
  try {
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    const skip = page.getByRole('button', { name: 'Skip intro' });
    if (await skip.isVisible()) await skip.click();
    const start = performance.now();
    await submit(page, testCase.prompt);
    const review = page.getByRole('form', { name: 'Review route' });
    const safety = page.getByRole('tab', { name: /Safety/ });
    const error = page.getByText('Something went wrong', { exact: true });
    await review.or(safety).or(error).first().waitFor({ timeout: 45000 });
    if (await error.isVisible()) throw new Error((await page.locator('main').innerText()).slice(0, 500));
    assert.equal(await review.isVisible(), testCase.name !== 'kyoto', 'Unexpected route confirmation step');
    if (await review.isVisible()) await review.getByRole('button', { name: 'Continue', exact: true }).click();
    await safety.waitFor({ timeout: 45000 });
    const first = await readCompletedTrip(page);
    const firstMs = Math.round(performance.now() - start);
    assertItinerary(testCase, first);
    for (const day of first.scheduledItinerary) {
      const label = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
        .format(new Date(`${day.date}T12:00:00Z`));
      const tab = page.getByRole('tab', { name: label, exact: true });
      await tab.click();
      await page.getByRole('tabpanel', { name: label, exact: true })
        .getByRole('button', { name: /View details for/ }).first().waitFor();
    }
    assert.equal(requests.filter(path => path === '/api/v1/trip/parse-input').length, 1, 'Fresh run did not use the real parser once');
    assert.equal(requests.filter(path => path === '/api/v1/trip/stream').length, 1, 'Fresh run did not stream a real itinerary once');
    assert.ok(!requests.includes('/api/v1/trip/bundle'), 'Stream fell back to the bundle planner');
    await page.getByRole('button', { name: 'Back to input' }).click();
    requests.length = 0;
    const repeatAt = performance.now();
    await submit(page, testCase.prompt);
    await review.or(safety).or(error).first().waitFor({ timeout: 12000 });
    assert.ok(await safety.isVisible(), 'Repeat did not reopen the completed itinerary');
    const repeat = await readCompletedTrip(page);
    assertRepeat(first, repeat, requests);
    output({ case: testCase.name, status: 'pass', firstMs, repeatMs: Math.round(performance.now() - repeatAt) });
  } catch (error) {
    throw new Error(`${testCase.name}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}

async function readCompletedTrip(page) {
  const stored = await page.waitForFunction(() => {
    const data = JSON.parse(localStorage.getItem('sproutroute_trip') || 'null')?.value;
    if (!data?._complete || !data._accountTripId || data._accountTripId !== history.state?.tripId || !data.packingList) return null;
    const stops = data.routePlan?.stops || [];
    if (stops.length ? !stops.every(stop => data.safetyData?.byStop?.[stop.id]) : !data.safetyData) return null;
    return data;
  }, null, { timeout: 150000 });
  return stored.jsonValue();
}

const { server, origin } = await startCandidate();
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (process.platform === 'linux' ? '/usr/bin/chromium' : undefined) });
  for (const testCase of cases) await runCase(browser, origin, testCase);
  output({ status: 'pass', cases: cases.length });
} catch (error) {
  output({ status: 'fail', error: error.message });
  process.exitCode = 1;
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
