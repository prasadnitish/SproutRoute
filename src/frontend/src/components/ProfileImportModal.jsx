import ModalSheet from "./ModalSheet.jsx";
import { useRef, useState } from "react";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "") || "";

const PROVIDER_PROMPT = `Please create a travel profile for me in JSON format. Include these sections:
- food_preferences: cuisines_liked, cuisines_disliked, dietary_restrictions, kid_foods, food_adventurousness (low/medium/high), notes, confidence (high/medium/low)
- travel_style: pace (slow/moderate/fast), planning_style (structured/flexible/spontaneous), accommodation_preference, transport_preference, notes, confidence
- activity_preferences: preferred_activities, disliked_activities, activity_intensity (relaxed/moderate/active), notes, confidence
- personality_profile: traveler_type, novelty_vs_comfort (1-5), crowd_tolerance (low/medium/high), notes, confidence
- family_context: traveling_with, kids_details, kid_preferences, notes, confidence
- constraints: budget_range, time_constraints, accessibility_needs, notes, confidence
- trip_priorities: must_haves, avoidances, notes, confidence
- profile_summary: one sentence describing me as a traveler
- unknowns: things you couldn't determine

Base this on what you know about me from our conversations.`;

export default function ProfileImportModal({ isOpen, onClose, onSaved }) {
  const [step, setStep] = useState("prompt"); // prompt | paste | review | saving
  const [rawText, setRawText] = useState("");
  const [validation, setValidation] = useState(null);
  const [normalized, setNormalized] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  const validationRevision = useRef(0);

  if (!isOpen) return null;

  function dismiss() {
    validationRevision.current++;
    onClose();
  }

  function editInput(value) {
    validationRevision.current++;
    setError(null);
    setValidation(null);
    setNormalized(null);
    setRawText(value);
  }

  const copyPrompt = async () => {
    setError(null);
    try {
      await navigator.clipboard.writeText(PROVIDER_PROMPT);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Select the prompt and copy it manually.");
    }
  };

  const handleValidate = async () => {
    const revision = ++validationRevision.current;
    setError(null);
    setValidation(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/profile/import/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText }),
      });
      if (!res.ok) throw new Error("We couldn’t validate your profile. Please try again.");
      const data = await res.json();
      if (revision !== validationRevision.current) return;
      if (typeof data.valid !== "boolean" || (!data.valid && !Array.isArray(data.errors))) {
        throw new Error("We couldn’t validate your profile. Please try again.");
      }
      setValidation(data);
      if (data.valid) {
        // Auto-normalize
        const normRes = await fetch(`${API_BASE}/api/v1/profile/import/normalize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawText, providerHint: "other" }),
        });
        if (!normRes.ok) throw new Error("We couldn’t import your profile. Please try again.");
        const normData = await normRes.json();
        if (revision !== validationRevision.current) return;
        if (!normData.normalizedProfile) throw new Error("We couldn’t import your profile. Please try again.");
        setNormalized(normData.normalizedProfile);
        setStep("review");
      }
    } catch (err) {
      if (revision === validationRevision.current) setError(err.message || "Validation failed");
    }
  };

  const handleSave = () => {
    // Save to localStorage for now (will persist to Supabase when auth is ready)
    try {
      onSaved?.(normalized);
      onClose();
    } catch (err) {
      setError("Failed to save profile");
    }
  };

  return (
    <ModalSheet onDismiss={dismiss} dismissOutside aria-labelledby="profile-import-title"
      className="w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2 id="profile-import-title" className="text-xl font-display font-bold text-ink">
            {step === "prompt" && "Import from AI"}
            {step === "paste" && "Paste your profile"}
            {step === "review" && "Review your profile"}
          </h2>
          <button onClick={dismiss} className="text-ink-muted hover:text-ink-secondary text-2xl leading-none" aria-label="Close">&times;</button>
        </div>

        {error && <p role="alert" className="mb-3 rounded-xl border border-line bg-conflict-soft p-3 text-sm text-conflict">{error}</p>}

        {/* Step 1: Show the prompt to copy */}
        {step === "prompt" && (
          <div className="space-y-4">
            <p className="text-ink-secondary text-sm">
              Copy this prompt and paste it into ChatGPT, Claude, or Gemini. Then paste the JSON response below.
            </p>
            <div className="bg-tonal border border-line rounded-xl p-4 text-sm text-ink-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto">
              {PROVIDER_PROMPT}
            </div>
            <div className="flex gap-2">
              <button
                onClick={copyPrompt}
                className="flex-1 bg-botanical hover:bg-botanical-pressed text-white font-bold py-2.5 rounded-xl transition cursor-pointer"
              >
                {copied ? "Copied!" : "Copy prompt"}
              </button>
              <button
                onClick={() => { setError(null); setStep("paste"); }}
                className="flex-1 border border-line hover:border-botanical text-ink-secondary font-bold py-2.5 rounded-xl transition cursor-pointer"
              >
                I have JSON ready
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Paste JSON */}
        {step === "paste" && (
          <div className="space-y-4">
            <label htmlFor="travel-profile-json" className="block text-ink-secondary text-sm">
              Travel profile JSON
            </label>
            <textarea id="travel-profile-json"
              value={rawText}
              onChange={(e) => editInput(e.target.value)}
              className="w-full h-48 p-3 border-2 border-line rounded-xl font-mono text-sm resize-none focus:border-botanical outline-none"
              placeholder='{"food_preferences": {...}, "travel_style": {...}}'
            />
            {validation && !validation.valid && (
              <div role="alert" className="bg-conflict-soft border border-line rounded-xl p-3 text-sm text-conflict">
                {validation.errors.map((e, i) => <p key={i}>{e}</p>)}
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={() => { validationRevision.current++; setStep("prompt"); }} className="text-ink-muted hover:text-ink-secondary px-4 py-2 cursor-pointer">Back</button>
              <button
                onClick={handleValidate}
                disabled={!rawText.trim()}
                className="flex-1 bg-botanical hover:bg-botanical-pressed disabled:opacity-50 text-white font-bold py-2.5 rounded-xl transition cursor-pointer"
              >
                Validate & import
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Review */}
        {step === "review" && normalized && (
          <div className="space-y-4">
            {validation?.warnings?.length > 0 && (
              <div className="bg-golden-soft border border-line rounded-xl p-3 text-sm text-golden-ink">
                {validation.warnings.map((w, i) => <p key={i}>{w}</p>)}
              </div>
            )}

            <div className="space-y-3">
              {normalized.food?.cuisinesLiked?.length > 0 && (
                <ProfileSection title="Food" items={[
                  `Likes: ${normalized.food.cuisinesLiked.join(", ")}`,
                  normalized.food.dietaryRestrictions?.length > 0 && `Restrictions: ${normalized.food.dietaryRestrictions.join(", ")}`,
                ].filter(Boolean)} />
              )}
              {normalized.travelStyle?.pace && (
                <ProfileSection title="Travel Style" items={[
                  `Pace: ${normalized.travelStyle.pace}`,
                  normalized.travelStyle.planningStyle && `Style: ${normalized.travelStyle.planningStyle}`,
                ].filter(Boolean)} />
              )}
              {normalized.activities?.preferredActivities?.length > 0 && (
                <ProfileSection title="Activities" items={[
                  `Likes: ${normalized.activities.preferredActivities.join(", ")}`,
                ]} />
              )}
              {normalized.profileSummary && (
                <div className="bg-botanical-soft border border-line rounded-xl p-3">
                  <p className="text-sm font-semibold text-botanical mb-1">Summary</p>
                  <p className="text-sm text-ink-secondary">{normalized.profileSummary}</p>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button onClick={() => { setError(null); setStep("paste"); }} className="text-ink-muted hover:text-ink-secondary px-4 py-2 cursor-pointer">Edit</button>
              <button
                onClick={handleSave}
                className="flex-1 bg-botanical hover:bg-botanical-pressed text-white font-bold py-2.5 rounded-xl transition cursor-pointer"
              >
                Save profile
              </button>
            </div>
          </div>
        )}
    </ModalSheet>
  );
}

function ProfileSection({ title, items }) {
  return (
    <div className="bg-tonal border border-line rounded-xl p-3">
      <p className="text-sm font-semibold text-ink-secondary mb-1">{title}</p>
      {items.map((item, i) => (
        <p key={i} className="text-sm text-ink-secondary">{item}</p>
      ))}
    </div>
  );
}
