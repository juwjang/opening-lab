import { Chess } from "chess.js";
import { beforeEach, describe, expect, it } from "vitest";
import { clearEvaluationCache } from "../analysis/evaluationCache";
import type { SearchOptions, SearchResult } from "../engine/EngineClient";
import { replayPgn } from "./replay";
import { analyzeGame, ReviewCancelled } from "./analyzeGame";

const MATE = "1. f3 e5 2. g4 Qh4#";
const REPEAT = "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8";

function fake(scores: Record<string, number> = {}, bests: Record<string, string> = {}) {
  const calls: string[] = [];
  const search = async (fen: string, _o: SearchOptions): Promise<SearchResult> => {
    calls.push(fen);
    const first = new Chess(fen).moves({ verbose: true })[0];
    const best = bests[fen] ?? `${first.from}${first.to}`;
    return { bestMove: best, lines: [{ index: 1, depth: 9, scoreType: "cp", score: scores[fen] ?? 0, moves: [best] }] };
  };
  return { calls, search };
}

describe("analyzeGame", () => {
  beforeEach(() => clearEvaluationCache());

  it("stores the best line and the line after the played move", async () => {
    const p = replayPgn("1. e4 e5")!.positions;
    const search = async (fen: string): Promise<SearchResult> => ({ bestMove: "x", lines: [{ index: 1, depth: 9, scoreType: "cp", score: 0, moves: fen === p[0] ? ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4"] : ["e7e5", "g1f3", "b8c6", "f1b5", "a7a6"] }] });
    const r = await analyzeGame("1. e4 e5", { startPly: 0, search });
    expect(r.moves[0].bestPv).toEqual(["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"]);
    expect(r.moves[0].playedPv).toEqual(["e7e5", "g1f3", "b8c6", "f1b5"]);
  });

  it("maps scores to classifications", async () => {
    const p = replayPgn("1. e4 e5")!.positions;
    const f = fake({ [p[0]]: 30, [p[1]]: -30, [p[2]]: 300 }, { [p[0]]: "e2e4", [p[1]]: "c7c5" });
    const r = await analyzeGame("1. e4 e5", { startPly: 0, search: f.search });
    expect(r.moves).toHaveLength(2);
    expect(r.moves[0].primary).toBe("Best");
    expect(r.moves[1].primary).toBe("Blunder");
    expect(r.moves[1].bestUci).toBe("c7c5");
    expect(r.moves[1].bestSan).toBe("c5");
    expect(r.accuracy.b!).toBeLessThan(r.accuracy.w!);
    expect(r.plyCount).toBe(2);
    expect(r.depth).toBe(9);
    expect(r.startEval).toEqual({ type: "cp", value: 30 });
    expect(r.moves.map((m) => m.eval)).toEqual([{ type: "cp", value: 30 }, { type: "cp", value: 300 }]); // White's view
  });

  it("flags only leading plies inside the book set", async () => {
    const book = new Set(["e2e4", "e2e4 e7e5"]);
    const r = await analyzeGame("1. e4 e5 2. Nf3", { startPly: 0, search: fake().search, book });
    expect(r.moves.map((m) => m.book)).toEqual([true, true, undefined]);
  });

  it("does not search a checkmated final position", async () => {
    const f = fake();
    const r = await analyzeGame(MATE, { startPly: 0, search: f.search });
    expect(f.calls).not.toContain(replayPgn(MATE)!.positions[4]);
    expect(r.moves).toHaveLength(4);
    expect(r.moves[3].loss).toBe(0);
    expect(r.moves[3].eval).toEqual({ type: "mate", value: r.moves[3].color === "w" ? 1 : -1 });
  });

  it("does not search a repetition-drawn final position", async () => {
    const f = fake();
    await analyzeGame(REPEAT, { startPly: 0, search: f.search });
    expect(f.calls).not.toContain(replayPgn(REPEAT)!.positions[8]);
  });

  it("honors startPly", async () => {
    const f = fake();
    const pgn = "1. e4 e5 2. Nf3 Nc6";
    const pos = replayPgn(pgn)!.positions;
    const r = await analyzeGame(pgn, { startPly: 2, search: f.search });
    expect(r.moves).toHaveLength(2);
    expect(r.moves[0].ply).toBe(2);
    expect(f.calls).toHaveLength(4);
    expect(f.calls).not.toContain(pos[0]);
  });

  it("returns an empty review when startPly >= plies", async () => {
    const f = fake();
    const r = await analyzeGame("1. e4 e5", { startPly: 2, search: f.search });
    expect(r.moves).toEqual([]);
    expect(r.accuracy).toEqual({});
    expect(f.calls).toHaveLength(0);
  });

  it("reports progress", async () => {
    const f = fake();
    const seen: [number, number][] = [];
    await analyzeGame("1. e4 e5", { startPly: 0, search: f.search, onProgress: (d, t) => seen.push([d, t]) });
    expect(seen.at(-1)).toEqual([3, 3]);
  });

  it("cancels after the first search", async () => {
    const f = fake();
    await expect(analyzeGame("1. e4 e5", { startPly: 0, search: f.search, isCancelled: () => f.calls.length >= 1 }))
      .rejects.toBeInstanceOf(ReviewCancelled);
    expect(f.calls).toHaveLength(1);
  });

  it("uses the cache on a second run", async () => {
    const f = fake();
    await analyzeGame("1. e4 e5", { startPly: 0, search: f.search });
    const n = f.calls.length;
    await analyzeGame("1. e4 e5", { startPly: 0, search: f.search });
    expect(f.calls).toHaveLength(n);
  });

  it("rejects an engine that returns no lines", async () => {
    const search = async (): Promise<SearchResult> => ({ bestMove: "", lines: [] });
    await expect(analyzeGame("1. e4 e5", { startPly: 0, search })).rejects.toThrow(/엔진이 평가를/);
  });

  it("rejects an engine line without a first PV move", async () => {
    const search = async (): Promise<SearchResult> => ({ bestMove: "", lines: [{ index: 1, depth: 9, scoreType: "cp", score: 0, moves: [] }] });
    await expect(analyzeGame("1. e4 e5", { startPly: 0, search })).rejects.toThrow(/엔진이 평가를/);
  });

  it("rejects games over 300 plies", async () => {
    const f = fake();
    await expect(analyzeGame("1. Nf3 Nf6 2. Ng1 Ng8 ".repeat(76), { startPly: 0, search: f.search })).rejects.toThrow(/300/);
    expect(f.calls).toHaveLength(0);
  });

  it("rejects unparseable PGN", async () => {
    await expect(analyzeGame("garbage ###", { startPly: 0, search: fake().search })).rejects.toThrow(/열 수 없는/);
  });
});
