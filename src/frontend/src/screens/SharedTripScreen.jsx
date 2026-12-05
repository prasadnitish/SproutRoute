import { lazy, Suspense, useEffect, useState } from 'react';
import ResultsScreen from './ResultsScreen.jsx';
import { getTripShare, revokeTripShare } from '../services/api.js';
import { loadJSON } from '../utils/storage.js';
import { SHARE_PRIVACY_NOTICE, shareOwnerKey, forgetShareOwner, formatShareExpiry, APP_STORE_URL, planYourOwnHref } from '../utils/tripShare.js';

import { shareHandoff } from '../utils/accountTrip.js';
const AccountPanel = lazy(() => import('../components/AccountPanel.jsx'));

function GetTheApp() {
  return <section aria-label="Get SproutRoute" className="sr-secondary mt-3 flex flex-col gap-3 rounded-2xl border border-line bg-botanical-soft p-4 sm:flex-row sm:items-center sm:justify-between">
    <p className="text-sm text-botanical-pressed">Planned with SproutRoute, a free family trip planner for iPhone.</p>
    <a href={APP_STORE_URL} className="inline-flex shrink-0 items-center justify-center rounded-lg bg-botanical px-4 py-2 text-sm font-semibold text-white hover:bg-botanical-pressed">Get it on the App Store</a>
  </section>;
}

export default function SharedTripScreen() {
  const [shared, setShared] = useState(null);
  const [error, setError] = useState('');
  const [stopping, setStopping] = useState(false);
  const {token,mcp} = shareHandoff(window.location.hash) || {};
  const ownerToken = !mcp && loadJSON(shareOwnerKey(token))?.ownerToken;

  useEffect(() => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) { setError('This trip link is invalid or unavailable.'); return; }
    const controller = new AbortController();
    getTripShare(token, { mcp, signal: controller.signal }).then(data => {
      if (data.snapshot?.schemaVersion !== 1 || !data.snapshot?.tripData || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= Date.now()) throw new Error('This trip link has expired or is unavailable.');
      setShared(data);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message || 'This trip link is unavailable.'); });
    return () => controller.abort();
  }, [token,mcp]);

  useEffect(() => {
    if (!shared) return;
    const timer = setTimeout(() => { setShared(null); setError('This trip link has expired.'); }, Math.max(0, Date.parse(shared.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [shared]);

  async function stopSharing() {
    setStopping(true);
    try {
      await revokeTripShare(token, ownerToken);
      forgetShareOwner(token);
      setShared(null);
      setError('Sharing stopped. This link no longer opens the trip.');
    } catch (err) { setError(err.message); }
    finally { setStopping(false); }
  }

  return <div className="min-h-screen bg-canvas font-body">
    <nav className="sr-secondary border-b border-line bg-white px-4 py-3"><div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
      <a href="/" className="font-bold text-botanical">SproutRoute</a>
      <a href={planYourOwnHref()} className="text-sm font-semibold text-botanical underline">Plan your own trip</a>
    </div></nav>
    <main className="mx-auto max-w-5xl">
      <section className="sr-secondary m-4 rounded-xl border border-line bg-golden-soft p-4 text-sm text-golden-ink">
        <p className="font-semibold">{mcp ? "Itinerary from your conversation" : SHARE_PRIVACY_NOTICE}</p>
        {shared && <Suspense fallback={null}><AccountPanel tripData={shared.snapshot.tripData} /></Suspense>}
        {shared && <><p className="mt-2">Saved itinerary · Expires {formatShareExpiry(shared.expiresAt)}</p><p className="mt-1 text-xs">Weather was saved with this trip. Check current conditions before travel.</p></>}
        {ownerToken && shared && <button type="button" onClick={stopSharing} disabled={stopping} className="mt-2 font-semibold underline">Stop sharing</button>}
      </section>
      {error && <p role="alert" className="m-4 rounded-xl border border-line bg-conflict-soft p-4 text-conflict">{error}</p>}
      {!shared && !error && <p role="status" className="p-6 text-ink-secondary">Opening shared itinerary…</p>}
      {shared && <ResultsScreen readOnly belowHeader={<GetTheApp />} tripData={shared.snapshot.tripData} parsedInput={shared.snapshot.tripData.parsed} packingList={shared.snapshot.tripData.packingList || null} progress={{ itinerary: 'done', weather: 'done' }} steps={[]} />}
    </main>
  </div>;
}
