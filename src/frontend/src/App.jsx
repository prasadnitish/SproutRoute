import { hasAuthStorage, loadLocalTrip, plannerKey } from "./utils/plannerStorage.js";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { useTrip } from "./hooks/useTrip.js";
import { useGeolocation } from "./hooks/useGeolocation.js";
import { usePlacesEnrich } from "./hooks/usePlacesEnrich.js";
import InputScreen from "./screens/InputScreen.jsx";
import GeneratingScreen from "./screens/GeneratingScreen.jsx";
import ResultsScreen from "./screens/ResultsScreen.jsx";
import ProfileImportModal from "./components/ProfileImportModal.jsx";
import ShareTripDialog from "./components/ShareTripDialog.jsx";
import SharedTripScreen from "./screens/SharedTripScreen.jsx";
import { Icon } from "./components/Icon.jsx";
import SproutLogo from "./components/SproutLogo.jsx";
import SplashScreen, { shouldShowSplash } from "./components/SplashScreen.jsx";
import AnalyticsConsent from "./components/AnalyticsConsent.jsx";
import AiConsentSheet from "./components/AiConsentSheet.jsx";
import { hasAiConsent, grantAiConsent, withdrawAiConsent } from "./utils/aiConsent.js";

const AccountPanel = lazy(() => import('./components/AccountPanel.jsx'));
const OAuthConsent = lazy(() => import('./screens/OAuthConsent.jsx'));

function loadSavedProfile(owner) {
  const key = plannerKey("sprout:profile", owner);
  if (!key) return null;
  try {
    const p = localStorage.getItem(key);
    return p ? JSON.parse(p) : null;
  } catch {
    return null;
  }
}

export default function App() {
  if (window.location.pathname === '/oauth/consent') return <Suspense fallback={<p role="status">Loading consent…</p>}><OAuthConsent /></Suspense>;
  return window.location.pathname === '/s' || window.location.pathname === '/s/' ? <SharedTripScreen /> : <PlannerApp />;
}

function PlannerApp() {
  const geo = useGeolocation();
  const geolocation = geo.location;
  const [owner, setOwner] = useState(() => hasAuthStorage() ? undefined : null);
  const [sessionEnded, setSessionEnded] = useState(false);
  const trip = useTrip(owner);
  const onOwnerExit = useCallback(() => {
    trip.goBack({ endSession: true });
    setOwner(undefined);
    setSessionEnded(true);
  }, [trip.goBack]);
  const cachedTrip = useMemo(() => trip.screen === "input" ? loadLocalTrip(owner) : null, [owner, trip.screen]);
  const { enrichedData, enrich } = usePlacesEnrich();
  const [showImport, setShowImport] = useState(false);
  const [profileRevision, setProfileRevision] = useState(0);
  const savedProfile = useMemo(() => loadSavedProfile(owner), [owner, profileRevision]);
  function keepProfile(profile, profileOwner = owner) {
    const key = plannerKey("sprout:profile", profileOwner);
    if (!key) throw new Error("Please wait for your account and try again.");
    localStorage.setItem(key, JSON.stringify(profile));
    setProfileRevision(revision => revision + 1);
  }
  const [showShare, setShowShare] = useState(false);
  const [showSplash, setShowSplash] = useState(() => shouldShowSplash());
  // AI data consent: nothing is sent for planning until the visitor agrees.
  const [aiConsent, setAiConsent] = useState(() => hasAiConsent());
  const [showAiConsent, setShowAiConsent] = useState(false);
  const [pendingSubmit, setPendingSubmit] = useState(null);

  const submitTrip = (arg) => {
    const text = typeof arg === "string" ? arg : arg?.text;
    const profileOverride = typeof arg === "object" ? arg?.savedProfile : null;
    trip.submitTrip(text, geolocation, profileOverride || savedProfile);
  };
  const requestTrip = (arg) => {
    if (aiConsent) return submitTrip(arg);
    setPendingSubmit(() => () => submitTrip(arg));
    setShowAiConsent(true);
  };
  const closeAiConsent = () => {
    setShowAiConsent(false);
    setPendingSubmit(null);
  };

  const goHome = () => {
    if (trip.screen !== "input") trip.goBack();
  };

  if (sessionEnded) return <main role="status">Updating your account…</main>;

  return (
    <div className="min-h-screen bg-[#FCFBF7] font-body text-[#102018]">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      {/* Sticky Nav — Crisp 1px border, zero blur, zero 390px collision */}
      <nav className="sticky top-0 z-30 bg-white border-b border-[#E1E8E2] px-3 sm:px-4 py-2">
        <div className="max-w-5xl mx-auto min-h-11 flex items-center justify-between gap-2">
          {/* Logo — unified tree-route.svg mark matching iOS */}
          <button
            onClick={goHome}
            className="flex items-center gap-2 font-display font-extrabold text-[16px] sm:text-lg cursor-pointer shrink-0 whitespace-nowrap"
            aria-label="SproutRoute home"
          >
            <SproutLogo size={30} className="shrink-0" />
            <span className="sr-brand-word text-[#102018]">Sprout</span>
            <span className="sr-brand-word text-[#0F6B40] -ml-1.5">Route</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Suspense fallback={null}>
              <AccountPanel tripData={trip.screen === 'results' && trip.tripData?._complete
                ? {...trip.tripData,packingList:trip.packingList,safetyData:trip.safetyData,
                  carSeatData:trip.carSeatData,petSafetyData:trip.petSafetyData} : null}
                tripId={trip.tripData?._accountTripId}
                initiallyOpen={window.location.pathname === '/account'}
                onOpenTrip={trip.restoreSavedTrip}
                profile={savedProfile}
                onOwnerChange={setOwner}
                onOwnerExit={onOwnerExit}
                onProfile={keepProfile} />
            </Suspense>
            {/* Explicit back arrow when past the input screen (F9) */}
            {trip.screen === "results" && (
              <button
                onClick={trip.goBack}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#3E5247] hover:text-[#102018] bg-white border border-[#C2D0C5] hover:bg-[#F2F5F1] rounded-lg px-2.5 min-h-[36px] transition whitespace-nowrap"
                aria-label="Back to input"
              >
                Back
              </button>
            )}

            {trip.screen === "results" && trip.tripData?.parsed?.destination && (
              <span className="hidden md:inline-flex items-center gap-1 bg-[#E5FAEE] text-[#0F6B40] border border-[#C2D0C5] rounded-full px-3 py-1 text-xs font-semibold">
                <Icon name="pin" size={12} /> {trip.tripData.parsed.destination}
              </span>
            )}

            {trip.screen === "results" && (
              <button
                onClick={() => setShowShare(true)}
                className="w-9 h-9 inline-flex items-center justify-center bg-[#F2F5F1] hover:bg-[#E5FAEE] border border-[#E1E8E2] rounded-lg text-[#3E5247] hover:text-[#0F6B40] transition shrink-0"
                title="Share trip summary"
                aria-label="Share trip summary"
              >
                <Icon name="share" size={15} />
              </button>
            )}

            {/* Profile — F10: moved to top-right nav */}
            {trip.screen === "input" && (
              <button
                onClick={() => setShowImport(true)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg px-2.5 min-h-[36px] border transition whitespace-nowrap ${
                  savedProfile
                    ? "bg-[#E5FAEE] border-[#C2D0C5] text-[#0F6B40] hover:bg-[#E5FAEE]"
                    : "bg-white border-[#C2D0C5] text-[#3E5247] hover:border-[#0F6B40] hover:text-[#0F6B40]"
                }`}
                aria-label={savedProfile ? "Edit profile" : "Import profile"}
              >
                <Icon name="kids" size={14} />
                <span className="hidden sm:inline">{savedProfile ? "Profile" : "Import profile"}</span>
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Screen Router */}
      <main className="max-w-5xl mx-auto">
        {cachedTrip && <section aria-label="Last trip on this device" className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2">
          <p className="text-sm text-ink">Last trip on this device · <strong>{cachedTrip.trip.destination}</strong></p>
          <button type="button" onClick={trip.resumeTrip} className="min-h-11 rounded-lg border border-line-strong px-3 text-sm font-semibold text-botanical">Resume trip</button>
        </section>}
        {trip.screen === "input" && (
          <InputScreen key={owner || (owner === null ? "guest" : "loading")} owner={owner}
            savedProfile={savedProfile}
            geo={geo}
            onSubmit={requestTrip}
          />
        )}
        {trip.screen === "input" && (
          <footer className="pb-6 text-center text-[12px] text-[#5C6E63]">
            <div className="flex flex-wrap items-center justify-center gap-x-4">
              <button type="button" onClick={() => setShowAiConsent(true)} className="min-h-11 underline underline-offset-2 hover:text-[#102018] cursor-pointer">
                AI data choices
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => setShowSplash(true)} className="min-h-11 underline underline-offset-2 hover:text-[#0F6B40] cursor-pointer">
                Replay intro
              </button>
            </div>
            <a className="inline-flex items-center min-h-11 underline underline-offset-2 hover:text-[#0F6B40]" href="https://usefulmakers.com/">An App by Useful Makers</a>
          </footer>
        )}

        {trip.screen === "generating" && (
          <GeneratingScreen
            parsedInput={trip.parsedInput}
            progress={trip.progress}
            steps={trip.STEPS}
            error={trip.error}
            routePrefetch={trip.routePrefetch}
            onConfirmAges={trip.confirmAges}
            onPickDestination={trip.selectDestination}
            onConfirmRoute={trip.confirmRouteTrip}
            onGoBack={trip.goBack}
          />
        )}

        {trip.screen === "results" && trip.tripData && (
          <ResultsScreen
            tripData={trip.tripData}
            parsedInput={trip.parsedInput}
            packingList={trip.packingList}
            packingError={trip.packingError}
            error={trip.error}
            onRetry={() => trip.confirmRouteTrip()}
            safetyData={trip.safetyData}
            petSafetyData={trip.petSafetyData}
            carSeatData={trip.carSeatData}
            enrichedData={enrichedData}
            enrich={enrich}
            onGoBack={trip.goBack}
            onRetryPacking={trip.retryPacking}
            onEditPlan={trip.editPlan}
            onUndoPlanEdit={trip.undoPlanEdit}
            onResetPlanEdits={trip.resetPlanEdits}
            progress={trip.progress}
            steps={trip.STEPS}
          />
        )}
      </main>

      <ProfileImportModal
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onSaved={keepProfile}
      />
      {trip.screen === "results" && <ShareTripDialog isOpen={showShare} onClose={() => setShowShare(false)} tripData={trip.tripData} packingList={trip.packingList} canCreateLink={trip.progress?.itinerary === 'done' && !trip.error} />}
      <AiConsentSheet
        isOpen={showAiConsent}
        alreadyAgreed={aiConsent}
        onAgree={() => {
          grantAiConsent();
          setAiConsent(true);
          setShowAiConsent(false);
          pendingSubmit?.();
          setPendingSubmit(null);
        }}
        onDecline={closeAiConsent}
        onWithdraw={() => {
          withdrawAiConsent();
          setAiConsent(false);
          closeAiConsent();
        }}
      />
      <AnalyticsConsent />
    </div>
  );
}
