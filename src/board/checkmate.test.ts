import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { checkmateInfo } from "./checkmate";

function play(moves: string[], start?: string): string {
  const c = start ? new Chess(start) : new Chess();
  for (const m of moves) c.move(m);
  expect(c.isCheckmate()).toBe(true);
  return c.fen();
}

describe("checkmateInfo", () => {
  it("scholar's mate: black loses", () => {
    const fen = play(["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"]);
    expect(checkmateInfo(fen)).toEqual({ loserColor: "b", loserKing: "e8", winnerKing: "e1" });
  });

  it("fool's mate: white loses", () => {
    const fen = play(["f3", "e5", "g4", "Qh4#"]);
    expect(checkmateInfo(fen)).toEqual({ loserColor: "w", loserKing: "e1", winnerKing: "e8" });
  });

  it("back-rank mate", () => {
    const fen = play(["Ra8#"], "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1");
    expect(checkmateInfo(fen)).toEqual({ loserColor: "b", loserKing: "g8", winnerKing: "g1" });
  });

  it("promotion mate", () => {
    const fen = play(["c8=Q#"], "k7/2P5/1K6/8/8/8/8/8 w - - 0 1");
    expect(checkmateInfo(fen)).toEqual({ loserColor: "b", loserKing: "a8", winnerKing: "b6" });
  });

  it.each([
    ["stalemate", "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"],
    ["check but not mate", "4k3/8/8/8/8/8/4R3/4K3 b - - 0 1"],
    ["start position", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"],
    ["broken FEN", "not a fen"],
    ["empty string", ""],
  ])("returns null for %s", (_n, fen) => {
    expect(checkmateInfo(fen)).toBeNull();
  });
});
