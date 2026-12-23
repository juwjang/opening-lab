import { describe, expect, it } from "vitest";
import type { PrimaryClass } from "../analysis/classifyMove";
import { bookCount, isBadMove, arrowPoints, classCounts, CLASS_INFO, coachLine, evaluationInfos, hasFinalConsonant, isBadClass, lossText } from "./reviewLabels";
import { PRIMARY_CLASSES, type GameReview, type ReviewedMove } from "./types";

const mv = (primary: PrimaryClass, over: Partial<ReviewedMove> = {}): ReviewedMove => ({
  ply: 1, san: "e4", uci: "e2e4", color: "w", primary, forced: false, loss: 0, bestUci: "e2e4", bestSan: "e4", accuracy: 100, ...over,
});

describe("CLASS_INFO", () => {
  it("has label, glyph and tone for all 9 classes", () => {
    expect(CLASS_INFO).toEqual({
      Brilliant: { label: "최고의 수", glyph: "!!", tone: "great" },
      Great: { label: "매우 좋은 수", glyph: "!", tone: "great" },
      Best: { label: "최선 수", glyph: "★", tone: "good", icon: "bestStar" },
      Excellent: { label: "훌륭함", glyph: "👍", tone: "good", icon: "thumb" },
      Good: { label: "좋은 수", glyph: "✓", tone: "good", icon: "check" },
      Inaccuracy: { label: "부정확한 수", glyph: "?!", tone: "neutral" },
      Mistake: { label: "실수", glyph: "?", tone: "bad" },
      Miss: { label: "놓친 수", glyph: "✗", tone: "bad", icon: "cross" },
      Blunder: { label: "블런더", glyph: "??", tone: "bad" },
    });
  });
});

describe("isBadClass", () => {
  it("is true only for Mistake, Miss, Blunder", () => {
    expect(PRIMARY_CLASSES.filter(isBadClass)).toEqual(["Mistake", "Miss", "Blunder"]);
  });
});

describe("hasFinalConsonant", () => {
  it("detects batchim and treats non-Hangul as none", () => {
    expect(hasFinalConsonant("함")).toBe(true);
    expect(hasFinalConsonant("수")).toBe(false);
    expect(hasFinalConsonant("abc")).toBe(false);
    expect(hasFinalConsonant("")).toBe(false);
  });
});

describe("coachLine", () => {
  const expected: Record<PrimaryClass, string> = {
    Brilliant: "e4 · 최고의 수예요",
    Great: "e4 · 매우 좋은 수예요",
    Best: "e4 · 최선 수예요",
    Excellent: "e4 · 훌륭함이에요",
    Good: "e4 · 좋은 수예요",
    Inaccuracy: "e4 · 부정확한 수예요",
    Mistake: "e4 · 실수예요",
    Miss: "e4 · 놓친 수예요",
    Blunder: "e4 · 블런더예요",
  };
  for (const p of PRIMARY_CLASSES) {
    it(p, () => expect(coachLine(mv(p))).toBe(expected[p]));
  }
  it("marks forced moves", () => {
    expect(coachLine(mv("Best", { forced: true }))).toBe("e4 · 최선 수예요 (유일한 수)");
  });
});

describe("lossText", () => {
  it("rounds to percent and hides under 1%", () => {
    expect(lossText(mv("Mistake", { loss: 0.174 }))).toBe("평가 손실 약 17%");
    expect(lossText(mv("Good", { loss: 0.009 }))).toBe("");
    expect(lossText(mv("Good", { loss: 0 }))).toBe("");
  });
});

describe("classCounts", () => {
  const review = {
    version: 1, depth: 1, plyCount: 3, analyzedAt: "", accuracy: {},
    moves: [mv("Best", { color: "w" }), mv("Blunder", { color: "b" }), mv("Best", { color: "b" })],
  } as GameReview;
  it("counts all moves with all 9 keys", () => {
    const c = classCounts(review);
    expect(Object.keys(c).sort()).toEqual([...PRIMARY_CLASSES].sort());
    expect(c.Best).toBe(2);
    expect(c.Blunder).toBe(1);
    expect(c.Good).toBe(0);
  });
  it("filters by color", () => {
    const c = classCounts(review, "b");
    expect(c.Best).toBe(1);
    expect(c.Blunder).toBe(1);
    expect(classCounts(review, "w").Blunder).toBe(0);
  });
});

describe("arrowPoints", () => {
  it("uses square centers in 0..8 space", () => {
    expect(arrowPoints("e2", "e4", false)).toEqual({ x1: 4.5, y1: 6.5, x2: 4.5, y2: 4.5 });
    expect(arrowPoints("a1", "h8", false)).toEqual({ x1: 0.5, y1: 7.5, x2: 7.5, y2: 0.5 });
  });
  it("rotates 180 degrees when flipped", () => {
    expect(arrowPoints("e2", "e4", true)).toEqual({ x1: 3.5, y1: 1.5, x2: 3.5, y2: 3.5 });
  });
});

describe("book moves", () => {
  it("shows the book label in the coach line and is not a bad move", () => {
    const m = mv("Blunder", { book: true });
    expect(coachLine(m)).toBe("e4 · 책 수예요");
    expect(isBadMove(m)).toBe(false);
    expect(isBadMove(mv("Blunder"))).toBe(true);
  });
  it("counts book moves apart from the primary classes", () => {
    const review = { moves: [mv("Best", { book: true }), mv("Good")] } as GameReview;
    expect(bookCount(review)).toBe(1);
    expect(classCounts(review).Best).toBe(0);
    expect(classCounts(review).Good).toBe(1);
  });
});

describe("evaluationInfos", () => {
  it("lists class, forced, book and the kept mistake in display order", () => {
    const labels = (c: Parameters<typeof evaluationInfos>[0]) => evaluationInfos(c).map((i) => i.label);
    expect(labels({ primary: "Good", forced: false, book: true, loss: 0 })).toEqual(["좋은 수", "책 수"]);
    expect(labels({ primary: "Miss", forced: true, book: false, loss: 0.2, secondary: "Blunder" })).toEqual(["놓친 수", "유일한 수", "블런더"]);
  });
});
