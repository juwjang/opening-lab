import { averageAccuracy } from "./accuracy";
import type { ReviewedMove } from "./types";

export type Phase = "opening" | "middlegame" | "endgame";
export const PHASES: readonly Phase[] = ["opening", "middlegame", "endgame"];

const VALUE: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };
const START_MINORS = ["b1", "c1", "f1", "g1", "b8", "c8", "f8", "g8"];
export const OPENING_MAX_PLIES = 20;
export const ENDGAME_MAX_MATERIAL = 13;
const UNDEVELOPED_MIN = 4;

function board(fen: string): Map<string, string> {
  const out = new Map<string, string>();
  fen.split(" ")[0].split("/").forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else out.set(String.fromCharCode(97 + f++) + (8 - r), ch);
    }
  });
  return out;
}

/**
 * Phase of each ply, judged on the position AFTER that ply (positions[i + 1]); the phase never goes backwards.
 * - endgame: once each side's non-pawn material (N/B=3, R=5, Q=9) is <= 13 (e.g. R+R+minor, or Q+minor).
 * - opening: plies before ply 20 (10 moves each) while the move is a book move OR at least 4 minor pieces
 *   (both sides together) still stand on their start squares.
 * - middlegame: everything else.
 */
export function plyPhases(positions: string[], book: boolean[] = []): Phase[] {
  const out: Phase[] = [];
  let phase: Phase = "opening";
  for (let i = 0; i + 1 < positions.length; i++) {
    const squares = board(positions[i + 1]);
    const material = { w: 0, b: 0 };
    for (const piece of squares.values()) {
      const v = VALUE[piece.toLowerCase()];
      if (v) material[piece === piece.toUpperCase() ? "w" : "b"] += v;
    }
    if (phase !== "endgame" && material.w <= ENDGAME_MAX_MATERIAL && material.b <= ENDGAME_MAX_MATERIAL) phase = "endgame";
    else if (phase === "opening") {
      const undeveloped = START_MINORS.filter((sq) => (sq[1] === "1" ? /[NB]/ : /[nb]/).test(squares.get(sq) ?? "")).length;
      if (i >= OPENING_MAX_PLIES || !(book[i] || undeveloped >= UNDEVELOPED_MIN)) phase = "middlegame";
    }
    out.push(phase);
  }
  return out;
}

/** Average accuracy per side and phase; undefined when that side made no move in the phase. */
export function phaseAccuracy(moves: ReviewedMove[], phases: Phase[]): Record<"w" | "b", Record<Phase, number | undefined>> {
  const result = { w: {} as Record<Phase, number | undefined>, b: {} as Record<Phase, number | undefined> };
  for (const c of ["w", "b"] as const) for (const p of PHASES) {
    result[c][p] = averageAccuracy(moves.filter((m) => m.color === c && phases[m.ply] === p).map((m) => m.accuracy));
  }
  return result;
}
