import { useEffect, useMemo, useState } from "react";
import { Icon } from "../Icon.jsx";
import {
  googleMapsEmbedUrl,
  googleMapsOpenUrl,
  routeMetrics,
} from "../../utils/mapGeometry.js";

function MetricChip({ icon, label }) {
  if (!label) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sr-border)] bg-[var(--sr-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sr-ink-secondary)]">
      {icon && <Icon name={icon} size={12} />}
      {label}
    </span>
  );
}

function RouteLegend({ points }) {
  if (!points.length) return null;
  return (
    <div className="max-w-full rounded-xl border border-[var(--sr-border)] bg-[var(--sr-surface)] p-2.5">
      <div className="flex max-w-full gap-1.5 overflow-x-auto pb-0.5">
        {points.map((point, index) => (
          <div
            key={point.id || `${point.name}-${index}`}
            className="flex w-[190px] flex-shrink-0 items-center gap-2 rounded-lg bg-[var(--sr-tonal)] px-2 py-1.5"
          >
            <span className={`inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
              point.isMeal ? "bg-[var(--sr-sun-soft)] text-[var(--sr-sun-ink)]" : "bg-[var(--sr-emerald-soft)] text-[var(--sr-emerald-deep)]"
            }`}>
              {index + 1}
            </span>
            <span className="min-w-0">
              <span title={point.name} className="block truncate text-[12px] font-bold text-[var(--sr-ink)]">{point.name}</span>
              {point.subtitle && (
                <span className="block truncate text-[10px] text-[var(--sr-ink-muted)]">{point.subtitle}</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PremiumRouteMap({
  eyebrow = "Map",
  title = "Route map",
  points = [],
  fallbackCenter = null,
  totalDays = null,
  routeMeta = null,
  className = "",
  compact = false,
  minHeight = "min-h-[320px]",
}) {
  const [expanded, setExpanded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const metrics = useMemo(() => routeMetrics(points, totalDays), [points, totalDays]);
  const src = useMemo(() => googleMapsEmbedUrl(points, fallbackCenter), [points, fallbackCenter]);
  const openUrl = useMemo(() => googleMapsOpenUrl(points, fallbackCenter), [points, fallbackCenter]);
  useEffect(() => setLoaded(false), [src]);
  const visiblePoints = points;

  if (!src && points.length === 0) return null;

  const travelLabel = routeMeta?.totalTravelMinutes
    ? `${Math.round(routeMeta.totalTravelMinutes)} min estimated travel`
    : metrics.longestMiles
      ? `Longest straight-line hop ${metrics.longestMiles} mi`
      : "";

  return (
    <section
      aria-label={`${eyebrow} ${title}`}
      className={`overflow-hidden rounded-2xl border border-[var(--sr-border)] bg-[var(--sr-surface)] ${compact ? "sr-pocket-map" : ""} ${className}`}
      data-expanded={expanded}
    >
      {compact && <button type="button" className="sr-map-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <Icon name="map" size={16} /> {expanded ? "Collapse day map" : "Expand day map"} · {title}
      </button>}
      <div className="sr-map-content">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sr-border)] px-4 py-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.15em] text-[var(--sr-emerald-deep)]">
              <Icon name="map" size={12} /> {eyebrow}
            </p>
            <p className="mt-1 truncate font-display text-[18px] font-bold text-[var(--sr-ink)]">{title}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-1.5">
            <MetricChip icon="pin" label={metrics.stopCount ? `${metrics.stopCount} stop${metrics.stopCount === 1 ? "" : "s"}` : "Waiting for stops"} />
            <MetricChip icon="clock" label={travelLabel} />
            <MetricChip icon="sparkle" label={metrics.paceLabel} />
          </div>
        </div>

        <RouteLegend points={visiblePoints} />
        <p className="px-4 pb-2 text-xs text-[var(--sr-ink-secondary)]">{points.length >= 2 ? "Driving route in listed stop order. Check transport options in Google Maps." : "City overview. The daily route appears when stops are ready."}</p>
        <div className={`relative bg-[var(--sr-tonal)] ${minHeight}`}>
          {src && !loaded && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--sr-tonal)]">
              <div className="h-8 w-8 motion-safe:animate-spin rounded-full border-2 border-[var(--sr-emerald-deep)] border-t-transparent" />
            </div>
          )}
          {src ? (
            <iframe
              title={`${title} Google map`}
              src={src}
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setLoaded(true)}
              className="absolute inset-0 h-full w-full border-0"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
              <p className="text-sm font-medium text-[var(--sr-ink-muted)]">Map appears once we have coordinates.</p>
            </div>
          )}
          <div className="absolute bottom-3 right-3 flex flex-col items-end gap-1.5">
            {metrics.backtrackingLabel && (
              <span className="rounded-full border border-[var(--sr-border)] bg-[var(--sr-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sr-ink-secondary)]">
                {metrics.backtrackingLabel}
              </span>
            )}
            <a
              href={openUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full bg-[var(--sr-emerald-deep)] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[var(--sr-emerald-pressed)]"
            >
              Open map
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
