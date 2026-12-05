import { navigateTabs } from "../utils/tabNavigation.js";

export default function DayTabs({ days, activeDay, onSelectDay }) {
  return (
    <div role="tablist" onKeyDown={navigateTabs} aria-label="Itinerary days" className="flex gap-2 overflow-x-auto pb-2">
      {days.map((day, i) => (
        <button
          key={i}
          role="tab"
          id={`day-tab-${i}`}
          aria-controls={`day-panel-${i}`}
          tabIndex={activeDay === i ? 0 : -1}
          aria-selected={activeDay === i}
          onClick={() => onSelectDay(i)}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer border transition whitespace-nowrap active:scale-[0.96] ${
            activeDay === i
              ? "bg-[#0F6B40] border-[#0F6B40] text-white"
              : "bg-white border-[#E1E8E2] text-[#3E5247] hover:border-[#19A95E]"
          }`}
        >
          {day.label || day.date || `Day ${i + 1}`}
        </button>
      ))}
    </div>
  );
}
