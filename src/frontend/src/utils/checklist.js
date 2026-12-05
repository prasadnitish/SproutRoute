/**
 * Checklist utilities — content-hash IDs survive list regeneration.
 *
 * IDs are derived from category name + item name + quantity so that
 * re-generated lists with the same items preserve check state, even if
 * the item order within a category changes.
 *
 * Custom items and checks are scoped to the generated or restored trip.
 */

/**
 * Generate a stable item ID from its content — not its position.
 * Format: "<categoryName>||<itemName>||<quantity>"
 * Characters are lowercased + trimmed for resilience to minor AI wording changes.
 */
export function makeItemId(categoryName, itemName, quantity = "") {
  const cat = (categoryName || "").toLowerCase().trim();
  const name = (itemName || "").toLowerCase().trim();
  const qty = String(quantity || "").toLowerCase().trim();
  return `${cat}||${name}||${qty}`;
}

/**
 * Get all valid item IDs from a packing list (AI-generated + custom).
 * Returns a Set of content-hash IDs.
 */
export function getPackingItemIds(packingList, customItems = {}) {
  if (!packingList?.categories) return new Set();

  const ids = new Set();
  packingList.categories.forEach((category) => {
    // AI-generated items
    category.items.forEach((item) => {
      ids.add(makeItemId(category.name, item.name, item.quantity));
    });
    // Custom items for this category
    const customs = customItems[category.name] || [];
    customs.forEach((item) => {
      ids.add(makeItemId(category.name, item.name, item.quantity));
    });
  });
  return ids;
}

/**
 * Filter saved checked IDs to only those that exist in the current list.
 * Drops stale IDs from previous list versions.
 */
export function filterCheckedItems(checkedItemIds, validItemIds) {
  return checkedItemIds.filter((itemId) => validItemIds.has(itemId));
}

// Anonymous legacy keys contain no trip identifier. Leave them intact.
export function loadPackingState(tripId, storage) {
  const empty = { checked: [], customs: {} };
  if (!tripId) return empty;
  try {
    const saved = JSON.parse((storage ?? localStorage).getItem("sprout:packing:" + tripId));
    if (!saved || !Array.isArray(saved.checked) || !saved.customs || typeof saved.customs !== "object") return empty;
    const customs = Object.fromEntries(Object.entries(saved.customs)
      .filter(([, items]) => Array.isArray(items))
      .map(([category, items]) => [category, items.filter(item => item?.source === "custom" && typeof item.name === "string")]));
    return { checked: saved.checked.filter(id => typeof id === "string"), customs };
  } catch {
    return empty;
  }
}

export function savePackingState(tripId, state, storage) {
  if (!tripId) return;
  try {
    (storage ?? localStorage).setItem("sprout:packing:" + tripId, JSON.stringify(state));
  } catch {
    // The checklist remains usable when browser storage is unavailable.
  }
}
