import { formatDuration } from "../../utils/formatDuration.js";
import { useState, useEffect, useRef } from "react";
import DayTabs from "../DayTabs";
import LoadingEngagement from "../LoadingEngagement";
import { Icon, weatherIconName, categoryIconName } from "../Icon.jsx";
import { canMoveItem, moveItem, moveItemToDay, removeItem, addBlockAfter } from "../../utils/planEdits.js";
import { petBadge } from "../../utils/petPresentation.js";

const BLOCK_LENGTHS = [30, 60, 90, 120];

// The edit menu for one stop: move it, move it to another day, add your own block after it, or remove it.
function StopEditMenu({ name, dayTabs, activeDay, canEarlier, canLater, onAction, onClose }) {
  const [pickingDay, setPickingDay] = useState(false);
  const menu = useRef(null);
  useEffect(() => {
    menu.current?.querySelector("button:enabled")?.focus();
  }, [pickingDay]);

  const itemClass =
    "w-full text-left px-3 py-2 text-[13px] text-gray-800 hover:bg-meadow-50 disabled:text-gray-300 disabled:hover:bg-transparent inline-flex items-center gap-2";
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        ref={menu}
        role="menu"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
        aria-label={`Edit ${name}`}
        className="absolute right-0 top-9 z-40 w-52 rounded-xl border border-gray-200 bg-white py-1"
      >
        {pickingDay ? (
          <>
            <p className="px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-gray-400">Move to</p>
            {dayTabs.map((day, index) => index !== activeDay && (
              <button key={index} type="button" role="menuitem" className={itemClass} onClick={() => onAction("day", index)}>
                Day {index + 1} &middot; {day.label}
              </button>
            ))}
          </>
        ) : (
          <>
            <button type="button" role="menuitem" className={itemClass} disabled={!canEarlier} onClick={() => onAction("earlier")}>
              Move earlier
            </button>
            <button type="button" role="menuitem" className={itemClass} disabled={!canLater} onClick={() => onAction("later")}>
              Move later
            </button>
            {dayTabs.length > 1 && (
              <button type="button" role="menuitem" className={itemClass} onClick={() => setPickingDay(true)}>
                <Icon name="calendar" size={12} /> Move to another day
              </button>
            )}
            <button type="button" role="menuitem" className={itemClass} onClick={() => onAction("block")}>
              <Icon name="plus" size={12} /> Add block after
            </button>
            <button type="button" role="menuitem" className={`${itemClass} text-red-700 hover:bg-red-50`} onClick={() => onAction("remove")}>
              <Icon name="x" size={12} /> Remove from plan
            </button>
          </>
        )}
      </div>
    </>
  );
}

function AddBlockForm({ afterName, onAdd, onCancel }) {
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(60);
  return (
    <form
      className="ml-[68px] my-1 rounded-xl border border-meadow-200 bg-meadow-50/60 p-3 flex flex-col gap-2"
      onSubmit={(e) => { e.preventDefault(); if (title.trim()) onAdd({ title, durationMinutes: minutes }); }}
    >
      <label htmlFor="add-block-title" className="text-[12px] font-semibold text-meadow-900">
        Add your own block after {afterName}
      </label>
      <input
        id="add-block-title"
        autoFocus
        value={title}
        maxLength={80}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Nap, pool time, a call"
        className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[14px] text-gray-900 outline-none focus:border-meadow-500"
      />
      <div className="flex items-center gap-2 flex-wrap">
        <label htmlFor="add-block-length" className="text-[12px] text-gray-600">Length</label>
        <select
          id="add-block-length"
          value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value))}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-[13px] text-gray-900"
        >
          {BLOCK_LENGTHS.map((length) => (
            <option key={length} value={length}>{length < 60 ? `${length} min` : `${length / 60} hr`}</option>
          ))}
        </select>
        <span className="flex-1" />
        <button type="button" onClick={onCancel} className="text-[13px] text-gray-600 hover:text-gray-900 px-2 py-1">Cancel</button>
        <button type="submit" disabled={!title.trim()} className="rounded-lg bg-meadow-600 text-white text-[13px] font-semibold px-3 py-1.5 hover:bg-meadow-700 disabled:opacity-40">
          Add block
        </button>
      </div>
    </form>
  );
}

function Stars({ rating }) {
  if (!rating) return null;
  const full = Math.floor(rating);
  const half = rating - full >= 0.5;
  return (
    <span className="text-[12px] text-amber-500 inline-flex items-center gap-0.5">
      {"\u2605".repeat(full)}{half ? "\u00BD" : ""}
      <span className="text-gray-400 ml-0.5">{rating}</span>
    </span>
  );
}

function PriceLevel({ level }) {
  if (level == null) return null;
  const symbols = "$".repeat(Math.max(1, level));
  return <span className="text-[11px] text-gray-400">{symbols}</span>;
}

function PetBadge({ petFriendly, hasPets, onOpenSafety }) {
  if (!hasPets) return null;
  const badge = petBadge(petFriendly);
  if (badge?.tone === "check") {
    // The flag is the planner's guess, so it reads as a prompt, not a confirmation.
    return (
      <span
        title="Not confirmed with the venue. Check its pet rules before you go."
        className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold uppercase tracking-wider bg-gray-100 text-gray-700 rounded-full px-2 py-0.5"
      >
        <Icon name="paw" size={10} /> {badge.label}
      </span>
    );
  }
  if (badge?.tone === "warn") {
    return (
      <button
        onClick={(e) => { e.stopPropagation(); onOpenSafety?.(); }}
        className="relative z-10 inline-flex items-center gap-1 text-[11px] font-mono font-semibold uppercase tracking-wider bg-amber-50 text-amber-700 rounded-full px-2 py-0.5 hover:bg-amber-100 transition"
      >
        <Icon name="warning" size={10} /> {badge.label}
      </button>
    );
  }
  return null;
}

function DaycareSuggestion({ onOpenSafety }) {
  return (
    <button
      onClick={onOpenSafety}
      className="w-full flex gap-3 p-3 rounded-xl border border-amber-200 bg-amber-50/60 text-left hover:bg-amber-50 transition"
    >
      <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 inline-flex items-center justify-center flex-shrink-0">
        <Icon name="paw" size={14} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold text-amber-900">Pet daycare suggested</p>
        <p className="text-[13px] text-amber-800 mt-0.5 leading-snug">
          This day has several no-pet activities. Check safety tab for daycare options.
        </p>
      </div>
    </button>
  );
}


function ActivityCard({ activity, onTap, hasPets, onOpenSafety, index = 0 }) {
  const isMeal = activity.isMeal || activity.status === "meal";
  const isClosed = activity.status === "closed";
  const isPetSpot = activity.petFriendly === true;
  const name = activity.name || activity.title || "Activity";
  const iconName = isMeal ? "food" : categoryIconName(activity.category);
  const enriched = activity.enriched;
  const [failedPhoto, setFailedPhoto] = useState(null);
  const photoUrl = enriched?.photos?.[0] !== failedPhoto ? enriched?.photos?.[0] : null;
  const budColor = isMeal
    ? "bg-[#F4A61D] text-[#102018]"
    : isPetSpot
      ? "bg-[#FFEDE7] text-[#9E2B0E]"
      : "bg-[#E5FAEE] text-[#0F6B40]";

  return (
    <div
      style={{ "--leaf-index": index }}
      className={`sr-leaf-card relative flex gap-3 p-3.5 border cursor-pointer ${
        isClosed
          ? "border-[#C2D0C5] bg-[#FEEEEE] opacity-80"
          : isMeal
            ? "border-[#F4A61D] bg-[#FFF5D6] hover:border-[#F4A61D]"
            : "border-[#E1E8E2] bg-white hover:border-[#19A95E]"
      }`}
    >
      <span className={`sr-leaf-bud ${budColor}`} aria-hidden="true">
        {index + 1}
      </span>
      {/* Timeline / visual duotone tile rail */}
      <div className="flex flex-col items-center flex-shrink-0 w-14">
        {activity.scheduledStart && (
          <span className={`text-[13px] font-semibold ${isMeal ? "text-[#7A4A00]" : "text-[#0F6B40]"}`}>
            {activity.scheduledStart}
          </span>
        )}
        <div className={`w-[38px] h-[38px] rounded-xl flex items-center justify-center mt-1 overflow-hidden ${
          photoUrl
            ? ""
            : isMeal
              ? "bg-[#FFF5D6] text-[#7A4A00]"
              : isPetSpot
                ? "bg-[#FFEDE7] text-[#9E2B0E]"
                : "bg-[#E5FAEE] text-[#0F6B40]"
        }`}>
          {photoUrl ? (
            <img src={photoUrl} onError={() => setFailedPhoto(photoUrl)} alt="" className="w-full h-full object-cover rounded-xl" />
          ) : (
            <Icon name={iconName} size={18} />
          )}
        </div>
        {activity.scheduledEnd && (
          <span className="text-[11px] text-[#5C6E63] mt-1">{activity.scheduledEnd}</span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {isMeal && activity.mealType && (
          <span className="inline-block text-[11px] font-mono font-bold uppercase tracking-wider bg-[#FFF5D6] text-[#7A4A00] rounded px-2 py-0.5 mb-1">
            {activity.mealType}
          </span>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" disabled={!onTap} onClick={() => onTap?.(activity)} aria-label={onTap ? `View details for ${name}` : name} className={`sr-stop-trigger text-left font-semibold text-[15px] leading-tight ${isClosed ? "text-red-700 line-through" : "text-gray-900"}`}>
            {name}
          </button>
          {enriched && <Stars rating={enriched.rating} />}
          {enriched && <PriceLevel level={enriched.priceLevel} />}
          <PetBadge petFriendly={activity.petFriendly} hasPets={hasPets} onOpenSafety={onOpenSafety} />
        </div>

        {/* Category chip */}
        {!isMeal && activity.category && (
          <span className="inline-block text-[11px] font-mono font-semibold uppercase tracking-wider bg-meadow-50 text-meadow-700 rounded-full px-2 py-0.5 mt-1 capitalize">
            {String(activity.category).replace(/_/g, " ")}
          </span>
        )}

        {isMeal && activity.cuisine && (
          <span className="inline-block text-[11px] font-mono font-semibold uppercase tracking-wider bg-amber-100 text-amber-800 rounded-full px-2 py-0.5 mt-1">
            {activity.cuisine}
          </span>
        )}
        {isMeal && activity.note && (
          <p className="text-[13px] text-amber-800/90 mt-1">{activity.note}</p>
        )}

        {/* Description — promoted to 13px content floor (F6) */}
        {activity.description && !isMeal && (
          <p className="text-[13px] text-gray-600 mt-1 line-clamp-2 leading-snug">
            {activity.description}
          </p>
        )}

        {/* Why this fits — body copy, not metadata (F6) */}
        {activity.whyRecommended && !isMeal && (
          <p className="text-[13px] text-meadow-800 mt-1 line-clamp-2 leading-snug">
            <span className="font-semibold">Why this fits: </span>
            {activity.whyRecommended}
          </p>
        )}

        {/* Secondary metadata row — kept at 12-13px, no longer below floor */}
        {(enriched?.address || activity.openingHours) && (
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
            {enriched?.address && (
              <p className="text-[12px] text-gray-500 inline-flex items-center gap-1 truncate max-w-full">
                <Icon name="pin" size={11} className="text-gray-400" />
                <span className="truncate">{enriched.address}</span>
              </p>
            )}
            {activity.openingHours && (
              <p className="text-[12px] text-gray-500 inline-flex items-center gap-1">
                <Icon name="clock" size={11} className="text-gray-400" /> Open {activity.openingHours}
              </p>
            )}
          </div>
        )}

        {activity.warning && (
          <p className="text-[13px] text-amber-700 font-medium mt-1 inline-flex items-center gap-1">
            <Icon name="warning" size={12} /> {activity.warning}
          </p>
        )}

        {activity.duration && !isMeal && (
          <span className="inline-block text-[11px] font-mono font-semibold uppercase tracking-wider bg-[#F2F5F1] text-[#3E5247] rounded-full px-2.5 py-0.5 mt-1.5">
            {formatDuration(activity.duration)}
          </span>
        )}
      </div>
    </div>
  );
}

function TripTips({ tips }) {
  if (!tips || tips.length === 0) return null;
  return (
    <details className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
      <summary className="cursor-pointer text-sm font-semibold text-amber-900">
        Trip tips ({tips.length})
      </summary>
      <ul className="space-y-1.5">
        {tips.map((tip, i) => (
          <li key={i} className="flex gap-2 text-[13px] text-gray-800 leading-snug">
            <span className="text-amber-500 flex-shrink-0 mt-0.5">
              <Icon name="circle" size={4} />
            </span>
            <span>{tip}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function ItineraryTile({
  dailyItinerary,
  scheduledItinerary,
  forecast,
  onActivityTap,
  onDayChange,
  initialDay = 0,
  hasPets = false,
  totalChunks = 1,
  receivedChunks = 1,
  tips = [],
  destination = "",
  tripDuration = 0,
  childCount = 0,
  onOpenSafety,
  isItineraryComplete = false,
  onEditPlan,
  onUndoPlanEdit,
  onResetPlanEdits,
  canUndo = false,
  isEdited = false,
}) {
  const [activeDay, setActiveDay] = useState(initialDay);
  const [menuFor, setMenuFor] = useState(null);
  const menuTrigger = useRef(null);
  const [blockAfter, setBlockAfter] = useState(null);
  const [editStatus, setEditStatus] = useState("");
  const [editRefused, setEditRefused] = useState("");
  const TOO_LATE = "That change would push a stop past midnight, so the plan was left as it is.";

  const handleDayChange = (dayIndex) => {
    setActiveDay(dayIndex);
    setMenuFor(null);
    setBlockAfter(null);
    setEditRefused("");
    const days = scheduledItinerary || dailyItinerary;
    if (days && onDayChange) {
      const day = days[dayIndex];
      const activities = day?.scheduled || day?.activities || day?.items || [];
      onDayChange(activities, day, dayIndex);
    }
  };

  const days = scheduledItinerary || dailyItinerary;

  // Keep the day map in step when the plan arrives or is edited, without leaving the day being viewed.
  useEffect(() => {
    if (days?.length > 0 && onDayChange) {
      const index = Math.min(activeDay, days.length - 1);
      const day = days[index];
      onDayChange(day?.scheduled || day?.activities || day?.items || [], day, index);
    }
  }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!days || days.length === 0) {
    if (isItineraryComplete) {
      return (
        <div className="bg-white border border-gray-200 rounded-2xl p-5">
          <p className="text-sm font-semibold text-gray-900">No itinerary data yet</p>
          <p className="mt-1 text-sm text-gray-500">
            We could not build a day-by-day plan for this request. Try adjusting the destination, dates, or trip details.
          </p>
        </div>
      );
    }

    return (
      <LoadingEngagement
        destination={destination}
        duration={tripDuration}
        childCount={childCount}
      />
    );
  }

  const isScheduled = !!scheduledItinerary;
  // The parent passes onEditPlan only once the plan is final: stream updates would overwrite an earlier edit.
  const canEdit = !!onEditPlan && isScheduled;

  const applyEdit = (action, itemIndex, value) => {
    const name = activities[itemIndex]?.name || activities[itemIndex]?.title || "Stop";
    setMenuFor(null);
    if (action === "block") return setBlockAfter(itemIndex);
    const edits = {
      earlier: [(d) => moveItem(d, activeDay, itemIndex, -1), `${name} moved earlier.`],
      later: [(d) => moveItem(d, activeDay, itemIndex, 1), `${name} moved later.`],
      day: [(d) => moveItemToDay(d, activeDay, itemIndex, value), `${name} moved to day ${value + 1}.`],
      remove: [(d) => removeItem(d, activeDay, itemIndex), `${name} removed from the plan.`],
    };
    const [edit, message] = edits[action];
    if (edit(days) === days) return setEditRefused(TOO_LATE);
    setEditRefused("");
    onEditPlan(edit);
    setEditStatus(message);
  };

  const formatDayLabel = (dateStr, index) => {
    if (!dateStr) return `Day ${index + 1}`;
    try {
      const d = new Date(dateStr + "T12:00:00");
      const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
      const month = d.toLocaleDateString("en-US", { month: "short" });
      const dayNum = d.getDate();
      return `${dayName}, ${month} ${dayNum}`;
    } catch { return dateStr; }
  };

  const dayTabs = days.map((day, i) => ({
    label: formatDayLabel(day.date, i),
    date: day.date,
  }));

  const currentDay = days[activeDay] || days[0];
  const activities = isScheduled
    ? (currentDay?.scheduled || [])
    : (currentDay?.activities || currentDay?.items || []);
  const dayForecast = forecast?.[activeDay];
  const warnings = isScheduled ? (currentDay?.warnings || []) : [];

  const dayCondition =
    dayForecast?.conditions ?? dayForecast?.condition ?? dayForecast?.shortForecast ?? "";
  const dayHi = dayForecast?.high ?? dayForecast?.highTemp ?? dayForecast?.temperature;
  const dayLo = dayForecast?.low ?? dayForecast?.lowTemp;

  return (
    <section className="min-w-0 bg-white border border-gray-200 rounded-2xl p-4">
      {/* Label */}
      <div className="flex items-center justify-between mb-3">
        <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.15em] text-gray-500 inline-flex items-center gap-1.5">
          <Icon name="calendar" size={12} /> Itinerary
        </p>
        {isScheduled && (
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider bg-meadow-50 text-meadow-700 rounded-full px-2 py-0.5 inline-flex items-center gap-1">
            <Icon name="clock" size={10} /> Suggested times
          </span>
        )}
      </div>

      <DayTabs days={dayTabs} activeDay={activeDay} onSelectDay={handleDayChange} />

      <div role="tabpanel" id={`day-panel-${activeDay}`} aria-labelledby={`day-tab-${activeDay}`} tabIndex={0}>
        {activeDay === 0 && <TripTips tips={tips} />}

        {totalChunks > 1 && receivedChunks < totalChunks && (
          <div className="flex items-center gap-2 mt-2 mb-1 text-[12px] text-meadow-700">
            <span className="inline-block w-3 h-3 border-2 border-meadow-500 border-t-transparent rounded-full animate-spin" />
            Loading more days ({receivedChunks}/{totalChunks})…
          </div>
        )}

        {/* Day header — weather folded in (F4) */}
        <div className="flex items-center justify-between gap-2 mt-3 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            {currentDay.date && (
              <span className="text-[14px] font-semibold text-gray-800 truncate">
                {formatDayLabel(currentDay.date, activeDay)}
              </span>
            )}
          </div>
          {dayForecast && (
            <div className="flex items-center gap-1.5 text-[12px] text-gray-600 whitespace-nowrap">
              <Icon name={weatherIconName(dayCondition)} size={14} className="text-gray-500" />
              {dayHi != null && (
                <span className="font-semibold">
                  {dayHi}&deg;
                  {dayLo != null && <span className="text-gray-400 font-normal">/{dayLo}&deg;</span>}
                </span>
              )}
              {dayCondition && <span className="text-gray-500">{dayCondition}</span>}
            </div>
          )}
        </div>

        {currentDay.notes && (
          <div className="bg-meadow-50 border border-meadow-200 rounded-xl p-3 mb-3 inline-flex items-start gap-2 w-full">
            <Icon name="pin" size={14} className="text-meadow-700 mt-0.5" />
            <p className="text-[13px] text-meadow-900 font-medium leading-snug">{currentDay.notes}</p>
          </div>
        )}

        {warnings.filter((w) => w.type === "closed").length > 0 && (
          <div className="bg-red-50 border border-red-100 rounded-lg p-2 mb-2 inline-flex items-center gap-2 w-full">
            <Icon name="warning" size={13} className="text-red-600" />
            <p className="text-[13px] text-red-700 font-medium">
              {warnings.filter((w) => w.type === "closed").length} activity(ies) closed on this day
            </p>
          </div>
        )}

        {hasPets && activities.filter((a) => a.petFriendly === false).length >= 2 && (
          <div className="mb-2">
            <DaycareSuggestion onOpenSafety={onOpenSafety} />
          </div>
        )}

        {canEdit && isEdited && (
          <div className="mb-2 flex items-center gap-3 flex-wrap rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
            <p className="flex-1 text-[13px] text-gray-700" role="status" aria-live="polite">
              {editStatus || "You changed this plan."}
            </p>
            {canUndo && (
              <button type="button" onClick={() => { onUndoPlanEdit(); setEditStatus("Last change undone."); }} className="text-[13px] font-semibold text-meadow-700 hover:text-meadow-800">
                Undo
              </button>
            )}
            <button type="button" onClick={() => { onResetPlanEdits(); setBlockAfter(null); setEditStatus(""); }} className="text-[13px] font-semibold text-gray-600 hover:text-gray-900">
              Back to original plan
            </button>
          </div>
        )}

        {canEdit && editRefused && (
          <p role="alert" className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
            {editRefused}
          </p>
        )}

        {/* Living Vine Timeline — key={activeDay} replays deliberate 850ms vine + 620ms 3D leaf unfurl */}
        <div key={`vine-day-${activeDay}`} className={activities.length > 0 ? "sr-vine-stage space-y-3 mt-1" : "space-y-2 mt-1"}>
          {activities.length > 0 && (
            <svg className="sr-vine-stem h-[calc(100%-24px)]" viewBox="0 0 28 420" preserveAspectRatio="none" aria-hidden="true">
              <path className="sr-vine-path" d="M14 0 C 6 70, 22 150, 14 230 C 6 310, 20 365, 14 420" />
            </svg>
          )}
          {activities.map((activity, i) => {
            const stopName = activity.name || activity.title || "Stop";
            return (
              <div key={i}>
                <div className="relative flex items-start gap-1">
                  <div className="flex-1 min-w-0">
                    <ActivityCard
                      index={i}
                      activity={activity}
                      onTap={activity.isCustom ? undefined : onActivityTap}
                      hasPets={hasPets}
                      onOpenSafety={onOpenSafety}
                    />
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={(event) => {
                        menuTrigger.current = event.currentTarget;
                        setMenuFor(menuFor === i ? null : i);
                      }}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === i}
                      aria-label={`Edit ${stopName}`}
                      className="mt-2 w-8 h-8 flex-shrink-0 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-meadow-700 hover:bg-meadow-50 transition"
                    >
                      <Icon name="pencil" size={14} />
                    </button>
                  )}
                  {canEdit && menuFor === i && (
                    <StopEditMenu
                      name={stopName}
                      dayTabs={dayTabs}
                      activeDay={activeDay}
                      canEarlier={canMoveItem(days, activeDay, i, -1)}
                      canLater={canMoveItem(days, activeDay, i, 1)}
                      onAction={(action, value) => applyEdit(action, i, value)}
                      onClose={() => {
                        setMenuFor(null);
                        menuTrigger.current?.focus();
                      }}
                    />
                  )}
                </div>
                {canEdit && blockAfter === i && (
                  <AddBlockForm
                    afterName={stopName}
                    onCancel={() => setBlockAfter(null)}
                    onAdd={(block) => {
                      setBlockAfter(null);
                      if (addBlockAfter(days, activeDay, i, block) === days) return setEditRefused(TOO_LATE);
                      setEditRefused("");
                      onEditPlan((d) => addBlockAfter(d, activeDay, i, block));
                      setEditStatus(`${block.title.trim()} added after ${stopName}.`);
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>

        {activities.length > 0 && !activities.every((a) => a.isMeal) && (
          <p className="text-[12px] text-gray-400 text-center mt-3">
            &uarr; Tap any activity for details{canEdit ? ". Use the pencil to move or remove a stop." : ""}
          </p>
        )}
      </div>
      {dayTabs.map((_, i) => i !== activeDay && <div key={i} role="tabpanel" id={`day-panel-${i}`} aria-labelledby={`day-tab-${i}`} hidden />)}
    </section>
  );
}
