import { Chess, type Color } from "chess.js";

export interface CheckmateInfo {
  loserColor: Color;
  loserKing: string;
  winnerKing: string;
}

/** The side to move in a checkmate is the loser. Null if not mate or FEN invalid; never throws. */
export function checkmateInfo(fen: string): CheckmateInfo | null {
  try {
    const chess = new Chess(fen);
    if (!chess.isCheckmate()) return null;
    const kings: Partial<Record<Color, string>> = {};
    for (const row of chess.board())
      for (const p of row) if (p?.type === "k") kings[p.color] = p.square;
    const loserColor = chess.turn();
    const loserKing = kings[loserColor];
    const winnerKing = kings[loserColor === "w" ? "b" : "w"];
    return loserKing && winnerKing ? { loserColor, loserKing, winnerKing } : null;
  } catch {
    return null;
  }
}
