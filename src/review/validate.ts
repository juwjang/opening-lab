import type { SavedGame } from "../storage/db";
import { PRIMARY_CLASSES, type GameReview } from "./types";
import { replayPgn } from "./replay";

const inRange = (v: unknown, max: number): v is number => typeof v === "number" && v >= 0 && v <= max;
const isScore = (e: unknown) => {
  const s = e as { type?: unknown; value?: unknown };
  return !!s && typeof s === "object" && ((s.type === "cp" && Number.isFinite(s.value)) || (s.type === "mate" && Number.isInteger(s.value) && s.value !== 0));
};
const isLine = (v: unknown, max: number) => v === undefined || (Array.isArray(v) && v.length >= 1 && v.length <= max && v.every(isUci));
const isUci = (v: unknown) => typeof v === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(v);

export function isValidReview(value: unknown): value is GameReview {
  const r = value as GameReview;
  if (!r || typeof r !== "object" || r.version !== 1 || !Number.isInteger(r.depth) || !Number.isInteger(r.plyCount) ||
      r.plyCount < 0 || r.plyCount > 300 || typeof r.analyzedAt !== "string" || Number.isNaN(Date.parse(r.analyzedAt)) ||
      !Array.isArray(r.moves) || r.moves.length > r.plyCount || !r.accuracy || typeof r.accuracy !== "object") return false;
  if (["w", "b"].some((c) => r.accuracy[c as "w" | "b"] !== undefined && !inRange(r.accuracy[c as "w" | "b"], 100))) return false;
  return r.moves.every((m, i) => m && m.ply === r.plyCount - r.moves.length + i && typeof m.san === "string" && isUci(m.uci) && (m.color === "w" || m.color === "b") &&
    PRIMARY_CLASSES.includes(m.primary) && typeof m.forced === "boolean" && (m.book === undefined || typeof m.book === "boolean") && (m.secondary === undefined || m.secondary === "Mistake" || m.secondary === "Blunder") &&
    inRange(m.loss, 1) && isUci(m.bestUci) && typeof m.bestSan === "string" && inRange(m.accuracy, 100) &&
    isLine(m.bestPv, 6) && (m.bestPv === undefined || m.bestPv[0] === m.bestUci) && isLine(m.playedPv, 4) && (m.eval === undefined || isScore(m.eval))) && (r.startEval === undefined || isScore(r.startEval));
}

export function usableReview(game: SavedGame): GameReview | undefined {
  if (!isValidReview(game.review)) return undefined;
  return replayPgn(game.pgn)?.moves.length === game.review.plyCount ? game.review : undefined;
}
