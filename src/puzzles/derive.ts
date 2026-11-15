import type { PrimaryClass } from "../analysis/classifyMove";
import { replayPgn } from "../review/replay";
import { usableReview } from "../review/validate";
import type { SavedGame } from "../storage/db";

export interface Puzzle {
  id: string; gameId: string; ply: number; fen: string; side: "w" | "b";
  bestUci: string; bestSan: string; playedUci: string; playedSan: string;
  primary: PrimaryClass; loss: number; playedAt: string;
}

const TARGETS: readonly PrimaryClass[] = ["Blunder", "Mistake", "Miss"];

export function derivePuzzles(games: SavedGame[]): Puzzle[] {
  const out: Puzzle[] = [];
  for (const g of [...games].sort((a, b) => b.playedAt.localeCompare(a.playedAt))) {
    const review = g.side ? usableReview(g) : undefined;
    const replay = review && replayPgn(g.pgn);
    if (!g.side || !review || !replay) continue;
    for (const m of [...review.moves].sort((a, b) => a.ply - b.ply)) {
      const fen = replay.positions[m.ply];
      if (m.color !== g.side || !TARGETS.includes(m.primary) || m.forced || m.book || m.bestUci === m.uci || !fen) continue;
      out.push({ id: `${g.id}:${m.ply}`, gameId: g.id, ply: m.ply, fen, side: g.side, bestUci: m.bestUci, bestSan: m.bestSan,
        playedUci: m.uci, playedSan: m.san, primary: m.primary, loss: m.loss, playedAt: g.playedAt });
    }
  }
  return out;
}
