import { describe, expect, it } from "vitest";
import { lineToSanFens } from "./bestLine";
import { reasonText } from "./reasonText";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("lineToSanFens", () => {
  it("converts a UCI line to SAN and FENs", () => {
    const r = lineToSanFens(START, ["e2e4", "e7e5", "g1f3"]);
    expect(r.sans).toEqual(["e4", "e5", "Nf3"]);
    expect(r.fens).toHaveLength(4);
    expect(r.fens[0]).toBe(START);
  });
  it("stops at the first illegal move", () => {
    const r = lineToSanFens(START, ["e2e4", "e2e4", "e7e5"]);
    expect(r.sans).toEqual(["e4"]);
    expect(r.fens).toHaveLength(2);
  });
});

describe("reasonText", () => {
  const free = "4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1"; // Qxd5+ wins the queen
  it("good moves get no reason", () => expect(reasonText(START, "e2e4", "Best")).toBe(""));
  it("names the piece the opponent takes", () => {
    // Qd1-d4?? hangs the queen to ...Qxd4
    expect(reasonText(free, "d1d4", "Blunder", ["d1d5"], ["d5d4", "e1e2"])).toBe("흑이 퀸을 잡아요.");
  });
  it("does not claim a loss when it is recaptured", () => {
    const fen = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";
    expect(reasonText(fen, "e4d5", "Inaccuracy", [], [])).toBe("더 좋은 수가 있었어요.");
  });
  it("mate against the mover", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 1";
    expect(reasonText(fen, "g2g4", "Blunder", [], ["e7e5", "a2a3", "d8h4"])).toBe("체크메이트를 당해요.");
  });
  it("best line wins a piece or mates", () => {
    expect(reasonText(free, "e1e2", "Miss", ["d1d5", "e8f8", "d5d1", "f8e8"], ["d5d1"])).toBe("최선 수는 퀸을 잡는 수였어요.");
    const mate = "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1";
    expect(reasonText(mate, "e1d1", "Miss", ["a1a8"], ["g8f8"])).toBe("최선 수는 체크메이트로 이어졌어요.");
  });
  it("does not name a recaptured queen", () => {
    const fen = "r2qk2r/5p2/8/6N1/8/8/8/3QK3 b - - 0 1";
    expect(reasonText(fen, "a8a7", "Mistake", [], ["d1d8", "e8d8", "g5f7", "d8e8"])).toBe("백이 폰을 잡아요.");
  });
  it("does not claim a best-line win after a bad trade", () => {
    const fen = "r2rk3/5p2/8/6N1/8/8/8/3QK3 w - - 0 1";
    expect(reasonText(fen, "e1e2", "Mistake", ["d1d8", "a8d8", "g5f7", "d8d7"], ["a8a7"])).toBe("더 좋은 수가 있었어요.");
  });
  it("mate in the stored eval", () => {
    expect(reasonText(START, "a2a3", "Blunder", [], [], { type: "mate", value: -3 })).toBe("체크메이트를 당할 수 있어요.");
  });
  it("falls back when unsure", () => expect(reasonText(START, "a2a3", "Mistake", ["e2e4"], ["e7e5"])).toBe("더 좋은 수가 있었어요."));
});
