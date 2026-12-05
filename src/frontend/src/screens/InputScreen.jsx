import { plannerKey } from "../utils/plannerStorage.js";
import WebMcpExperiment from "../webmcp/Experiment.jsx";
import { useState, useRef, useEffect } from "react";
import { analytics } from "../utils/analytics.js";
import { loadRecentTrips } from "../utils/recentTrips.js";
import { Icon } from "../components/Icon.jsx";
import SproutLogo from "../components/SproutLogo.jsx";
import LocationButton from "../components/LocationButton.jsx";
import SavedTripsShelf from "../components/SavedTripsShelf.jsx";

const VIBES = [
  { key: "beach", label: "Beach trip", icon: "beach" },
  { key: "adventure", label: "Adventure", icon: "mountain" },
  { key: "theme", label: "Theme parks", icon: "castle" },
  { key: "international", label: "International", icon: "globe" },
  { key: "cruise", label: "Cruise", icon: "cruise" },
  { key: "camping", label: "Camping", icon: "camping" },
  { key: "city", label: "City break", icon: "city" },
];

const EXAMPLES = [
  {
    key: "city-weekend",
    title: "Short city weekend",
    sub: "Next weekend · family of 4",
    prompt: "Short city break in New York next weekend with 2 kids age 5 and 8",
    icon: "city",
  },
  {
    key: "beach-month",
    title: "Beach reset",
    sub: "Next month · toddler-friendly",
    prompt: "Beach trip to San Diego next month with a toddler and relaxed food stops",
    icon: "beach",
  },
  {
    key: "tokyo",
    title: "Tokyo in winter",
    sub: "Winter · no kids",
    prompt: "One-week city break in Tokyo, Japan in winter, just two adults",
    icon: "city",
  },
];

const TRAVELER_TAGS = [
  { key: "kids", label: "With kids", icon: "kids", hint: "traveling with kids" },
  { key: "pet", label: "With a pet", icon: "paw", hint: "traveling with our dog" },
];

const SESSION_KEY = "sprout:lastInput";

function formatDates(startDate, endDate) {
  if (!startDate) return "";
  const fmt = (s) => {
    try {
      const d = new Date(s + "T00:00:00");
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } catch { return s; }
  };
  return endDate ? `${fmt(startDate)} – ${fmt(endDate)}` : fmt(startDate);
}

export default function InputScreen({ onSubmit, savedProfile, geo, owner }) {
  const [text, setText] = useState(() => {
    try { return sessionStorage.getItem(plannerKey(SESSION_KEY, owner)) || ""; } catch { return ""; }
  });
  const [activeVibe, setActiveVibe] = useState(null);
  const [tags, setTags] = useState({});
  const [recentTrips, setRecentTrips] = useState([]);
  const textareaRef = useRef(null);

  useEffect(() => {
    setRecentTrips(loadRecentTrips(owner));
  }, [owner]);

  const toggleTag = (key) => {
    setTags((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Only remove text inserted by the chip. A traveler can type the same words independently.
  const insertedVibe = useRef("");
  const pickVibe = (vibe) => {
    const previous = insertedVibe.current;
    const base = previous ? text.replace(previous, "") : text;
    const next = activeVibe === vibe.key ? null : vibe.key;
    const label = vibe.label.toLowerCase();
    const addition = next && !base.toLowerCase().includes(label)
      ? (base.trim() ? " — " : "") + label
      : "";
    insertedVibe.current = addition;
    setActiveVibe(next);
    setText(base + addition);
    analytics.vibeChipClicked(vibe.label);
  };

  const submit = (rawText, includeSelections = true) => {
    const base = (rawText ?? text).trim();
    if (!base) return;
    try { if (owner !== undefined) sessionStorage.setItem(plannerKey(SESSION_KEY, owner), base); } catch { /* quota */ }

    if (!includeSelections) {
      onSubmit({ text: base, savedProfile });
      return;
    }
    const extras = [];
    const activeVibeObj = VIBES.find((v) => v.key === activeVibe);
    if (activeVibeObj && !base.toLowerCase().includes(activeVibeObj.label.toLowerCase())) {
      extras.push(activeVibeObj.label.toLowerCase());
    }
    const lower = base.toLowerCase();
    TRAVELER_TAGS.forEach((t) => {
      if (!tags[t.key]) return;
      const already = t.key === "kids"
        ? lower.includes("kid") || lower.includes("child")
        : lower.includes("pet") || lower.includes("dog");
      if (!already) extras.push(t.hint);
    });
    const finalText = extras.length ? `${base} — ${extras.join(", ")}` : base;
    onSubmit({ text: finalText, savedProfile });
  };

  const runExample = (example) => {
    setText(example.prompt);
    analytics.vibeChipClicked(example.title);
    submit(example.prompt);
  };

  const rerunRecent = (entry) => {
    const dates = [entry.startDate && `starting ${entry.startDate}`, entry.endDate && `ending ${entry.endDate}`]
      .filter(Boolean).join(" ");
    const prompt = entry.prompt || (entry.destination && `Trip to ${entry.destination} ${dates}`.trim());
    if (!prompt) return;
    setText(prompt);
    submit(prompt, false);
  };

  const handleKeyDown = (e) => {
    if (!e.nativeEvent.isComposing && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  // Build a context summary for the chip row above the textarea
  const contextChips = [];
  const activeVibeObj = VIBES.find((v) => v.key === activeVibe);
  if (activeVibeObj) contextChips.push({ key: `vibe:${activeVibe}`, label: activeVibeObj.label, icon: activeVibeObj.icon, onRemove: () => pickVibe(activeVibeObj) });
  TRAVELER_TAGS.forEach((t) => {
    if (tags[t.key]) contextChips.push({ key: `tag:${t.key}`, label: t.label, icon: t.icon, onRemove: () => toggleTag(t.key) });
  });

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-8 md:pt-7 flex flex-col items-stretch gap-5">
      <WebMcpExperiment onDraft={draft => {
        if (textareaRef.current?.value.trim() && textareaRef.current.value !== draft) {
          throw new Error("The planner already contains a draft. Ask the traveler to clear it before preparing another.");
        }
        setText(draft);
        textareaRef.current?.focus();
      }} />

      {/* Compact, joyful open header — zero wasted box height, unified logo + Kid & Dog palette */}
      <header className="text-center flex flex-col items-center gap-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF5D6] border border-[#C2D0C5] px-3 py-1">
          <SproutLogo size={18} className="shrink-0" />
          <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#7A4A00]">
            Kid + Dog Ready · Family Trip Planner
          </span>
        </div>
        <h1 className="font-display font-extrabold text-[28px] sm:text-[36px] leading-[1.1] tracking-tight text-[#102018]">
          Plan a family trip in <span className="text-[#0F6B40]">one prompt.</span>
        </h1>
        <p className="text-[#3E5247] text-[14px] max-w-xl">
          Daily itinerary, weather-smart packing list, and kid &amp; pet safety — all in one go.
        </p>
      </header>

      {/* HERO: Prompt composer right at the top — 100% above the fold */}
      <section aria-labelledby="custom-heading">
        <h2 id="custom-heading" className="sr-only">Describe your family trip</h2>

        {/* Context row (F2) — visible chip representation of selected vibe + tags */}
        {contextChips.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2 px-1">
            {contextChips.map((c) => (
              <span
                key={c.key}
                className="inline-flex items-center gap-1.5 bg-[#E5FAEE] border border-[#C2D0C5] text-[#0F6B40] rounded-full pl-2.5 pr-1.5 py-1 text-[12px] font-semibold"
              >
                <Icon name={c.icon} size={12} />
                <span>{c.label}</span>
                <button
                  onClick={c.onRemove}
                  className="w-4 h-4 inline-flex items-center justify-center rounded-full hover:bg-[#E5FAEE] text-[#0F6B40]"
                  aria-label={`Remove ${c.label}`}
                >
                  <Icon name="x" size={10} />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="w-full bg-white border-2 border-[#C2D0C5] focus-within:border-[#0F6B40] rounded-tl-[8px] rounded-tr-2xl rounded-b-2xl overflow-hidden transition">
          <div className="p-4 pb-2">
            <textarea
              ref={textareaRef}
              aria-label="Describe your family trip"
              value={text}
              onChange={(e) => {
                if (!e.target.value.includes(insertedVibe.current)) insertedVibe.current = "";
                setText(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              className="min-h-[82px] resize-none w-full outline-none text-[15px] sm:text-[16px] font-body text-[#102018] placeholder:text-[#5C6E63] leading-relaxed"
              placeholder="e.g. Rainy weekend in Seattle with a 3-year-old and our golden retriever"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#F8F6F0] border-t border-[#E1E8E2] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {TRAVELER_TAGS.map((t) => {
                const selected = !!tags[t.key];
                const activeStyle =
                  t.key === "pet"
                    ? "bg-[#FFEDE7] border-[#E0522D] text-[#9E2B0E]"
                    : "bg-[#FFF5D6] border-[#7A4A00] text-[#7A4A00]";
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => toggleTag(t.key)}
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition cursor-pointer border ${
                      selected
                        ? activeStyle
                        : "bg-white border-[#C2D0C5] text-[#3E5247] hover:border-[#0F6B40] hover:text-[#0F6B40]"
                    }`}
                  >
                    <Icon name={t.icon} size={13} />
                    {t.label}
                  </button>
                );
              })}
              {geo && <LocationButton status={geo.status} onRequest={geo.request} onClear={geo.clear} />}
              <span className="hidden sm:inline text-[11px] font-mono text-[#5C6E63]">
                {"\u2318"}+Enter
              </span>
            </div>
            <button
              onClick={() => submit()}
              disabled={!text.trim()}
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 bg-[#0F6B40] hover:bg-[#0B5432] disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-2.5 rounded-xl transition active:scale-[0.97] cursor-pointer text-[14px]"
            >
              Plan it
            </button>
          </div>
        </div>

        {/* Slim single-row vibe chips */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {VIBES.map((vibe) => {
            const selected = activeVibe === vibe.key;
            return (
              <button
                key={vibe.key}
                type="button"
                onClick={() => pickVibe(vibe)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition cursor-pointer border ${
                  selected
                    ? "bg-[#0F6B40] border-[#0F6B40] text-white"
                    : "bg-white border-[#E1E8E2] text-[#3E5247] hover:border-[#19A95E] hover:text-[#0F6B40]"
                }`}
              >
                <Icon name={vibe.icon} size={12} />
                {vibe.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact ready-made adventure cards — still visible above the fold */}
      <section aria-labelledby="examples-heading">
        <p id="examples-heading" className="text-[11px] font-mono font-bold uppercase tracking-[0.16em] text-[#5C6E63] mb-2 px-1">
          Or jump into a ready-made adventure
        </p>
        <div className="grid sm:grid-cols-3 gap-2.5">
          {EXAMPLES.map((ex, idx) => {
            const tileTone =
              idx === 0
                ? "bg-[#E5FAEE] text-[#0F6B40] border-[#C2D0C5]"
                : idx === 1
                  ? "bg-[#E6F6FE] text-[#075985] border-[#C2D0C5]"
                  : "bg-[#FFF5D6] text-[#7A4A00] border-[#F4A61D]";
            return (
              <button
                key={ex.key}
                onClick={() => runExample(ex)}
                className="flex items-center gap-3 text-left bg-white border border-[#E1E8E2] hover:border-[#19A95E] rounded-tl-[6px] rounded-tr-2xl rounded-b-2xl px-3.5 py-3 transition active:scale-[0.98] group cursor-pointer"
              >
                <span className={`w-9 h-9 shrink-0 rounded-xl border inline-flex items-center justify-center transition ${tileTone}`}>
                  <Icon name={ex.icon} size={17} />
                </span>
                <div className="min-w-0">
                  <p className="font-display font-bold text-[13px] text-[#102018] leading-snug truncate">{ex.title}</p>
                  <p className="text-[11px] text-[#5C6E63] mt-0.5 leading-snug truncate">{ex.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {typeof owner === "string" && owner && <SavedTripsShelf accountId={owner} />}

      {/* Recent trips — only when they exist (F10) */}
      {recentTrips.length > 0 && (
        <section aria-labelledby="recent-heading">
          <p id="recent-heading" className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#5C6E63] mb-2 px-1 flex items-center gap-1.5">
            <Icon name="history" size={12} /> Recent trips
          </p>
          <div className="flex flex-wrap gap-2">
            {recentTrips.map((trip) => (
              <button
                key={`${trip.destination}-${trip.savedAt}`}
                onClick={() => rerunRecent(trip)}
                className="inline-flex items-center gap-2 bg-white border border-[#E1E8E2] hover:border-[#19A95E] rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#3E5247] hover:text-[#0F6B40] transition cursor-pointer"
              >
                <Icon name="pin" size={12} />
                <span>{trip.destination}</span>
                {trip.startDate && (
                  <span className="text-[#5C6E63] text-[12px]">· {formatDates(trip.startDate, trip.endDate)}</span>
                )}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
