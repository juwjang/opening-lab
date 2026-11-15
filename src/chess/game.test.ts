import { describe, expect, it } from "vitest";
import { ChessGame } from "./game";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const FEN = "7k/2Q5/6K1/8/8/8/8/8 w - - 0 1";

describe("ChessGame.load", () => {
  it("FEN을 불러오고 기록을 비운다", () => {
    const g = new ChessGame();
    g.move("e2", "e4");
    expect(g.load(FEN)).toBe(true);
    expect(g.fen).toBe(FEN);
    expect(g.history).toEqual([]);
    expect(g.turn).toBe("w");
  });

  it("불러온 국면에서 수를 두고 무를 수 있다", () => {
    const g = new ChessGame();
    g.load(FEN);
    expect(g.move("c7", "g7")).not.toBeNull();
    expect(g.isGameOver).toBe(true);
    expect(g.outcome).toContain("체크메이트");
    g.undo();
    expect(g.history).toEqual([]);
  });

  it("잘못된 FEN은 false이고 국면을 바꾸지 않는다", () => {
    const g = new ChessGame();
    const before = g.fen;
    expect(g.load("not a fen")).toBe(false);
    expect(g.fen).toBe(before);
  });

  it("load 뒤 reset은 기본 시작 국면으로 돌아간다", () => {
    const g = new ChessGame();
    g.load(FEN);
    g.reset();
    expect(g.fen).toBe(START);
  });
});

describe("ChessGame.castlingRookMove", () => {
  it("캐슬링이면 따라 움직이는 룩의 출발·도착 칸을 준다", () => {
    const g = new ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(g.castlingRookMove("e1", "g1")).toEqual({ from: "h1", to: "f1" });
    expect(g.castlingRookMove("e1", "c1")).toEqual({ from: "a1", to: "d1" });
  });

  it("룩이 가로로 두 칸 가는 수는 캐슬링이 아니다", () => {
    // 녹화 국면: 흑 Rh7xf7 때 d7 폰이 a7에서 미끄러져 들어오던 버그
    const g = new ChessGame("rnbqkbQ1/pppppN1r/5n2/5p1p/8/8/PPPPPP1P/RNBQKB1R b KQq - 0 8");
    expect(g.castlingRookMove("h7", "f7")).toBeNull();
    expect(new ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1").castlingRookMove("a1", "c1")).toBeNull();
  });
});
