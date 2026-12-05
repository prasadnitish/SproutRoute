import { useState } from "react";
import { analytics } from "../utils/analytics.js";

// Shown once, and only where analytics could run. Nothing is loaded until "Allow".
export default function AnalyticsConsent() {
  const [open, setOpen] = useState(() => analytics.needsConsent());
  if (!open) return null;

  const choose = (value) => {
    analytics.setConsent(value);
    setOpen(false);
  };

  return (
    <section
      role="region"
      aria-label="Analytics choice"
      className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-lg rounded-2xl bg-[var(--sr-surface)] p-4 border border-[var(--sr-border)]"
    >
      <p className="text-sm text-[var(--sr-ink)]">
        Allow anonymous usage analytics (page views and clicks, no session recording) to help improve SproutRoute? See the{" "}
        <a className="underline" href="/privacy.html">privacy policy</a>.
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={() => choose("denied")} className="min-h-11 min-w-11 rounded-lg px-3 py-2 text-sm text-[var(--sr-ink-secondary)] hover:bg-[var(--sr-tonal)]">
          No thanks
        </button>
        <button type="button" onClick={() => choose("granted")} className="min-h-11 min-w-11 rounded-lg bg-[var(--sr-emerald-deep)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--sr-emerald-pressed)]">
          Allow
        </button>
      </div>
    </section>
  );
}
