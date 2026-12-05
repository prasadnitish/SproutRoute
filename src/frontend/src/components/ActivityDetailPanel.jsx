import { formatDuration } from "../utils/formatDuration.js";
import { Icon } from "./Icon.jsx";
import ModalSheet from "./ModalSheet.jsx";

export default function ActivityDetailPanel({ activity, placesData: latest, isOpen, onClose }) {

  if (!isOpen || !activity) return null;

  const known = activity.enriched || {};
  const details = Object.fromEntries(
    Object.entries(latest || {}).filter(([, value]) => value != null && value !== "")
  );
  // Keep photos and their credits from the same response.
  const photoSource = latest?.photos?.length ? latest : known;
  const placesData = { ...known, ...details, photos: photoSource.photos, photoAttributions: photoSource.photoAttributions };

  const name = activity.name || activity.title || "Activity";
  const category = activity.category || activity.tags?.[0] || "Activity";
  const description = activity.description || "";
  const whatItIs = activity.whatItIs || description;
  const whyRecommended = activity.whyRecommended || "";
  const timingTip = activity.timingTip || "";

  const priceLevelMap = { 0: "Free", 1: "$", 2: "$$", 3: "$$$", 4: "$$$$" };
  const priceLabel = placesData?.priceLevel != null
    ? priceLevelMap[placesData.priceLevel] ?? "\u2014"
    : "\u2014";

  const website = webLink(placesData.website);
  const mapsUrl = webLink(placesData.mapsUrl)
    || `https://www.google.com/maps/search/${encodeURIComponent(name)}`;

  return (
    <ModalSheet onDismiss={onClose} dismissOutside aria-labelledby="activity-detail-title"
      className="sr-activity-dialog sr-sheet-3d w-full sm:w-[390px] overflow-y-auto">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 bg-tonal rounded-full w-8 h-8 flex items-center justify-center cursor-pointer text-ink-secondary z-10"
          aria-label="Close panel"
        >
          <Icon name="x" size={18} />
        </button>

        {/* Photo / emoji hero */}
        {placesData?.photos?.length > 0 ? (
          <img
            src={placesData.photos[0]}
            alt={name}
            className="w-full h-48 object-cover"
          />
        ) : (
          <div className="bg-botanical-soft w-full h-48 flex items-center justify-center text-6xl">
            <Icon name="pin" size={48} className="text-botanical" />
          </div>
        )}

        {placesData?.photos?.length > 0 && placesData?.photoAttributions?.length > 0 && <p className="px-5 pt-2 text-xs text-ink-secondary">Photo: {placesData.photoAttributions.join(", ")}</p>}

        {/* Body */}
        <div className="p-5">
          {/* Category badge */}
          <p className="text-xs font-bold uppercase tracking-wider text-botanical mb-1">
            {category}
          </p>

          {/* Name */}
          <h2 id="activity-detail-title" className="font-display font-extrabold text-xl text-ink mb-1">
            {name}
          </h2>

          {/* Star rating */}
          {placesData?.rating != null && (
            <div className="flex items-center gap-1.5 mb-3">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className={i < Math.round(placesData.rating) ? "text-golden-ink" : "text-ink-muted"}>
                  {"\u2605"}
                </span>
              ))}
              <span className="text-sm font-bold text-ink">{placesData.rating}</span>
              {placesData.reviewCount != null && (
                <span className="text-xs text-ink-muted">
                  ({placesData.reviewCount})
                </span>
              )}
            </div>
          )}

          {whatItIs && (
            <div className="mb-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                What It Is
              </p>
              <p className="text-sm text-ink-muted leading-relaxed">
                {whatItIs}
              </p>
            </div>
          )}

          {whyRecommended && (
            <div className="mb-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                Why We Picked It
              </p>
              <p className="text-sm text-ink-secondary leading-relaxed">
                {whyRecommended}
              </p>
            </div>
          )}

          {timingTip && (
            <div className="mb-5 bg-botanical-soft rounded-xl p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-botanical mb-0.5">
                Timing Tip
              </p>
              <p className="text-sm text-botanical-pressed">
                {timingTip}
              </p>
            </div>
          )}

          {/* Info grid */}
          <div className="grid grid-cols-2 gap-3 mb-5">
            {placesData?.address && (
              <InfoCell label="Address" value={placesData.address} />
            )}
            <InfoCell label="Duration" value={formatDuration(activity.duration) || "\u2014"} />
            <InfoCell label="Cost" value={priceLabel} />
            <InfoCell label="Best Age" value={activity.bestAge || activity.ageRange || "All ages"} />
            {placesData?.phone && (
              <InfoCell label="Phone" value={placesData.phone} />
            )}
            {website && (
              <div className="bg-tonal rounded-xl p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-0.5">
                  Website
                </p>
                <a
                  href={website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-botanical hover:underline"
                >
                  Visit site
                </a>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center bg-botanical text-white flex-1 py-2.5 rounded-xl font-bold text-sm text-center hover:bg-botanical-pressed transition"
            >
              Open in Maps
            </a>
            <button
              onClick={onClose}
              className="border border-line-strong text-ink-secondary flex-1 py-2.5 rounded-xl font-bold text-sm text-center hover:bg-tonal transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
    </ModalSheet>
  );
}

function webLink(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function InfoCell({ label, value }) {
  return (
    <div className="bg-tonal rounded-xl p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-0.5">
        {label}
      </p>
      <p className="text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}
