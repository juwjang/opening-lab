import { describe, expect, it } from "vitest";
import type { PrimaryClass } from "../analysis/classifyMove";
import { replayPgn } from "../review/replay";
import { sampleReview } from "../review/testFixtures";
import type { GameReview } from "../review/types";
import type { SavedGame } from "../storage/db";
import { derivePuzzles } from "./derive";

const PGN = "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *";
const review = (marks: Record<number, Partial<GameReview["moves"][number]>>, from = 0): GameReview => {
  const base = sampleReview(6);
  return { ...base, moves: base.moves.slice(from).map((m) => ({ ...m, bestUci: "d2d4", bestSan: "d4", ...marks[m.ply] })) };
};
const cls = (primary: PrimaryClass) => ({ primary, loss: 0.3 });
const game = (over: Partial<SavedGame> = {}): SavedGame => ({ id: "g", playedAt: "2026-01-01T00:00:00.000Z", pgn: PGN, result: "*", side: "w", ...over });

describe("derivePuzzles", () => {
  it("내 색의 Blunder/Mistake/Miss만 퍼즐로 만들고 값을 복사한다", () => {
    const r = review({ 0: cls("Blunder"), 1: cls("Blunder"), 2: cls("Miss"), 4: cls("Mistake") });
    const out = derivePuzzles([game({ review: r })]);
    expect(out.map((p) => p.id)).toEqual(["g:0", "g:2", "g:4"]);
    const positions = replayPgn(PGN)!.positions;
    expect(out[0]).toEqual({ id: "g:0", gameId: "g", ply: 0, fen: positions[0], side: "w", bestUci: "d2d4", bestSan: "d4",
      playedUci: "e2e4", playedSan: "e4", primary: "Blunder", loss: 0.3, playedAt: "2026-01-01T00:00:00.000Z" });
    expect(out[1].fen).toBe(positions[2]);
  });
  it("Inaccuracy/Good/Best, forced, 최선수와 같은 수는 제외한다", () => {
    const r = review({ 0: cls("Inaccuracy"), 2: { ...cls("Blunder"), forced: true }, 4: { ...cls("Blunder"), bestUci: "e2e4" } });
    expect(derivePuzzles([game({ review: r })])).toEqual([]);
  });
  it("side/리뷰/PGN이 없거나 무효인 대국은 건너뛴다", () => {
    const r = review({ 0: cls("Blunder") });
    expect(derivePuzzles([game({ review: r, side: undefined }), game({}), game({ review: { ...r, plyCount: 5 } }),
      game({ pgn: "garbage ###", review: r })])).toEqual([]);
  });
  it("startPly로 줄어든 moves에서도 동작한다", () => {
    const r = review({ 0: cls("Blunder"), 2: cls("Blunder") }, 2);
    expect(derivePuzzles([game({ review: r, startPly: 2 })]).map((p) => p.ply)).toEqual([2]);
  });
  it("최신 대국 먼저, 같은 대국은 ply 오름차순", () => {
    const r = review({ 2: cls("Blunder"), 4: cls("Blunder") });
    const out = derivePuzzles([game({ id: "old", review: r }), game({ id: "new", playedAt: "2026-02-01T00:00:00.000Z", review: r })]);
    expect(out.map((p) => p.id)).toEqual(["new:2", "new:4", "old:2", "old:4"]);
  });
});
