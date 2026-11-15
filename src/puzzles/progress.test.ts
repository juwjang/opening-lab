import { describe, expect, it } from "vitest";
import { buildReviewQueue } from "../progress/ReviewQueue";
import { progressKey, recordPractice, type LineProgress } from "../progress/progress";
import { isPuzzleProgress, keepPuzzleRecord, puzzleIdOf, puzzleLast, puzzleOpeningId } from "./progress";

const NOW = new Date("2026-11-13T00:00:00Z");
const rec = (openingId: string, lineId = "puzzle", side: "w" | "b" = "w"): LineProgress =>
  ({ ...recordPractice(undefined, openingId, lineId, side, false, NOW) });

describe("puzzle progress helpers", () => {
  it("puzzleOpeningId는 접두사를 붙인다", () => {
    expect(puzzleOpeningId("g1:3")).toBe("puzzle:g1:3");
  });

  it("isPuzzleProgress와 puzzleIdOf", () => {
    expect(isPuzzleProgress(rec("puzzle:g1:3"))).toBe(true);
    expect(puzzleIdOf(rec("puzzle:g1:3"))).toBe("g1:3");
    expect(puzzleIdOf(rec("puzzle:"))).toBe("");
    for (const id of ["italian", "family:x", "endgame:kq-vs-k"]) {
      expect(isPuzzleProgress(rec(id))).toBe(false);
      expect(puzzleIdOf(rec(id))).toBeUndefined();
    }
  });

  it("keepPuzzleRecord는 id·side·lineId가 맞을 때만 유지한다", () => {
    const existing = new Map<string, "w" | "b">([["g1:3", "w"]]);
    expect(keepPuzzleRecord(rec("puzzle:g1:3"), existing)).toBe(true);
    expect(keepPuzzleRecord(rec("puzzle:g9:1"), existing)).toBe(false);
    expect(keepPuzzleRecord(rec("puzzle:g1:3", "puzzle", "b"), existing)).toBe(false);
    expect(keepPuzzleRecord(rec("puzzle:g1:3", "drill"), existing)).toBe(false);
    expect(keepPuzzleRecord(rec("italian", "main"), existing)).toBe(true);
  });

  it("복습 큐는 존재하지 않는 퍼즐 기록만 뺀다", () => {
    const existing = new Map<string, "w" | "b">([["g1:3", "w"]]);
    const q = buildReviewQueue([rec("puzzle:g1:3"), rec("puzzle:g9:1"), rec("italian", "main")], NOW, (i) => keepPuzzleRecord(i, existing));
    expect(q.map((r) => r.openingId).sort()).toEqual(["italian", "puzzle:g1:3"]);
  });

  it("recordPractice 키 형식", () => {
    expect(progressKey(puzzleOpeningId("g1:3"), "puzzle", "b")).toBe("puzzle:g1:3:puzzle:b");
  });

  it("puzzleLast는 퍼즐만 뒤로 보내고 나머지 순서를 유지한다", () => {
    const q = [rec("puzzle:a:1"), rec("family:a", "step"), rec("italian", "main"), rec("puzzle:b:2"), rec("family:b", "step")];
    expect(puzzleLast(q).map((r) => r.openingId)).toEqual(["family:a", "italian", "family:b", "puzzle:a:1", "puzzle:b:2"]);
  });
});
