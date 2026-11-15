import type { Score } from "../analysis/classifyMove";
import type { GameReview } from "./types";

/** Fallback when a review has no stored startEval: about +0.2 for White. */
export const START_EVAL: Score = { type: "cp", value: 20 };
const SCALE = 400;

/** Mover-view score -> White-view score (cp and mate both flip sign for Black). */
export function toWhite(score: Score, mover: "w" | "b"): Score {
  return mover === "w" ? { ...score } : { type: score.type, value: -score.value };
}

/** White's share of the bar, 0..1: logistic in centipawns, mate = full. */
export function whiteShare(e: Score): number {
  if (e.type === "mate") return e.value > 0 ? 1 : e.value < 0 ? 0 : 0.5;
  return 1 / (1 + Math.exp(-e.value / SCALE));
}

/** `final` = the position is the end of the game, so a mate score means checkmate was delivered. */
export function evalLabel(e: Score, final = false): string {
  if (e.type === "mate") return final ? (e.value > 0 ? "1-0" : "0-1") : `M${Math.abs(e.value)}`; // short so it fits the bar; the side shows by position
  const p = Math.abs(e.value) / 100;
  const text = p >= 9.95 ? String(Math.round(p)) : p.toFixed(1);
  return text === "0.0" ? text : `${e.value > 0 ? "+" : "-"}${text}`;
}

/** Built from the label so the bar text and the spoken text never disagree. */
export function evalDescription(e: Score, final = false): string {
  const label = evalLabel(e, final);
  if (label === "0.0") return "균형 0.0";
  const side = e.value > 0 ? "백" : "흑";
  return final && e.type === "mate" ? `${side} 승리` : `${side} ${label.replace(/^[+-]/, "")} 유리`;
}

/** Evals for positions 0..plyCount, or undefined when any move lacks one (old or partial reviews). */
export function evalSeries(review: GameReview): Score[] | undefined {
  if (!review.plyCount || review.moves.length !== review.plyCount) return undefined;
  const out: Score[] = [review.startEval ?? START_EVAL];
  for (const m of review.moves) {
    if (!m.eval) return undefined;
    out.push(m.eval);
  }
  return out;
}

/** Graph y (0 top .. 1 bottom) per position; White's advantage goes up. */
export function graphPoints(series: Score[]): number[] {
  return series.map((e) => 1 - whiteShare(e));
}
