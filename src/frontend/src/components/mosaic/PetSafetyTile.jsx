import { Icon } from "../Icon.jsx";
import { petSafetyDisclaimer } from "../../utils/petPresentation.js";
function EligibilityIcon({ eligible }) {
  if (eligible === true) {
    return <span className="text-botanical font-bold text-sm"><Icon name="check" size={16} className="inline" /><span className="sr-only">Eligible</span></span>;
  }
  if (eligible === false) {
    return <span className="text-conflict font-bold text-sm"><Icon name="x" size={16} className="inline" /><span className="sr-only">Ineligible</span></span>;
  }
  return <span className="text-ink-muted text-xs">--</span>;
}

function AirlineTable({ airlines }) {
  if (!airlines || airlines.length === 0) return null;

  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b border-line">
            <th className="text-left py-2 px-2 text-[10px] uppercase tracking-wide text-ink-muted font-semibold">
              Airline
            </th>
            <th className="text-center py-2 px-2 text-[10px] uppercase tracking-wide text-ink-muted font-semibold">
              Cabin
            </th>
            <th className="text-center py-2 px-2 text-[10px] uppercase tracking-wide text-ink-muted font-semibold">
              Cargo
            </th>
            <th className="text-right py-2 px-2 text-[10px] uppercase tracking-wide text-ink-muted font-semibold">
              Fee
            </th>
            <th className="text-left py-2 px-2 text-[10px] uppercase tracking-wide text-ink-muted font-semibold">
              Breed Warning
            </th>
          </tr>
        </thead>
        <tbody>
          {airlines.map((airline, i) => (
            <tr
              key={airline.carrierCode || i}
              className={`border-b border-line ${
                i % 2 === 0 ? "bg-tonal" : ""
              }`}
            >
              <td className="py-2 px-2 font-medium text-ink">
                {airline.carrier}
                <span className="text-ink-muted ml-1 text-[10px]">
                  ({airline.carrierCode})
                </span>
              </td>
              <td className="py-2 px-2 text-center">
                <EligibilityIcon eligible={airline.cabinEligible} />
              </td>
              <td className="py-2 px-2 text-center">
                <EligibilityIcon eligible={airline.cargoEligible} />
              </td>
              <td className="py-2 px-2 text-right text-ink-secondary whitespace-nowrap">
                {airline.cabinFee || airline.cargoFee || "--"}
              </td>
              <td className="py-2 px-2">
                {airline.breedWarning ? (
                  <span className="text-golden-ink font-medium">
                    <Icon name="warning" size={14} className="inline" /> {airline.breedWarning}
                  </span>
                ) : (
                  <span className="text-ink-muted">None</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EntryRequirementsSection({ entry }) {
  if (!entry) return null;

  const checks = [
    {
      label: "Microchip",
      required: entry.microchipRequired,
      detail: entry.microchipRequired ? "ISO 15-digit required" : null,
    },
    {
      label: "Rabies vaccine",
      required: entry.rabiesVaccine != null,
      detail: entry.rabiesVaccine,
    },
    {
      label: "Health certificate",
      required: !!entry.healthCertificate,
      detail: entry.healthCertificate,
    },
    {
      label: "Quarantine",
      required: entry.quarantine,
      detail: entry.quarantine
        ? `${entry.quarantineDays || "?"} day quarantine`
        : "Not required",
    },
  ];

  return (
    <div className="space-y-3">
      <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
        <Icon name="globe" size={14} className="inline" /> Entry Requirements — {entry.country}
      </p>

      <div className="grid grid-cols-2 gap-2">
        {checks.map((check) => (
          <div
            key={check.label}
            className={`rounded-lg px-3 py-2 border ${
              check.required
                ? "border-line bg-botanical-soft"
                : "border-line bg-tonal"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span className="text-sm">
                <Icon name={check.required ? "check" : "circle"} size={14} /><span className="sr-only">{check.required ? "Required" : "Not required"}</span>
              </span>
              <span className="text-xs font-medium text-ink-secondary">
                {check.label}
              </span>
            </div>
            {check.detail && (
              <p className="text-[10px] text-ink-muted mt-0.5 ml-5">
                {check.detail}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Banned breeds warning */}
      {entry.bannedBreeds && entry.bannedBreeds.length > 0 && (
        <div className="rounded-lg border border-line bg-conflict-soft px-3 py-2">
          <p className="text-xs font-medium text-conflict">
            <Icon name="warning" size={14} className="inline" /> Banned breeds in {entry.country}
          </p>
          <p className="text-[10px] text-conflict mt-0.5">
            {entry.bannedBreeds.join(", ")}
          </p>
        </div>
      )}

      {/* Timeline warning */}
      {entry.timelineWarning && (
        <div className="rounded-lg border border-line bg-golden-soft px-3 py-2">
          <p className="text-xs font-medium text-golden-ink">
            <Icon name="clock" size={14} className="inline" /> {entry.timelineWarning}
          </p>
        </div>
      )}

      {/* Advance notice */}
      {entry.advanceNoticeDays && !entry.timelineWarning && (
        <p className="text-[10px] text-ink-muted">
          <Icon name="calendar" size={14} className="inline" /> Start paperwork at least {entry.advanceNoticeDays} days
          before travel
        </p>
      )}
    </div>
  );
}

function RequiredDocumentsSection({ documents }) {
  if (!documents || documents.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
        <Icon name="documents" size={14} className="inline" /> Required Documents
      </p>
      <ul className="space-y-1">
        {documents.map((doc, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-ink-secondary">
            <span className="text-botanical flex-shrink-0 mt-0.5">
              <Icon name="documents" size={14} className="inline" />
            </span>
            <span>{doc}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PetSafetyTile({ petSafetyData }) {
  if (!petSafetyData) return null;

  const {
    entryRequirements,
    requiredDocuments,
    source,
  } = petSafetyData;
  const airlineGuidance = petSafetyData.airlineGuidance || [];

  const hasAirlineData = airlineGuidance.length > 0;
  const hasEntryData = !!entryRequirements;
  const hasDocs =
    requiredDocuments?.length > 0 ||
    airlineGuidance.some(
      (g) => g.airlines?.some((a) => a.requiredDocuments?.length > 0)
    );

  const driveTips = petSafetyData.driveTips || [];
  const localTips = petSafetyData.localTips || [];
  const hasTips = driveTips.length > 0 || localTips.length > 0;

  if (!hasAirlineData && !hasEntryData && !hasTips && !hasDocs) return null;

  // Collect all required documents from airline guidance + top-level
  const allDocs = new Set(requiredDocuments || []);
  for (const guidance of airlineGuidance) {
    for (const airline of guidance.airlines || []) {
      for (const doc of airline.requiredDocuments || []) {
        allDocs.add(doc);
      }
    }
  }

  return (
    <div className="sr-secondary bg-white border border-line rounded-2xl p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="inline-flex items-center gap-2 text-xs uppercase tracking-wide font-semibold text-botanical">
          <Icon name="paw" size={16} /> Pet Travel Safety
        </p>
        {source && (
          <a
            href={
              source.startsWith("http") ? source : `https://${source}`
            }
            target="_blank"
            rel="noreferrer"
            className="text-[10px] text-botanical underline hover:text-botanical transition-colors"
          >
            Source
          </a>
        )}
      </div>

      {/* Per-pet airline eligibility */}
      {airlineGuidance.map((petGuidance, idx) => (
        <div key={petGuidance.pet || idx} className="space-y-2">
          {airlineGuidance.length > 1 && (
            <p className="text-sm font-medium text-ink-secondary">
              <Icon name="paw" size={14} className="inline" /> {petGuidance.pet || `Pet ${idx + 1}`}
            </p>
          )}

          <AirlineTable airlines={petGuidance.airlines} />

          {/* AI recommendation */}
          {petGuidance.recommendation && (
            <div className="rounded-lg bg-botanical-soft border border-line px-3 py-2">
              <p className="text-xs text-botanical">
                <Icon name="sparkle" size={14} className="inline" /> {petGuidance.recommendation}
              </p>
            </div>
          )}
        </div>
      ))}

      {/* International entry requirements */}
      <EntryRequirementsSection entry={entryRequirements} />

      {/* Required documents checklist */}
      {allDocs.size > 0 && (
        <RequiredDocumentsSection documents={[...allDocs]} />
      )}

      {/* Drive safety tips */}
      {driveTips.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
            <Icon name="map" size={14} className="inline" /> Road Trip Safety
          </p>
          <ul className="space-y-1">
            {driveTips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-ink-secondary">
                <span className="text-golden-ink flex-shrink-0 mt-0.5"><Icon name="warning" size={14} className="inline" /></span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Local ordinance tips */}
      {localTips.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
            <Icon name="pin" size={14} className="inline" /> Local Pet Tips
          </p>
          <ul className="space-y-1">
            {localTips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-ink-secondary">
                <span className="text-botanical flex-shrink-0 mt-0.5">{"\u2022"}</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Disclaimer */}
      <p className="text-[10px] text-ink-muted">
        <Icon name="warning" size={14} className="inline" /> {petSafetyDisclaimer({ hasAirlineData, hasEntryData })}
      </p>
    </div>
  );
}
