import { useState } from "react";
import { Icon, weatherIconName } from "../Icon.jsx";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatDayLabel(dateStr) {
  if (!dateStr) return { day: "?", date: "" };
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return { day: "?", date: "" };
  return {
    day: DAY_NAMES[d.getDay()],
    date: `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`,
  };
}

function WeatherSymbol({ condition }) {
  const name = weatherIconName(condition);
  const tone = name === "sun" || name === "partly"
    ? "bg-[var(--sr-sun-soft)] text-[var(--sr-sun-ink)]"
    : "bg-[var(--sr-sky-soft)] text-[var(--sr-sky-ink)]";
  return (
    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${tone}`}>
      <Icon name={name} stroke={2} />
    </span>
  );
}

function isHistoricalForecast(forecast, tripStart) {
  if (!forecast?.length || !tripStart) return false;
  const firstForecast = new Date(forecast[0].date + "T00:00:00");
  const tripDate = new Date(tripStart + "T00:00:00");
  const diffDays = Math.abs((tripDate - firstForecast) / 86400000);
  return diffDays > 7;
}

const COMPACT_DAYS = 5;

export default function WeatherTile({ forecast, tripStart }) {
  const [expanded, setExpanded] = useState(false);

  if (!forecast || forecast.length === 0) {
    return (
      <div className="bg-[var(--sr-surface)] border border-[var(--sr-border)] rounded-2xl p-4 h-full">
        <p className="text-xs uppercase tracking-wide font-semibold text-[var(--sr-emerald-deep)] mb-2">
          Weather
        </p>
        <p className="text-sm text-[var(--sr-ink-muted)]">Weather data unavailable</p>
      </div>
    );
  }

  const mismatch = isHistoricalForecast(forecast, tripStart);
  const first = forecast[0];
  const highTemp = first.high ?? first.highTemp ?? first.temperature ?? "--";
  const conditions =
    first.conditions ?? first.condition ?? first.shortForecast ?? "";

  const showAll = expanded || forecast.length <= COMPACT_DAYS;
  const visibleDays = showAll ? forecast : forecast.slice(0, COMPACT_DAYS);

  return (
    <div className="bg-[var(--sr-surface)] border border-[var(--sr-border)] rounded-2xl p-4 h-full flex flex-col">
      {/* Label */}
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs uppercase tracking-wide font-semibold text-[var(--sr-emerald-deep)]">
          Weather
        </p>
        {mismatch && (
          <span className="text-[10px] bg-[var(--sr-sun-soft)] text-[var(--sr-sun-ink)] rounded-full px-2 py-0.5">
            Historical avg
          </span>
        )}
      </div>

      {/* Compact: inline temp + condition */}
      <div className="flex items-center gap-2 mb-1">
        <span className="text-2xl font-display font-extrabold text-[var(--sr-emerald-deep)]">
          {highTemp}&deg;
        </span>
        <WeatherSymbol condition={conditions} />
        {conditions && (
          <span className="text-xs text-[var(--sr-ink-muted)]">{conditions}</span>
        )}
      </div>

      {/* Daily forecast strip */}
      <div className="flex gap-1 overflow-x-auto mt-1 pb-1 -mx-1 px-1">
        {visibleDays.map((day, i) => {
          const hi = day.high ?? day.highTemp ?? day.temperature ?? "--";
          const lo = day.low ?? day.lowTemp ?? "";
          const cond =
            day.conditions ?? day.condition ?? day.shortForecast ?? "";
          const { day: dayName, date } = formatDayLabel(day.date);

          return (
            <div
              key={i}
              className={`min-w-[48px] text-center rounded-xl py-1.5 px-1 flex-shrink-0 transition ${
                i === 0
                  ? "bg-[var(--sr-emerald-soft)] border border-[var(--sr-border)]"
                  : "bg-[var(--sr-tonal)]"
              }`}
            >
              <p className="text-[10px] font-bold text-[var(--sr-ink-secondary)]">{dayName}</p>
              <p className="text-[9px] text-[var(--sr-ink-muted)] leading-tight">{date}</p>
              <p className="text-sm my-0.5"><WeatherSymbol condition={cond} /><span className="sr-only">{cond}</span></p>
              <p className="text-xs font-bold text-[var(--sr-ink-secondary)]">{hi}&deg;</p>
              {lo !== "" && (
                <p className="text-[10px] text-[var(--sr-ink-muted)]">{lo}&deg;</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Show all / collapse toggle */}
      {forecast.length > COMPACT_DAYS && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}
          className="text-xs text-[var(--sr-emerald-deep)] hover:text-[var(--sr-emerald-pressed)] mt-1 min-h-11 min-w-11 cursor-pointer self-end"
        >
          {expanded ? "Show less" : `Show all ${forecast.length} days`}
        </button>
      )}
    </div>
  );
}
