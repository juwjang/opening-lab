import { beforeEach, describe, expect, it } from "vitest";
import type { GameReview } from "./types";
import { Chess } from "chess.js";
import { clearEvaluationCache } from "../analysis/evaluationCache";
import type { SearchResult } from "../engine/EngineClient";
import { analyzeGame } from "./analyzeGame";
import { sampleReview } from "./testFixtures";
import { isValidReview, usableReview } from "./validate";

describe("isValidReview", () => {
  it("유효한 리뷰는 통과한다", () => expect(isValidReview(sampleReview(2))).toBe(true));
  it("잘못된 값은 거부한다", () => {
    const r = sampleReview(2);
    const bad: unknown[] = [
      { ...r, version: 2 }, { ...r, moves: "x" },
      { ...r, moves: [{ ...r.moves[0], primary: "Nope" }, r.moves[1]] },
      { ...r, moves: [{ ...r.moves[0], loss: 2 }, r.moves[1]] },
      { ...r, moves: [{ ...r.moves[0], bestUci: "zz" }, r.moves[1]] },
      { ...r, accuracy: { w: 120 } }, null, 42,
    ];
    for (const value of bad) expect(isValidReview(value)).toBe(false);
  });
});

describe("eval 호환", () => {
  it("eval이 없는 예전 리뷰도 유효하다", () => {
    const r = sampleReview(2);
    expect(r.moves.every((m) => m.eval === undefined)).toBe(true);
    expect(isValidReview(r)).toBe(true);
  });
  it("eval이 있으면 형식을 검사한다", () => {
    const r = sampleReview(2);
    const withEval = (e: unknown) => ({ ...r, moves: [{ ...r.moves[0], eval: e }, r.moves[1]] });
    expect(isValidReview(withEval({ type: "cp", value: 12 }))).toBe(true);
    expect(isValidReview(withEval({ type: "mate", value: -3 }))).toBe(true);
    expect(isValidReview({ ...r, startEval: { type: "cp", value: 20 } })).toBe(true);
    expect(isValidReview({ ...r, startEval: { type: "mate", value: 0 } })).toBe(false);
    for (const bad of [{ type: "mate", value: 0 }, { type: "mate", value: 1.5 }, { type: "x", value: 1 }, { type: "cp", value: "1" }, { type: "cp" }, null, 5]) expect(isValidReview(withEval(bad))).toBe(false);
  });
});

describe("usableReview", () => {
  const game = (pgn: string, review?: GameReview) => ({ id: "x", playedAt: "2026-01-01T00:00:00.000Z", pgn, result: "*", review });
  it("plyCount가 PGN과 같을 때만 돌려준다", () => {
    const r = sampleReview(2);
    expect(usableReview(game("1. e4 e5 *", r))).toBe(r);
    expect(usableReview(game("1. e4 e5 *", sampleReview(3)))).toBeUndefined();
    expect(usableReview(game("1. e4 e5 *"))).toBeUndefined();
    expect(usableReview(game("not a pgn", r))).toBeUndefined();
  });
});

describe("analyzeGame 결과 검증", () => {
  beforeEach(() => clearEvaluationCache());
  const search = async (fen: string): Promise<SearchResult> => {
    const m = new Chess(fen).moves({ verbose: true })[0];
    const best = `${m.from}${m.to}`;
    return { bestMove: best, lines: [{ index: 1, depth: 9, scoreType: "cp", score: 0, moves: [best] }] };
  };
  const pgn = "1. e4 e5 2. Nf3 Nc6";
  it.each([0, 2, 4, 9])("startPly %i 결과를 유효하다고 본다", async (startPly) => {
    const review = await analyzeGame(pgn, { startPly, search });
    expect(isValidReview(review)).toBe(true);
    expect(usableReview({ id: "x", playedAt: "2026-01-01T00:00:00.000Z", pgn, result: "*", review })).toBe(review);
  });
});

describe("PV 호환", () => {
  const withPv = (bestPv: unknown, playedPv?: unknown) => { const r = sampleReview(2); return { ...r, moves: [{ ...r.moves[0], bestPv, playedPv }, r.moves[1]] }; };
  it("PV가 없거나 올바르면 유효하다", () => {
    expect(isValidReview(withPv(undefined))).toBe(true);
    expect(isValidReview(withPv(["e2e4", "e7e5"], ["e7e5"]))).toBe(true);
  });
  it("잘못된 PV는 거부한다", () => {
    expect(isValidReview(withPv(["zz"]))).toBe(false);
    expect(isValidReview(withPv([]))).toBe(false);
    expect(isValidReview(withPv(["d2d4"]))).toBe(false); // first move must be bestUci
    expect(isValidReview(withPv("e2e4"))).toBe(false);
    expect(isValidReview(withPv(Array(7).fill("e2e4")))).toBe(false);
    expect(isValidReview(withPv(["e2e4"], Array(5).fill("e2e4")))).toBe(false);
  });
});
