// One rule for "the traveler asked for trains", shared by the parser, the route sanitizer and the allocator.
const RAIL_WORD = /\b(?:trains?|rail|railways?|eurostar|amtrak|shinkansen|tgv|thalys|via rail)\b/i;
const NEGATED = /\b(?:no|not|avoid|without|never|hate|skip)\b|n't\b/i;
const RAIL_IN_TEXT = new RegExp([
  String.raw`\b(?:by|via|on|take|taking|took|ride|riding)\s+(?:the\s+|a\s+)?(?:trains?|rail)\b`,
  String.raw`\btravel(?:ing|ling)?\s+(?:by|on)\s+(?:the\s+)?(?:trains?|rail)\b`,
  String.raw`\b(?:trains?|rail)\s+between\b`,
  String.raw`\b(?:eurostar|amtrak|shinkansen|rail pass|eurail|interrail)\b`,
].join("|"), "i");

/** True when any preference asks for rail and none of those entries rules it out. */
export function prefersRail(preferences) {
  return Array.isArray(preferences) && preferences.some(entry => RAIL_WORD.test(String(entry)) && !NEGATED.test(String(entry)));
}

/** True when the traveler's own text asks to go by train in a clause that does not rule trains out. */
export function textAsksForRail(text) {
  return String(text || "")
    .split(/[.;!?,\n]|\bbut\b/i)
    .some(clause => {
      const match = RAIL_IN_TEXT.exec(clause);
      return Boolean(match) && !NEGATED.test(clause.slice(0, match.index));
    });
}
