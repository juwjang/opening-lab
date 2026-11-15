import { Chess } from "chess.js";
import { classifyMove, type Score } from "../analysis/classifyMove";
import { cacheEvaluation, getCachedEvaluation } from "../analysis/evaluationCache";
import type { EngineLine, SearchOptions, SearchResult } from "../engine/EngineClient";
import { averageAccuracy, moveAccuracy } from "./accuracy";
import { bookPlies } from "../openings/bookMoves";
import { toWhite } from "./evalMath";
import { replayPgn } from "./replay";
import type { GameReview } from "./types";

export const MAX_REVIEW_PLIES = 300;
export const REVIEW_DEPTH = 9;
export class ReviewCancelled extends Error { constructor() { super("분석이 취소되었습니다."); } }

export interface AnalyzeOptions {
  startPly: number;
  search: (fen: string, options: SearchOptions) => Promise<SearchResult>;
  onProgress?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
  /** Opening-book prefix set (see buildBookSet); omitted means no move is labelled Book. */
  book?: Set<string>;
}

const score = (line: EngineLine, invert = false): Score => ({ type: line.scoreType, value: invert ? -line.score : line.score });

export async function analyzeGame(pgn: string, options: AnalyzeOptions): Promise<GameReview> {
  const game = replayPgn(pgn);
  if (!game) throw new Error("PGN을 열 수 없는 형식입니다.");
  const n = game.moves.length;
  if (n > MAX_REVIEW_PLIES) throw new Error(`분석은 최대 ${MAX_REVIEW_PLIES}반수까지만 지원합니다.`);
  const { startPly } = options;
  const review: GameReview = { version: 1, depth: REVIEW_DEPTH, plyCount: n, analyzedAt: new Date().toISOString(), moves: [], accuracy: {} };
  if (startPly >= n) return review;

  const config: SearchOptions = { depth: REVIEW_DEPTH, multiPV: 3 };
  const first = Math.max(0, startPly - 1);
  const last = game.finalScore ? n - 1 : n;
  const total = last - first + 1;
  const results = new Map<number, SearchResult>();
  for (let p = first; p <= last; p++) {
    if (options.isCancelled?.()) throw new ReviewCancelled();
    const fen = game.positions[p];
    let result = getCachedEvaluation(fen, config);
    if (!result) {
      result = await options.search(fen, config);
      if (!result.lines[0]?.moves[0]) throw new Error("엔진이 평가를 반환하지 않았습니다.");
      if (result.lines[0].depth >= REVIEW_DEPTH) cacheEvaluation(fen, config, result);
    }
    results.set(p, result);
    if (options.isCancelled?.()) throw new ReviewCancelled();
    options.onProgress?.(p - first + 1, total);
  }

  const inBook = options.book ? bookPlies(game.moves.map((m) => m.uci), options.book) : [];
  const zero = results.get(0)?.lines[0]; // position 0 is searched whenever startPly <= 1
  if (zero) review.startEval = toWhite(score(zero), game.positions[0].split(" ")[1] === "b" ? "b" : "w");
  for (let i = startPly; i < n; i++) {
    const before = results.get(i)!;
    const best = before.lines[0];
    const next = results.get(i + 1)?.lines[0];
    const prev = i >= 1 ? results.get(i - 1)?.lines[0] : undefined;
    const move = game.moves[i];
    const playedScore = next ? score(next, true) : game.finalScore!;
    const c = classifyMove({
      fen: game.positions[i], move: move.uci, bestMove: best.moves[0], bestScore: score(best),
      playedScore, playedPv: next?.moves ?? [],
      previousScore: prev && score(prev, true), previousMove: i >= 1 ? game.moves[i - 1].uci : undefined,
      candidates: before.lines.map((l) => ({ move: l.moves[0], score: score(l) })), book: inBook[i],
    });
    const bestUci = best.moves[0];
    review.moves.push({
      ply: i, san: move.san, uci: move.uci, color: move.color, primary: c.primary, forced: c.forced,
      ...(c.secondary ? { secondary: c.secondary } : {}), ...(c.book ? { book: true } : {}), loss: c.loss, bestUci,
      bestSan: new Chess(game.positions[i]).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }).san,
      accuracy: moveAccuracy(c.loss), bestPv: best.moves.slice(0, 6),
      ...(next?.moves.length ? { playedPv: next.moves.slice(0, 4) } : {}), eval: toWhite(playedScore, move.color),
    });
  }
  for (const color of ["w", "b"] as const) {
    const avg = averageAccuracy(review.moves.filter((m) => m.color === color).map((m) => m.accuracy));
    if (avg !== undefined) review.accuracy[color] = avg;
  }
  return review;
}
