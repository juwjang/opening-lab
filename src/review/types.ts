import type { PrimaryClass } from "../analysis/classifyMove";

export interface ReviewedMove {
  ply: number;
  san: string;
  uci: string;
  color: "w" | "b";
  primary: PrimaryClass;
  forced: boolean;
  secondary?: "Mistake" | "Blunder";
  /** Opening-book move; optional so reviews saved before this field stay valid. */
  book?: boolean;
  loss: number;
  bestUci: string;
  bestSan: string;
  accuracy: number;
  /** Engine best line from the position before this move (UCI, up to 6 plies, first = bestUci). Optional so older reviews stay valid. */
  bestPv?: string[];
  /** Engine line after the played move (UCI, up to 4 plies). Optional like bestPv. */
  playedPv?: string[];
  /** Engine score after this move from White's point of view (cp: + = White better; mate: + = White mates, - = Black mates, |value| = moves). Optional so older reviews stay valid. */
  eval?: { type: "cp" | "mate"; value: number };
}

export interface GameReview {
  version: 1;
  depth: number;
  plyCount: number;
  analyzedAt: string;
  /** Engine score of the starting position, White's view (set only when it was searched). */
  startEval?: { type: "cp" | "mate"; value: number };
  moves: ReviewedMove[];
  accuracy: { w?: number; b?: number };
}

export const PRIMARY_CLASSES: readonly PrimaryClass[] = ["Brilliant", "Great", "Best", "Excellent", "Good", "Inaccuracy", "Mistake", "Miss", "Blunder"];
