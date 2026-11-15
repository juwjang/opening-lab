import { Chess } from "chess.js";
import type { Score } from "../analysis/classifyMove";

export interface ReplayedMove { uci: string; san: string; color: "w" | "b" }
export interface ReplayedGame { positions: string[]; moves: ReplayedMove[]; over: boolean; finalScore?: Score }

export function replayPgn(pgn: string): ReplayedGame | null {
  const chess = new Chess();
  // older saves ended with two result tokens ("... Be6# * 0-1"), which chess.js rejects
  try { chess.loadPgn(pgn.replace(/(\s+(\*|1-0|0-1|1\/2-1\/2)){2,}\s*$/, (m) => " " + m.trim().split(/\s+/).pop())); } catch { return null; }
  const history = chess.history({ verbose: true });
  if (!history.length) return null;
  const over = chess.isGameOver();
  const finalScore: Score | undefined = chess.isCheckmate() ? { type: "mate", value: 1 } : over ? { type: "cp", value: 0 } : undefined;
  return {
    positions: [history[0].before, ...history.map((m) => m.after)],
    moves: history.map((m) => ({ uci: `${m.from}${m.to}${m.promotion ?? ""}`, san: m.san, color: m.color })),
    over,
    finalScore,
  };
}
