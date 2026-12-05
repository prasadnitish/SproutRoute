// Packing checklist presenter:
// - Tracks check/uncheck state for packing progress.
// - Persists progress to localStorage across refreshes.
// - Uses content-hash item IDs so check state survives list regeneration.
// - Lets users add custom items per category (stored in localStorage).
// - readOnly (shared links): checks live only in this page, no custom items,
//   and the viewer's own saved checks are left untouched.
import { useState, useEffect, useMemo } from "react";
import {
  getPackingItemIds,
  makeItemId,
  loadPackingState,
  savePackingState,
} from "../utils/checklist";
import { Icon } from "./Icon.jsx";

const DO_FIRST_KEYWORDS = /(kid|child|baby|toddler|document|passport|id|medical|medic|prescription|rx)/i;

function isDoFirst(categoryName) {
  return DO_FIRST_KEYWORDS.test(categoryName || "");
}

function ShopPanel({ shopLinks }) {
  return (
    <div className="ml-7 mt-1 mb-2 p-3 bg-gray-50 rounded-xl border border-gray-200 print:hidden">
      <div className="flex gap-2 flex-wrap">
        {shopLinks.map(({ store, url }) => (
          <a
            key={store}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white bg-meadow-600 hover:bg-meadow-700"
            onClick={(e) => e.stopPropagation()}
          >
            {store}
          </a>
        ))}
      </div>
      <p className="text-[11px] text-gray-600 mt-2">
        SproutRoute may earn a small commission — at no extra cost to you
      </p>
    </div>
  );
}

export default function PackingChecklist({ packingList, tripId, onUpdate, readOnly = false }) {
  const storageId = readOnly ? null : tripId;
  const [state, setState] = useState(() => loadPackingState(storageId));
  const customItems = state.customs;
  const checkedItems = useMemo(() => new Set(state.checked), [state.checked]);
  const [collapsedCategories, setCollapsedCategories] = useState(() => new Set());
  const [itemName, setItemName] = useState("");
  const [categoryChoice, setCategoryChoice] = useState("");
  const [expandedShop, setExpandedShop] = useState(null);
  const [undo, setUndo] = useState(null);
  const [message, setMessage] = useState("");

  const apply = (next) => {
    setState(next);
    savePackingState(storageId, next);
    onUpdate?.(new Set(next.checked));
  };

  const validItemIds = useMemo(
    () => getPackingItemIds(packingList, customItems),
    [packingList, customItems],
  );

  // Sort categories: do-first first, then by remaining (unchecked) count desc, then original order
  const orderedCategories = useMemo(() => {
    if (!packingList?.categories) return [];
    const withCounts = packingList.categories.map((cat, originalIndex) => {
      const catCustoms = customItems[cat.name] || [];
      const all = [...cat.items, ...catCustoms];
      const remaining = all.filter(
        (it) => !checkedItems.has(makeItemId(cat.name, it.name, it.quantity)),
      ).length;
      return { cat, originalIndex, remaining, doFirst: isDoFirst(cat.name) };
    });
    return withCounts
      .slice()
      .sort((a, b) => {
        if (a.doFirst !== b.doFirst) return a.doFirst ? -1 : 1;
        if (a.remaining !== b.remaining) return b.remaining - a.remaining;
        return a.originalIndex - b.originalIndex;
      })
      .map((w) => w.cat);
  }, [packingList, customItems, checkedItems]);

  // F8: auto-collapse a category when every item in it has been checked off
  useEffect(() => {
    if (!orderedCategories.length) return;
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const cat of orderedCategories) {
        const all = [...cat.items, ...(customItems[cat.name] || [])];
        if (!all.length) continue;
        const allChecked = all.every((it) =>
          checkedItems.has(makeItemId(cat.name, it.name, it.quantity)),
        );
        if (allChecked && !next.has(cat.name)) {
          next.add(cat.name);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [orderedCategories, checkedItems, customItems]);

  const toggleItem = (itemId, category, name) => {
    const next = new Set(checkedItems);
    const wasChecked = next.delete(itemId);
    if (!wasChecked) next.add(itemId);
    setExpandedShop(null);
    setUndo({ previous: state, category });
    setMessage(wasChecked ? name + " unpacked." : name + " packed.");
    apply({ ...state, checked: [...next] });
  };

  const undoChange = () => {
    apply(undo.previous);
    setCollapsedCategories(previous => {
      const next = new Set(previous);
      next.delete(undo.category);
      return next;
    });
    setUndo(null);
    setMessage("Packing change undone.");
  };

  const toggleCategory = (categoryName) => {
    const newCollapsed = new Set(collapsedCategories);
    if (newCollapsed.has(categoryName)) newCollapsed.delete(categoryName);
    else newCollapsed.add(categoryName);
    setCollapsedCategories(newCollapsed);
  };

  const categoryName = categoryChoice || packingList?.categories?.[0]?.name;
  const handleAddCustomItem = (event) => {
    event.preventDefault();
    const name = itemName.trim();
    if (!name || !categoryName) return;
    const id = makeItemId(categoryName, name, "1");
    if (validItemIds.has(id)) {
      setMessage(name + " is already in this category.");
      return;
    }
    const item = { name, quantity: "1", reason: "Added by you", source: "custom" };
    const customs = { ...customItems, [categoryName]: [...(customItems[categoryName] || []), item] };
    apply({ ...state, customs });
    setCollapsedCategories(previous => {
      const next = new Set(previous);
      next.delete(categoryName);
      return next;
    });
    setUndo({ previous: state, category: categoryName });
    setMessage(name + " added.");
    setItemName("");
  };

  const handleRemoveCustomItem = (category, item) => {
    const customs = { ...customItems, [category]: customItems[category].filter(value => value !== item) };
    const id = makeItemId(category, item.name, item.quantity);
    apply({ checked: state.checked.filter(value => value !== id), customs });
    setUndo({ previous: state, category });
    setMessage(item.name + " removed.");
  };

  const getTotalItems = () =>
    packingList.categories.reduce(
      (sum, cat) => sum + cat.items.length + (customItems[cat.name] || []).length,
      0,
    );

  const getCheckedCount = () =>
    [...checkedItems].filter((itemId) => validItemIds.has(itemId)).length;

  const getProgress = () => {
    const total = getTotalItems();
    return total > 0 ? Math.round((getCheckedCount() / total) * 100) : 0;
  };

  const handlePrint = () => window.print();

  if (!packingList || !packingList.categories) return null;

  const progress = getProgress();
  const checkedCount = getCheckedCount();
  const totalItems = getTotalItems();

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 md:p-6">
      {/* Header */}
      <div className="flex justify-between items-start mb-3">
        <div>
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.15em] text-gray-500 inline-flex items-center gap-1.5">
            <Icon name="bag" size={12} /> Packing list
          </p>
          <h3 className="font-display text-[20px] font-bold text-gray-900 mt-1">What to pack</h3>
          <p className="text-[13px] text-gray-500 mt-0.5">
            {checkedCount} of {totalItems} items packed
          </p>
        </div>
        <button
          onClick={handlePrint}
          className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition print:hidden"
        >
          Print
        </button>
      </div>

      <div className="sr-workspace-grid">
        <div className="min-w-0 space-y-3">
          {orderedCategories.map((category) => {
            const isCollapsed = collapsedCategories.has(category.name);
            const catCustoms = customItems[category.name] || [];
            const allItems = [
              ...category.items.map((item) => ({ ...item, source: "ai" })),
              ...catCustoms,
            ];
            const categoryChecked = allItems.filter((item) =>
              checkedItems.has(makeItemId(category.name, item.name, item.quantity)),
            ).length;
            const categoryTotal = allItems.length;
            const categoryDone = categoryChecked === categoryTotal && categoryTotal > 0;
            const doFirst = isDoFirst(category.name);

            return (
              <div
                key={category.name}
                className="rounded-2xl border border-gray-200 overflow-hidden"
              >
                <button
                  onClick={() => toggleCategory(category.name)}
                  aria-expanded={!isCollapsed}
                  className={`w-full px-4 py-3 flex justify-between items-center transition-colors print:pointer-events-none ${
                    categoryDone
                      ? "bg-meadow-600 text-white"
                      : "bg-gray-50 hover:bg-gray-100"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-[13px] print:hidden ${categoryDone ? "text-white" : "text-gray-500"}`}>
                      {isCollapsed ? "\u25B8" : "\u25BE"}
                    </span>
                    <h4
                      className={`font-semibold text-[14px] truncate ${
                        categoryDone ? "text-white" : "text-gray-900"
                      }`}
                    >
                      {category.name}
                    </h4>
                    {doFirst && !categoryDone && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-100 text-amber-800 rounded-full px-2 py-0.5 flex-shrink-0">
                        Do first
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[12px] font-mono font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${
                      categoryDone ? "bg-white/20 text-white" : "bg-white text-gray-700 border border-gray-200"
                    }`}
                  >
                    {categoryChecked}/{categoryTotal}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="p-3 space-y-1.5 bg-white">
                    {allItems.map((item) => {
                      const itemId = makeItemId(category.name, item.name, item.quantity);
                      const isChecked = checkedItems.has(itemId);
                      const isCustom = item.source === "custom";

                      return (
                        <div key={itemId}>
                          <div className="flex items-center gap-1">
                            <label
                              className={`flex min-w-0 flex-1 items-start gap-3 p-2.5 rounded-xl cursor-pointer transition-all border ${
                                isChecked ? "bg-botanical-soft border-line-strong" : "bg-white border-transparent hover:bg-tonal"
                              }`}
                            >
                              <span className={`sr-pack-flip mt-0.5 inline-flex shrink-0 ${isChecked ? "is-checked" : ""}`}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleItem(itemId, category.name, item.name)}
                                  className="h-5 w-5 rounded accent-[#0F6B40]"
                                />
                              </span>
                              <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center h-[30px] w-[30px] rounded-lg bg-botanical-soft text-botanical"><Icon name={isDoFirst(category.name) ? "shield" : "bag"} size={16} /></span>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-baseline gap-1.5 flex-wrap">
                                  <span
                                    className={`text-[14px] font-semibold ${
                                      isChecked ? "line-through text-gray-600" : "text-gray-900"
                                    }`}
                                  >
                                    {item.name}
                                  </span>
                                  <span className="text-[12px] text-gray-600 shrink-0 font-mono">
                                    {"\u00D7"}{item.quantity || 1}
                                  </span>
                                  {isCustom && (
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-100 text-amber-800 rounded-full px-1.5 py-0 flex-shrink-0">
                                      Custom
                                    </span>
                                  )}
                                </div>
                                {item.reason && (
                                  <p className="text-[13px] text-gray-600 mt-0.5 leading-snug">
                                    {item.reason}
                                  </p>
                                )}
                              </div>
                            </label>
                            {!isChecked && category.name !== "Documents" && item.name !== "Daily medications" && item.shopLinks?.length > 0 && (
                              <button
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setExpandedShop(expandedShop === itemId ? null : itemId);
                                }}
                                className="min-h-11 min-w-11 inline-flex items-center gap-1 text-[12px] font-semibold text-white bg-gray-900 hover:bg-meadow-700 rounded-lg px-2.5 py-1 transition shrink-0 mt-0.5 print:hidden"
                                aria-label={`Shop for ${item.name}`}
                              >
                                Shop
                              </button>
                            )}
                            {isCustom && (
                              <button
                                onClick={(e) => {
                                  e.preventDefault();
                                  handleRemoveCustomItem(category.name, item);
                                }}
                                className="min-h-11 min-w-11 text-gray-600 hover:text-red-500 transition text-xs shrink-0 mt-1"
                                aria-label={`Remove ${item.name}`}
                              >
                                <Icon name="x" size={12} />
                              </button>
                            )}
                          </div>
                          {expandedShop === itemId && item.shopLinks?.length > 0 && (
                            <ShopPanel shopLinks={item.shopLinks} />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <aside className="sr-workspace-aside min-w-0 rounded-2xl border border-gray-200 bg-white p-4">
          <h4 className="font-display font-bold mb-2">Packing progress</h4>
          {/* Sticky progress bar (F8) */}
          <div className="pb-3">
            <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
              <div
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Packing progress"
                className="h-2 transition-all duration-500"
                style={{
                  width: `${progress}%`,
                  backgroundColor: "var(--sr-emerald-deep, #0F6B40)",
                }}
              />
            </div>
            <div className="flex items-center justify-between mt-1.5">
              <span className="text-[12px] text-gray-500">
                {progress === 100 ? "All packed" : "Keep going"}
              </span>
              <span className="text-[12px] font-mono font-semibold text-gray-700">{progress}%</span>
            </div>
          </div>

          {!readOnly && categoryName && (
            <form onSubmit={handleAddCustomItem} className="grid gap-2 mt-3 print:hidden">
              <label className="grid gap-1 text-sm font-semibold">Category
                <select value={categoryName} onChange={event => setCategoryChoice(event.target.value)} className="min-h-11 rounded-lg border border-gray-300 px-3">
                  {packingList.categories.map(category => <option key={category.name}>{category.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold">Item name
                <input value={itemName} maxLength={160} onChange={event => setItemName(event.target.value)} className="min-h-11 rounded-lg border border-gray-300 px-3" />
              </label>
              <button type="submit" disabled={!itemName.trim()} className="min-h-11 rounded-lg bg-meadow-600 text-white font-semibold disabled:opacity-50">Add item</button>
            </form>
          )}
        </aside>
      </div>
      <div className={message ? "sticky bottom-2 z-20 mx-auto mt-2 flex w-fit max-w-full items-center gap-2 rounded-xl border border-line-strong bg-botanical-soft px-3 text-botanical print:hidden" : ""}>
        <p role="status" className="py-2 text-sm">{message}</p>
        {undo && <button type="button" onClick={undoChange} className="min-h-11 px-2 font-semibold underline">Undo</button>}
      </div>
    </div>
  );
}
