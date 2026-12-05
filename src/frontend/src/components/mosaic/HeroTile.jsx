import { Icon, weatherIconName } from "../Icon.jsx";
import { showsChildAges } from "../../utils/childAges.js";

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function HeroTile({ tripData, parsedInput, onEdit, hideTravelers = false }) {
  const destination =
    tripData?.parsed?.destination || parsedInput?.destination || "Your Trip";
  const startDate = tripData?.parsed?.startDate || parsedInput?.startDate;
  const endDate = tripData?.parsed?.endDate || parsedInput?.endDate;
  const adults = tripData?.parsed?.adults || parsedInput?.adults || 2;
  const childrenAges =
    tripData?.parsed?.childrenAges || parsedInput?.childrenAges || [];
  const vibe = tripData?.parsed?.vibe || parsedInput?.vibe;
  const weather = tripData?.weather?.forecast?.[0];
  const condition = weather?.conditions || weather?.condition || weather?.shortForecast;
  const pets = tripData?.parsed?.pets || parsedInput?.pets || tripData?.trip?.pets || [];

  let durationLabel = "";
  if (startDate && endDate) {
    const ms = new Date(endDate) - new Date(startDate);
    const days = Math.max(1, Math.ceil(ms / 86400000) + 1);
    durationLabel = `${days} day${days !== 1 ? "s" : ""}`;
  }

  const tags = [];
  if (vibe) tags.push(vibe);
  if (childrenAges.length > 0) tags.push("Family");
  // Destination country alone does not establish whether travel is domestic.

  const dateLine = [
    startDate && formatDate(startDate),
    endDate ? `\u2013 ${formatDate(endDate)}` : "",
    durationLabel ? `\u00B7 ${durationLabel}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const peopleLine =
    `${adults} adult${adults !== 1 ? "s" : ""}` +
    (childrenAges.length > 0
      ? ` \u00B7 ${childrenAges.length} kid${childrenAges.length !== 1 ? "s" : ""}${
          showsChildAges(tripData?.parsed || parsedInput) ? `, age${childrenAges.length !== 1 ? "s" : ""} ${childrenAges.join(" & ")}` : ""
        }`
      : "");

  return (
    <section className="bg-white border border-[#E1E8E2] rounded-2xl px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
          <h2 className="font-display font-bold text-[20px] md:text-[22px] leading-tight tracking-tight text-[#102018]">
            {destination}
          </h2>
          {dateLine && (
            <span className="sr-stamp">
              <Icon name="calendar" size={11} />
              {dateLine}
            </span>
          )}
          {condition && <span className="inline-flex items-center gap-1 text-[12px] font-semibold bg-[#E6F6FE] text-[#075985] rounded-full px-2.5 py-0.5">
            <Icon name={weatherIconName(condition)} size={12} /> {condition}
          </span>}
          {!hideTravelers && (
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold bg-[#FFF5D6] text-[#7A4A00] rounded-full px-2.5 py-0.5">
              <Icon name="kids" size={11} />
              {peopleLine}
            </span>
          )}
          {!hideTravelers && pets.length > 0 && (
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold bg-[#FFEDE7] text-[#9E2B0E] rounded-full px-2.5 py-0.5">
              <Icon name="paw" size={11} />
              {pets.length === 1 ? (pets[0].species || pets[0].type || "Pet") : `${pets.length} pets`} along
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="hidden sm:inline-flex items-center bg-[#E5FAEE] text-[#0F6B40] rounded-full px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider"
            >
              {tag}
            </span>
          ))}
          {onEdit && (
            <button
              onClick={onEdit}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3E5247] hover:text-[#0F6B40] border border-[#C2D0C5] hover:bg-[#F2F5F1] rounded-lg px-2.5 py-1 cursor-pointer transition"
              aria-label="Edit trip"
            >
              <Icon name="pencil" size={11} /> Edit
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
