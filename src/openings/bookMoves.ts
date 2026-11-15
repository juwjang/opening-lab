import type { Opening } from "./catalog";

/**
 * Book = a position that is heavily branched in the catalog: at least `minExtensions` catalog lines continue past it.
 * Real theory keeps branching (2.f4 has ~190 continuations); a one-off named leaf such as 2.f4 Nf6 has none, so it is not book.
 * Keys are space-joined UCI prefixes.
 */
export function buildBookSet(openings: Opening[], minExtensions = 2): Set<string> {
  const counts = new Map<string, number>();
  for (const opening of openings) for (const line of opening.lines) {
    for (let i = 1; i < line.moves.length; i++) {
      const key = line.moves.slice(0, i).join(" ");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return new Set([...counts].filter(([, n]) => n >= minExtensions).map(([key]) => key));
}

/** book[i] is true while the game, through ply i, is still inside the book set; stops at the first miss. */
export function bookPlies(ucis: string[], book: Set<string>): boolean[] {
  const out: boolean[] = [];
  let inBook = true;
  for (let i = 0; i < ucis.length; i++) {
    inBook = inBook && book.has(ucis.slice(0, i + 1).join(" "));
    out.push(inBook);
  }
  return out;
}
