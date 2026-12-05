import { Icon } from "../Icon.jsx";
import { safeText } from "../../utils/safeRender";

function Badge({ color, children }) {
  const colors = {
    green: "bg-botanical-soft text-botanical",
    yellow: "bg-golden-soft text-golden-ink",
    red: "bg-conflict-soft text-conflict",
    gray: "bg-tonal text-ink-secondary",
  };
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        colors[color] || colors.gray
      }`}
    >
      {children}
    </span>
  );
}

function advisoryColor(level) {
  if (level === "low") return "green";
  if (level === "medium") return "yellow";
  if (level === "high") return "red";
  return "gray";
}

function InfoChip({ label, value }) {
  return (
    <div className="bg-tonal rounded-xl px-3 py-2 min-w-0">
      <p className="text-[10px] uppercase tracking-wide text-ink-muted font-semibold mb-0.5">
        {label}
      </p>
      <p className="text-xs font-medium text-ink-secondary">{value}</p>
    </div>
  );
}

export default function SafetyTile({ safetyData }) {
  return (
    <div className="sr-secondary bg-white border border-line rounded-2xl p-4">
      <p className="text-xs uppercase tracking-wide font-semibold text-botanical mb-3">
        <Icon name="shield" size={16} className="inline" /> Safety
      </p>

      {!safetyData || safetyData.source === "fallback" ? (
        <p className="text-sm text-ink-muted">Safety data unavailable</p>
      ) : (
        <>
          {/* Quick-glance row: advisory + emergency + water */}
          <div className="flex flex-wrap gap-2 mb-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-ink-muted">Advisory</span>
              <Badge color={advisoryColor(safetyData.advisoryLevel)}>
                {safetyData.advisoryLevel || "Unknown"}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-ink-muted">Emergency</span>
              <span className="text-xs font-bold text-ink">
                {safetyData.emergencyNumber || "Check local sources"}
              </span>
            </div>
            {safetyData.waterSafety && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-ink-muted">Water</span>
                <span className="text-xs text-ink-secondary">
                  {safetyData.waterSafety}
                </span>
              </div>
            )}
          </div>

          {/* Tips in a horizontal flow for wider layouts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Health */}
            {safetyData.healthTips?.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted mb-1">
                  Health
                </p>
                <ul className="space-y-1">
                  {safetyData.healthTips.slice(0, 3).map((tip, i) => (
                    <li
                      key={i}
                      className="text-xs text-ink-secondary flex gap-1.5 leading-snug"
                    >
                      <span className="text-botanical flex-shrink-0 mt-0.5">
                        {"\u2022"}
                      </span>
                      <span>{safeText(tip)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Family */}
            {safetyData.familyTips?.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted mb-1">
                  Family
                </p>
                <ul className="space-y-1">
                  {safetyData.familyTips.slice(0, 2).map((tip, i) => (
                    <li
                      key={i}
                      className="text-xs text-ink-secondary flex gap-1.5 leading-snug"
                    >
                      <span className="text-botanical flex-shrink-0 mt-0.5">
                        {"\u2022"}
                      </span>
                      <span>{safeText(tip)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Customs */}
            <div className="space-y-2">
              {safetyData.localCustoms?.length > 0 && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted mb-1">
                    Local Tips
                  </p>
                  <ul className="space-y-0.5">
                    {safetyData.localCustoms.slice(0, 2).map((tip, i) => (
                      <li key={i} className="text-xs text-ink-secondary leading-snug">
                        {safeText(tip)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Source note */}
          {safetyData.source === "ai-generated" && (
            <p className="text-[10px] text-ink-muted mt-2">
              AI-generated guidance — verify locally
            </p>
          )}
        </>
      )}
    </div>
  );
}
