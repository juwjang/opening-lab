import { describe, expect, it } from "vitest";
import openingFixtures from "./fixtures/opening-positions.json";
import specialFixtures from "./fixtures/special-positions.json";
import { classifyMove, terminalScore, type Score } from "./classifyMove";

describe("끝난 판의 점수", () => {
  it("체크메이트는 둔 쪽의 승리, 스테일메이트는 0점, 진행 중이면 엔진에 맡긴다", () => {
    expect(terminalScore("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3")).toEqual({ type: "mate", value: 1 });
    expect(terminalScore("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).toEqual({ type: "cp", value: 0 });
    expect(terminalScore("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1")).toBeUndefined();
  });
});

describe("고정된 오프닝 포지션의 기본 분류", () => {
  for (const item of openingFixtures.positions) {
    it(`${item.id}: ${item.expectedBase}`, () => {
      const result = classifyMove({ fen: item.fen, move: item.move, bestMove: item.bestMove,
        bestScore: { type: "cp", value: item.bestCp }, playedScore: { type: "cp", value: item.playedCp }, playedPv: [] });
      expect(result.primary).toBe(item.expectedBase);
    });
  }
});

describe("실제 합법 포지션의 특수 분류", () => {
  for (const item of specialFixtures.positions) {
    it(`${item.id}: ${item.expected}`, () => {
      const result = classifyMove({ fen: item.fen, move: item.move, bestMove: item.bestMove,
        bestScore: item.bestScore as Score, playedScore: item.playedScore as Score,
        previousScore: "previousScore" in item ? item.previousScore as Score : undefined,
        playedPv: item.playedPv });
      expect(result.primary).toBe(item.expected);
      if ("forced" in item) expect(result.forced).toBe(item.forced);
    });
  }
});

describe("Great: 상대 실수 직후의 최선 수", () => {
  const cp = (value: number): Score => ({ type: "cp", value });
  const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  const run = (previousCp: number, over: object = {}) => classifyMove({
    fen: afterE4, move: "e7e5", bestMove: "e7e5", bestScore: cp(200), playedScore: cp(200), playedPv: [], previousScore: cp(previousCp),
    candidates: [{ move: "e7e5", score: cp(200) }, { move: "d7d5", score: cp(100) }], ...over,
  }).primary;
  it("상대가 0.10 이상 잃은 뒤 대안이 확실히 나쁜 최선 수는 Great", () => expect(run(100)).toBe("Great"));
  it("상대 실수가 작으면(조용한 최선 수) Great가 아니다", () => expect(run(150)).toBe("Best"));
  it("대안과 차이가 없으면 Great가 아니다", () => expect(run(100, { candidates: [{ move: "e7e5", score: cp(200) }, { move: "d7d5", score: cp(199) }] })).toBe("Best"));
  it("단순 재포획은 Great가 아니다", () => {
    const result = classifyMove({
      fen: "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2", move: "d8d5", bestMove: "d8d5", bestScore: cp(200), playedScore: cp(200), playedPv: [],
      previousScore: cp(100), previousMove: "e4d5", candidates: [{ move: "d8d5", score: cp(200) }, { move: "g8f6", score: cp(100) }],
    });
    expect(result.primary).toBe("Best");
  });
});

describe("최고의 수 (Brilliant)", () => {
  // chess.com: 29.Rxa3 (rook for a pawn, wins back later) is Brilliant even in a decided position; a knight offer there is not.
  const cp = (value: number): Score => ({ type: "cp", value });
  const rookSac = "6k1/8/8/q1p5/5P2/p2Q4/2P1K1P1/R7 w - - 0 1";
  it("이미 승부가 난 국면에서는 룩 이상의 희생만 인정한다", () => {
    const base = { fen: rookSac, bestScore: cp(900), playedScore: cp(900), playedPv: ["a5a3"] };
    expect(classifyMove({ ...base, move: "a1a3", bestMove: "g2g4" }).primary).toBe("Brilliant");
  });
});
