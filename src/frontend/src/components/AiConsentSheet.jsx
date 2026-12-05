import ModalSheet from "./ModalSheet.jsx";

import { AI_DISCLOSURE } from "../utils/aiConsent.js";

function Group({ title, items }) {
  return (
    <div>
      <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
      <ul className="mt-1.5 space-y-1">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-[14px] text-ink-secondary leading-snug">
            <span aria-hidden="true" className="text-ink-muted">&bull;</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Shown before the first trip is planned. Nothing is sent for planning until the
// visitor agrees. Opened again from the input screen, it lets them withdraw.
export default function AiConsentSheet({ isOpen, alreadyAgreed = false, onAgree, onDecline, onWithdraw }) {
  if (!isOpen) return null;

  return (
    <ModalSheet onDismiss={onDecline} aria-labelledby="ai-consent-title"
      className="sr-consent-dialog w-full sm:max-w-lg open:flex flex-col rounded-t-2xl sm:rounded-2xl">
        <div className="overflow-y-auto px-5 pt-5 pb-3 space-y-4">
          <h2 id="ai-consent-title" className="font-display font-bold text-[20px] text-ink">
            Before we plan
          </h2>
          <p className="text-[14px] text-ink leading-snug">{AI_DISCLOSURE.summary}</p>
          <Group title="What we send" items={AI_DISCLOSURE.sentItems} />
          <Group title="What we don't send" items={AI_DISCLOSURE.notSentItems} />
          <p className="text-[13px] text-ink-secondary leading-snug">{AI_DISCLOSURE.locationNote}</p>
          <div>
            <h3 className="text-[14px] font-semibold text-ink">Who receives it</h3>
            <ul className="mt-1.5 space-y-1">
              {AI_DISCLOSURE.providers.map((provider) => (
                <li key={provider.name}>
                  <a
                    href={provider.privacyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[14px] text-botanical hover:text-botanical-pressed underline underline-offset-2"
                  >
                    {provider.name} privacy policy
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] text-ink-secondary leading-snug">{AI_DISCLOSURE.routingNote}</p>
          </div>
          <p className="text-[13px] text-ink-secondary leading-snug">{AI_DISCLOSURE.advice}</p>
          <p className="text-[13px] text-ink-secondary leading-snug">
            You can change this any time from &ldquo;AI data choices&rdquo; on the home screen. If you decline,
            SproutRoute can&rsquo;t plan new trips.{" "}
            <a className="underline" href="/privacy.html" target="_blank" rel="noopener noreferrer">Read our privacy policy</a>.
          </p>
        </div>
        <div className="px-5 py-4 border-t border-line flex flex-col gap-2">
          {alreadyAgreed ? (
            <>
              <button type="button" onClick={onDecline} className="w-full rounded-xl bg-botanical text-white font-semibold text-[15px] px-4 py-3 hover:bg-botanical-pressed transition">
                Keep planning with AI
              </button>
              <button type="button" onClick={onWithdraw} className="w-full rounded-xl border border-line text-ink font-semibold text-[15px] px-4 py-3 hover:bg-tonal transition">
                Withdraw consent
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={onAgree} className="w-full rounded-xl bg-botanical text-white font-semibold text-[15px] px-4 py-3 hover:bg-botanical-pressed transition">
                Agree and continue
              </button>
              <button type="button" onClick={onDecline} className="w-full rounded-xl border border-line text-ink font-semibold text-[15px] px-4 py-3 hover:bg-tonal transition">
                Not now
              </button>
            </>
          )}
        </div>
    </ModalSheet>
  );
}
