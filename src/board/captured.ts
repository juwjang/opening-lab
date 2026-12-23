import type { Color, PieceSymbol } from "chess.js";

const START = { p: 8, n: 2, b: 2, r: 2, q: 1 } as const;
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 } as const;
export type CapturedType = keyof typeof START;

/**
 * Pieces each colour has lost compared with the starting set (pawns first), and white's material lead in points.
 * shortcut: read from the board, so a promoted pawn shows as a lost pawn; walk the move history if that ever matters.
 */
export function capturedPieces(board: readonly (readonly ({ type: PieceSymbol; color: Color } | null)[])[]): { w: CapturedType[]; b: CapturedType[]; lead: number } {
  const left: Record<Color, Record<CapturedType, number>> = { w: { ...START }, b: { ...START } };
  let lead = 0;
  for (const piece of board.flat()) {
    if (!piece || piece.type === "k") continue;
    left[piece.color][piece.type] -= 1;
    lead += (piece.color === "w" ? 1 : -1) * VALUE[piece.type];
  }
  const lost = (color: Color) => (Object.keys(START) as CapturedType[]).flatMap((type) => Array<CapturedType>(Math.max(0, left[color][type])).fill(type));
  return { w: lost("w"), b: lost("b"), lead };
}
