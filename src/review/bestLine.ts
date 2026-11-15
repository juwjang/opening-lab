import { Chess, type Move } from "chess.js";

/** Plays a UCI line from `fen`, stopping silently at the first illegal move. */
export function playLine(fen: string, ucis: readonly string[]): Move[] {
  const chess = new Chess(fen);
  const moves: Move[] = [];
  for (const uci of ucis) {
    try { moves.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })); } catch { break; }
  }
  return moves;
}

/** sans[i] is the i-th move; fens[0] is the start and fens[i + 1] the position after sans[i]. */
export function lineToSanFens(fen: string, ucis: readonly string[]): { sans: string[]; fens: string[] } {
  const moves = playLine(fen, ucis);
  return { sans: moves.map((m) => m.san), fens: [fen, ...moves.map((m) => m.after)] };
}
