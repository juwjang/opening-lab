export type NavKey = "ArrowDown" | "ArrowUp" | "Home" | "End";

/** Next highlighted index; stops at the ends (no wrap). -1 when empty. */
export function nextIndex(count: number, current: number, key: NavKey): number {
  if (count <= 0) return -1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (current < 0) return key === "ArrowDown" ? 0 : count - 1;
  const next = current + (key === "ArrowDown" ? 1 : -1);
  return Math.min(count - 1, Math.max(0, next));
}

/**
 * Type-ahead (APG): a single letter, or the same letter repeated, cycles through items starting with
 * it, beginning after `current`; a longer buffer keeps the current item if it still matches.
 */
export function typeAheadIndex(labels: string[], current: number, text: string): number {
  let needle = text.trim().toLowerCase();
  if (!needle) return -1;
  const cycle = [...needle].every((ch) => ch === needle[0]);
  if (cycle) needle = needle[0];
  const first = cycle ? 1 : 0;
  for (let step = first; step < labels.length + first; step += 1) {
    const i = (((current + step) % labels.length) + labels.length) % labels.length;
    if (labels[i].trim().toLowerCase().startsWith(needle)) return i;
  }
  return -1;
}

/** Open below unless it does not fit and there is more room above. */
export function placement(
  anchor: { top: number; bottom: number },
  viewportHeight: number,
  listHeight: number,
  gap = 4,
): { above: boolean; maxHeight: number } {
  const below = Math.max(0, viewportHeight - anchor.bottom - gap);
  const over = Math.max(0, anchor.top - gap);
  const above = below < listHeight && over > below;
  return { above, maxHeight: Math.min(listHeight, above ? over : below) };
}
