const TURNS =
  /\bTurns?\s+(\d+(?:\s*(?:,\s*(?:and\s+)?|and\s+|to\s+|[-–]\s*)\s*\d+)*)/g;

/** A corner that has gone, or one at another circuit: neither is on this map. */
const NOT_ON_THIS_MAP = /^\s*(?:\w+\s+)?was removed|^ at [A-Z]/;

/** "5", "9-10", "9, 10 and 11", "1 to 3" as separate corner numbers. */
function cornerNumbers(text: string): string[] {
  const numbers: string[] = [];
  for (const part of text.split(/\s*,\s*(?:and\s+)?|\s+and\s+/)) {
    const [first, last] = part.split(/\s*(?:to|[-–])\s*/).map(Number);
    for (let n = first; n <= (last ?? first); n += 1) {
      numbers.push(String(n));
    }
  }
  return numbers;
}

/**
 * The corners a paragraph talks about, by number ("Turns 9 and 10") or by name
 * ("the Hammerhead"), so the drawing beside it can point at them.
 */
export function cornerMentions(
  text: string,
  named: readonly (readonly [string, string])[],
): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(TURNS)) {
    if (NOT_ON_THIS_MAP.test(text.slice(match.index + match[0].length))) {
      continue;
    }
    for (const corner of cornerNumbers(match[1])) {
      found.add(corner);
    }
  }
  for (const [turns, name] of named) {
    if (text.includes(name)) {
      for (const corner of cornerNumbers(turns)) {
        found.add(corner);
      }
    }
  }
  return [...found];
}
