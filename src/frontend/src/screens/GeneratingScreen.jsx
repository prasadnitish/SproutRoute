import { useEffect, useMemo, useState } from "react";
import DestinationPicker from "../components/DestinationPicker";
import { Icon } from "../components/Icon.jsx";
import SproutLogo from "../components/SproutLogo.jsx";
import RouteReviewPanel from "../components/RouteReviewPanel.jsx";
import ChildAgesCard from "../components/ChildAgesCard.jsx";
import { needsAgeConfirmation, showsChildAges } from "../utils/childAges.js";
import { getDestinationPostcards } from "../utils/destinationPhotos.js";

const STEP_META = {
  resolve: { label: "Understanding your trip", icon: "compass" },
  weather: { label: "Checking the weather", icon: "sun" },
  itinerary: { label: "Crafting your itinerary", icon: "calendar" },
  packing: { label: "Building packing list", icon: "bag" },
  safety: { label: "Looking up safety info", icon: "shield" },
};

const WAIT_FACTS = [
  "If rain pops up in the forecast, we swap outdoor play for cozy indoor gems.",
  "Packing list quantities scale automatically to your trip length and forecast.",
  "Car-seat law lookups come from state authorities, not generic checklists.",
  "Bringing a dog? We flag pet-friendly parks, patios, and travel rules.",
  "Every day is paced around kid energy levels — no back-to-back marathon marches.",
];

function BotanicalProgressTrail({ steps, progress }) {
  const order = steps?.length ? steps : ["resolve", "weather", "itinerary", "packing", "safety"];
  const done = order.filter((s) => progress?.[s] === "done").length;
  const pct = Math.max(8, Math.round((done / order.length) * 100));
  const activeStep = order.find((s) => progress?.[s] === "active");

  return (
    <div className="w-full bg-white border border-[#E1E8E2] rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <SproutLogo size={22} className="shrink-0" />
          <span className="text-[12px] font-mono font-bold uppercase tracking-[0.12em] text-[#0F6B40] truncate">
            {activeStep
              ? STEP_META[activeStep]?.label || activeStep
              : done === order.length
                ? "Ready to explore!"
                : "Sprouting your route…"}
          </span>
        </div>
        <span className="text-[12px] font-mono font-bold text-[#7A4A00] bg-[#FFF5D6] border border-[#C2D0C5] rounded-full px-2.5 py-0.5 shrink-0">
          {pct}%
        </span>
      </div>

      {/* Golden-emerald living progress bar */}
      <div className="h-2 rounded-full bg-[#F2F5F1] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{
            width: `${pct}%`,
            backgroundColor: pct === 100 ? "var(--sr-sun-gold)" : "var(--sr-emerald-deep)",
          }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Trip generation progress"
        />
      </div>

      {/* 5 Botanical step pills */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 mt-3">
        {order.map((stepKey) => {
          const status = progress?.[stepKey];
          const meta = STEP_META[stepKey] || { label: stepKey, icon: "sparkle" };
          const isDone = status === "done";
          const isActive = status === "active";
          return (
            <div
              key={stepKey}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 border text-[11px] font-semibold transition-all duration-300 ${
                isDone
                  ? "bg-[#E5FAEE] border-[#C2D0C5] text-[#0F6B40]"
                  : isActive
                    ? "bg-[#FFF5D6] border-[#C2D0C5] text-[#7A4A00]"
                    : "bg-[#FCFBF7] border-[#E1E8E2] text-[#5C6E63]"
              }`}
            >
              <Icon name={isDone ? "check" : meta.icon} size={12} />
              <span className="truncate">{meta.label.split(" ")[0]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Row({ label, value, onEdit }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2 border-b border-[#E1E8E2] last:border-b-0">
      <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#5C6E63] w-16 flex-shrink-0 mt-0.5">
        {label}
      </p>
      <p className="flex-1 text-[13px] font-semibold text-[#102018] leading-snug">{value}</p>
      {onEdit && (
        <button
          onClick={onEdit}
          className="text-[#5C6E63] hover:text-[#0F6B40] transition inline-flex items-center gap-1 text-[12px] cursor-pointer"
          aria-label={`Edit ${label}`}
        >
          <Icon name="pencil" size={12} />
          <span className="hidden sm:inline">Edit</span>
        </button>
      )}
    </div>
  );
}

export default function GeneratingScreen({
  parsedInput,
  progress,
  steps,
  error,
  routePrefetch,
  onConfirmAges,
  onPickDestination,
  onConfirmRoute,
  onGoBack,
}) {
  const postcards = useMemo(() => getDestinationPostcards(parsedInput), [parsedInput]);
  const [cardIdx, setCardIdx] = useState(0);
  const [factIdx, setFactIdx] = useState(0);

  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let id;
    function schedule() {
      window.clearInterval(id);
      if (error || !postcards.length || paused || motion.matches) return;
      id = window.setInterval(() => {
        setCardIdx((prev) => (prev + 1) % postcards.length);
        setFactIdx((prev) => (prev + 1) % WAIT_FACTS.length);
      }, 3200);
    }
    schedule();
    motion.addEventListener("change", schedule);
    return () => {
      window.clearInterval(id);
      motion.removeEventListener("change", schedule);
    };
  }, [postcards.length, paused, error]);

  if (error) return (
    <div className="max-w-md mx-auto px-4 py-6">
      <div
          className="w-full bg-red-50 border border-red-200 rounded-2xl p-4 text-sm text-red-700"
          role="alert"
          aria-live="assertive"
        >
          <p className="font-semibold">Something went wrong</p>
          <p className="mt-1">{error}</p>
          <button
            onClick={onGoBack}
            className="mt-2 text-red-700 hover:text-red-900 font-medium text-xs cursor-pointer inline-flex items-center gap-1"
          >
            Go back and try again
          </button>
        </div>
    </div>
  );

  // The ages question comes first: the server guessed, and the traveler has not answered or skipped.
  if (needsAgeConfirmation(parsedInput) && !parsedInput.carSeatSuppressed) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <ChildAgesCard
          parsedInput={parsedInput}
          onContinue={(ages) => onConfirmAges(ages)}
          onSkip={() => onConfirmAges(null)}
          onBack={onGoBack}
        />
      </div>
    );
  }

  // Destination picker takes over
  if (!parsedInput?.destination && parsedInput?.suggestedDestinations?.length > 0) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <DestinationPicker
          suggestions={parsedInput.suggestedDestinations}
          onPick={onPickDestination}
        />
      </div>
    );
  }

  const peopleLine = parsedInput
    ? `${parsedInput.adults || 2} adult${(parsedInput.adults || 2) !== 1 ? "s" : ""}${
        parsedInput.childrenAges?.length
          ? ` · ${parsedInput.childrenAges.length} kid${parsedInput.childrenAges.length !== 1 ? "s" : ""}${
              showsChildAges(parsedInput) ? ` (age${parsedInput.childrenAges.length !== 1 ? "s" : ""} ${parsedInput.childrenAges.join(" & ")})` : ""
            }`
          : ""
      }${parsedInput.pets?.length ? ` · ${parsedInput.pets.length} pet${parsedInput.pets.length !== 1 ? "s" : ""}` : ""}`
    : null;

  const dateLine = parsedInput?.startDate
    ? `${parsedInput.startDate}${parsedInput.endDate ? ` — ${parsedInput.endDate}` : ""}`
    : null;

  const needsRouteReview =
    parsedInput &&
    ["multi_stop", "country_tour"].includes(parsedInput.tripShape) &&
    progress?.itinerary !== "active" &&
    progress?.itinerary !== "done";

  const activeCard = postcards.length ? postcards[cardIdx % postcards.length] : null;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 md:py-8 flex flex-col gap-5">
      {/* Header + Botanical Trail */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <span className="sr-stamp mb-2">
            <Icon name="sparkle" size={11} />
            Adventure brewing
          </span>
          <h2 className="font-display font-extrabold text-[24px] md:text-[30px] leading-tight tracking-tight text-[#102018]">
            Building your trip plan
            {parsedInput?.destination ? (
              <span className="text-[#0F6B40]"> for {parsedInput.destination}</span>
            ) : null}
          </h2>
        </div>
        <p className="text-[#3E5247] text-[13px]">
          Hand-picking kid &amp; pet-ready stops while we check the forecast.
        </p>
      </header>

      <BotanicalProgressTrail steps={steps} progress={progress} />

      {needsRouteReview ? (
        <RouteReviewPanel
          parsedInput={parsedInput}
          routePrefetch={routePrefetch}
          onContinue={onConfirmRoute}
          onBack={onGoBack}
        />
      ) : (
        <div className={activeCard ? "grid grid-cols-1 md:grid-cols-[minmax(0,1.25fr)_minmax(260px,0.75fr)] gap-4 items-stretch" : ""}>
          {/* Animated Destination Postcard Stage */}
          {activeCard && <div className="bg-white border border-[#E1E8E2] rounded-tl-[8px] rounded-tr-2xl rounded-b-2xl p-3 flex flex-col justify-between">
            <div
              key={activeCard.key}
              className="sr-postcard-enter relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-[#F2F5F1]"
            >
              <img
                src={activeCard.src}
                alt={activeCard.tag}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-[#102018] px-3 py-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF5D6] text-[#7A4A00] px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase tracking-wider">
                  <Icon name="pin" size={10} />
                  {activeCard.tag}
                </span>
                <p className="text-white font-display font-bold text-[15px] mt-1 leading-snug">
                  {activeCard.caption}
                </p>
              </div>
            </div>

            {/* Postcard selector dots + tip */}
            <div className="mt-3 flex items-center justify-between gap-3 px-1">
              <p className="text-[12px] text-[#3E5247] leading-snug flex items-center gap-1.5 min-w-0">
                <span className="text-[#0F6B40] shrink-0">
                  <Icon name="sparkle" size={14} />
                </span>
                <span className="truncate">{WAIT_FACTS[factIdx]}</span>
              </p>
              <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Destination previews">
                <button type="button" className="sr-motion-control text-xs font-semibold text-[#0F6B40]" onClick={() => setPaused(!paused)}>
                  {paused ? "Play previews" : "Pause previews"}
                </button>
                {postcards.length > 1 && postcards.map((card, i) => (
                  <button
                    key={card.key}
                    type="button"
                    aria-pressed={i === cardIdx}
                    aria-label={`Preview ${card.tag}`}
                    onClick={() => { setPaused(true); setCardIdx(i); }}
                    className={`sr-postcard-selector rounded-full transition-colors cursor-pointer ${
                      i === cardIdx ? "w-5 bg-[#0F6B40]" : "w-2 bg-[#C2D0C5] hover:bg-[#19A95E]"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>}

          {/* Parsed assumption card — editable trip brief */}
          <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#5C6E63] mb-2">
                What we heard
              </p>
              {parsedInput ? (
                <div>
                  <Row
                    label="Where"
                    value={parsedInput.destination || "Figuring out…"}
                    onEdit={onGoBack}
                  />
                  <Row label="When" value={dateLine} onEdit={onGoBack} />
                  <Row label="Who" value={peopleLine} onEdit={onGoBack} />
                  {parsedInput.vibe && <Row label="Vibe" value={parsedInput.vibe} onEdit={onGoBack} />}
                  {parsedInput.pets?.length > 0 && (
                    <Row
                      label="Pets"
                      value={parsedInput.pets.map((p) => p.species || p.type || "pet").join(", ")}
                      onEdit={onGoBack}
                    />
                  )}
                </div>
              ) : (
                <p className="text-[13px] text-[#5C6E63]">Reading your trip prompt…</p>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-[#E1E8E2] flex items-center justify-between text-[12px] text-[#5C6E63]">
              <span>Something off?</span>
              <button
                type="button"
                onClick={onGoBack}
                className="font-semibold text-[#0F6B40] hover:underline cursor-pointer"
              >
                Edit prompt
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
}
