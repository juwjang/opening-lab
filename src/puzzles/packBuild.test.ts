import { describe, expect, it } from "vitest";
import { PER_CELL, bandOf, isValidSolution, parsePuzzleRow, selectPack, themeOf, type CsvPuzzle } from "./packBuild";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const MOVES = ["e2e4", "e7e5", "g1f3", "b8c6"];
const row = (over: Partial<CsvPuzzle> = {}): CsvPuzzle => ({ id: "p", fen: START, moves: MOVES, rating: 1500, popularity: 50, nbPlays: 100, themes: ["fork"], ...over });

describe("bandOf", () => {
  it("경계값", () => {
    expect([1199, 1200, 1699, 1700].map(bandOf)).toEqual(["easy", "normal", "normal", "hard"]);
  });
});

describe("parsePuzzleRow", () => {
  it("정상 행을 파싱하고 나머지는 undefined", () => {
    expect(parsePuzzleRow(`00sHx,${START},e2e4 e7e5 g1f3 b8c6,1789,76,95,5000,mate mateIn2 short,https://lichess.org/x,Opening`))
      .toEqual({ id: "00sHx", fen: START, moves: MOVES, rating: 1789, popularity: 95, nbPlays: 5000, themes: ["mate", "mateIn2", "short"] });
    expect(parsePuzzleRow("PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags")).toBeUndefined();
    expect(parsePuzzleRow("")).toBeUndefined();
    expect(parsePuzzleRow("a,b,c")).toBeUndefined();
  });
});

describe("themeOf", () => {
  it("목록 순서 우선", () => {
    expect(themeOf(["mate", "mateIn2", "short"])).toBe("mateIn2");
    expect(themeOf(["pin", "fork"])).toBe("fork");
    expect(themeOf(["endgame"])).toBeUndefined();
  });
});

describe("isValidSolution", () => {
  it("수 개수와 합법성", () => {
    expect(isValidSolution(START, MOVES)).toBe(true);
    expect(isValidSolution(START, MOVES.slice(0, 2))).toBe(false);
    expect(isValidSolution(START, ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3", "f8c5", "c1g5"])).toBe(false);
    expect(isValidSolution(START, ["e2e4", "e7e5", "e4e5", "b8c6"])).toBe(false);
    expect(isValidSolution("bad fen", MOVES)).toBe(false);
  });
});

describe("selectPack", () => {
  it("칸당 상한, 인기도 후 nbPlays, 주제 우선순위", () => {
    const rows = Array.from({ length: 20 }, (_, i) => row({ id: `r${i}`, popularity: i, nbPlays: 0 }));
    const out = selectPack(rows).puzzles;
    expect(out).toHaveLength(PER_CELL);
    expect(out.every((p) => Number(p.id.slice(1)) >= 3)).toBe(true);
    const tie = selectPack([row({ id: "a", nbPlays: 1 }), row({ id: "b", nbPlays: 9 })].concat(Array.from({ length: 16 }, (_, i) => row({ id: `x${i}`, popularity: 99 })))).puzzles;
    expect(tie.map((p) => p.id)).toContain("b");
    expect(tie.map((p) => p.id)).not.toContain("a");
    const multi = selectPack([row({ themes: ["pin", "fork"] })]).puzzles;
    expect(multi.map((p) => p.theme)).toEqual(["fork"]);
  });
  it("불법 퍼즐은 dropped, 결과는 주제→난이도→레이팅 순", () => {
    const { puzzles, dropped } = selectPack([
      row({ id: "bad", moves: ["e2e4", "e7e5", "e4e5", "b8c6"] }),
      row({ id: "pin-hard", themes: ["pin"], rating: 1800 }),
      row({ id: "fork-hard", rating: 1800 }),
      row({ id: "fork-easy-b", rating: 1100 }),
      row({ id: "fork-easy-a", rating: 900 }),
    ]);
    expect(dropped).toBe(1);
    expect(puzzles.map((p) => p.id)).toEqual(["fork-easy-a", "fork-easy-b", "fork-hard", "pin-hard"]);
    expect(puzzles[0].moves).toBe("e2e4 e7e5 g1f3 b8c6");
  });
  it("mateIn1만 2수를 허용한다", () => {
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
    const mate = ["g2g4", "d8h4"];
    const out = selectPack([row({ id: "m", fen, moves: mate, themes: ["mateIn1"] }), row({ id: "f", fen, moves: mate, themes: ["fork"] })]);
    expect(out.puzzles.map((p) => p.id)).toEqual(["m"]);
    expect(out.dropped).toBe(1);
    for (const min of [2, 3]) {
      expect(isValidSolution(START, ["e2e4"], min)).toBe(false);
      expect(isValidSolution(START, [...MOVES, "f1c4", "g8f6", "d2d3", "f8c5", "c1g5"], min)).toBe(false);
    }
  });
});
