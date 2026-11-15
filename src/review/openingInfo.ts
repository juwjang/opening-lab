import { catalog, type Opening } from "../openings/catalog";

export interface GameOpening {
  name: string; eco: string;
  /** Plies of the deepest matching line (curated or Lichess); the game leaves theory at ucis[plies]. */
  plies: number;
  /** Deeper English-only Lichess line, set only when a curated (Korean) line matched too. */
  detail?: { name: string; eco: string };
}

/**
 * Deepest catalog line that is a prefix of the played UCI moves; the first entry wins ties.
 * shortcut: prefix match only, so transpositions (same position, different move order) are not recognised; upgrade by matching positions/FEN.
 */
export function matchOpening(openings: Opening[], ucis: string[]): { name: string; eco: string; plies: number } | null {
  let best: { name: string; eco: string; plies: number } | null = null;
  for (const o of openings) for (const l of o.lines) {
    if (l.moves.length > ucis.length || (best && l.moves.length <= best.plies)) continue;
    if (l.moves.every((m, i) => m === ucis[i])) best = { name: o.name, eco: o.eco, plies: l.moves.length };
  }
  return best;
}

/** Language policy: a matching curated (Korean) line wins; a strictly deeper Lichess line becomes the "세부" detail. */
export function matchGameOpening(curated: Opening[], full: Opening[], ucis: string[]): GameOpening | null {
  const c = matchOpening(curated, ucis), f = matchOpening(full, ucis);
  if (!c) return f;
  return f && f.plies > c.plies ? { ...c, plies: f.plies, detail: { name: f.name, eco: f.eco } } : c;
}

let merged: Promise<Opening[]> | undefined;
export async function detectOpening(ucis: string[]): Promise<GameOpening | null> {
  const { loadLichessCatalog } = await import("../openings/lichessCatalog");
  merged ??= loadLichessCatalog();
  try {
    return matchGameOpening(catalog.openings, await merged, ucis);
  } catch (error) {
    merged = undefined; // a failed load must not stay cached until reload
    throw error;
  }
}
