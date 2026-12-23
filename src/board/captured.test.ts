import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { capturedPieces } from "./captured";

const at = (fen?: string) => capturedPieces(new Chess(fen).board());

describe("capturedPieces", () => {
  it("is empty and level at the start", () => expect(at()).toEqual({ w: [], b: [], lead: 0 }));

  it("lists lost pieces pawns first and gives white's lead", () => {
    // White lost a knight; black lost two pawns and a rook.
    expect(at("1nbqkbnr/2pppppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQk - 0 1")).toEqual({ w: ["n"], b: ["p", "p", "r"], lead: 4 });
  });

  it("is negative when black is ahead", () => expect(at("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1").lead).toBe(-9));

  it("counts a promoted queen as material without a negative loss", () => {
    expect(at("4k3/8/8/8/8/8/8/QQ2K3 w - - 0 1")).toMatchObject({ lead: 18, w: ["p", "p", "p", "p", "p", "p", "p", "p", "n", "n", "b", "b", "r", "r"] });
  });
});
