import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { illegalReason } from "./illegalReason";

const after = (moves: string) => { const game = new Chess(); moves.split(" ").forEach((san) => game.move(san)); return game.fen(); };
const ITALIAN = "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+";

describe("illegalReason", () => {
  it("names the pin and the line from the pinning piece to the king", () => {
    expect(illegalReason(after(`${ITALIAN} Nc3 Nxe4`), "c3", "e4")).toEqual({ text: "c3 나이트는 핀이에요. 움직이면 b4 비숍이 킹을 잡아요.", from: "b4", to: "e1" });
  });

  it("says the check comes first", () => {
    expect(illegalReason(after(ITALIAN), "a2", "a3")).toEqual({ text: "체크예요. b4 비숍의 체크부터 막아야 해요.", from: "b4", to: "e1" });
  });

  it("names the piece that guards the king's square", () => {
    expect(illegalReason("4k3/8/8/8/8/8/4r3/3K4 w - - 0 1", "d1", "d2")).toEqual({ text: "그 칸은 e2 룩이 공격하고 있어요.", from: "e2", to: "d2" });
  });

  it("stays silent for legal moves and for moves the piece cannot make", () => {
    const fen = after(`${ITALIAN} Nc3 Nxe4`);
    expect(illegalReason(fen, "e1", "g1")).toBeNull(); // castling is legal here
    expect(illegalReason(fen, "c3", "c5")).toBeNull(); // not a knight move
    expect(illegalReason(fen, "d4", "d6")).toBeNull(); // a pawn off its start square moves one step
    expect(illegalReason(fen, "b4", "c3")).toBeNull(); // not the mover's piece
  });
});
