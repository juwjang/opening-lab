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
  const FALLBACK = "더 좋은 수가 있었어요.";
  it("good moves get no reason", () => expect(reasonText(START, "e2e4", "Best")).toBe(""));
  it("the moved piece is taken", () => {
    // Qd1-d4?? hangs the queen to ...Qxd4
    expect(reasonText(free, "d1d4", "Blunder", ["d1d5"], ["d5d4", "e1e2"])).toBe("옮긴 퀸이 d4에서 잡혀요.");
    // Qxd5 takes a guarded pawn
    expect(reasonText("4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 20", "d1d5", "Blunder", [], ["e6d5"])).toBe("폰을 잡은 퀸이 d5에서 다시 잡혀요.");
  });
  it("an attacked piece is left where it was", () => {
    expect(reasonText("4k3/8/3p4/4N3/8/8/P7/4K3 w - - 0 20", "a2a3", "Blunder", [], ["d6e5"])).toBe("공격받던 e5 나이트를 그대로 둬서 흑이 잡아요.");
  });
  it("the only defender leaves", () => {
    expect(reasonText("3rk3/8/8/8/3B4/5N2/8/4K3 w - - 0 20", "f3g5", "Blunder", [], ["d8d4"])).toBe("나이트가 떠나면서 d4 비숍을 지키지 못해 흑이 잡아요.");
  });
  it("the move opens a line to a piece behind it", () => {
    expect(reasonText("3rk3/8/8/8/8/8/3B4/3Q2K1 w - - 0 20", "d2g5", "Blunder", [], ["d8d1"])).toBe("길이 열리면서 흑이 d1 퀸을 잡아요.");
  });
  it("does not call a piece lost when the line wins it straight back", () => {
    // Qxd3 exd3 Rxe7: the queens come off, so "the queen is taken" would mislead
    const fen = "3r1rk1/p3q1pp/3b4/1p1P1p2/4p3/PP1n1N1P/1BB3P1/3QRK2 w - - 2 24";
    expect(reasonText(fen, "d1d3", "Miss", ["c2d3", "d6a3", "b2a3", "e7a3", "f3g5", "e4d3"], ["e4d3", "e1e7", "d6e7", "c2d3"])).toBe(FALLBACK);
  });
  it("does not claim a loss when it is recaptured", () => {
    const fen = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";
    expect(reasonText(fen, "e4d5", "Inaccuracy", [], [])).toBe(FALLBACK);
  });
  it("names the tactic in the opponent's reply", () => {
    expect(reasonText("4k3/8/8/8/1n6/8/7P/R3K3 w - - 0 20", "h2h3", "Blunder", [], ["b4c2"])).toBe("흑의 다음 수 Nc2+: 나이트가 킹과 룩을 동시에 공격해요(포크).");
    expect(reasonText("2b1k3/8/8/8/8/5N2/6PP/3QK3 w - - 0 20", "g2g3", "Mistake", [], ["c8g4"])).toBe("흑의 다음 수 Bg4: 비숍이 f3 나이트를 퀸 앞에 묶어요(핀).");
    const fen = "3r1rk1/pp2qppp/3b1n2/3Pp3/1n2P3/1P3N1P/PB2BPP1/2RQR1K1 b - - 0 16"; // ...Nxe4 Bc4 uncovers the e1 rook
    expect(reasonText(fen, "f6e4", "Mistake", ["b4a2", "c1a1"], ["e2c4", "e4f2", "g1f2", "b7b5"])).toBe("백의 다음 수 Bc4: 비숍이 길을 열어 뒤에 있던 룩이 e4 나이트를 공격하게 해요(디스커버드 어택).");
  });
  it("names the tactic the best move had", () => {
    expect(reasonText("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 20", "e1e2", "Miss", ["b5c7"], ["a8a2"])).toBe("최선 수 Nc7+: 나이트가 킹과 룩을 동시에 공격해요(포크).");
    expect(reasonText("8/8/8/r3k3/8/8/8/4K2R w - - 0 40", "e1e2", "Miss", ["h1h5"], ["a5a2"])).toBe("최선 수 Rh5+: 룩이 킹을 공격하고 그 뒤의 룩까지 노려요(스큐어).");
  });
  it("no tactic when the attacking piece can simply be taken", () => {
    // Qxd8+ "forks" king and rook but is recaptured
    const fen = "r2rk3/5p2/8/6N1/8/8/8/3QK3 w - - 0 1";
    expect(reasonText(fen, "e1e2", "Mistake", ["d1d8", "a8d8", "g5f7", "d8d7"], ["a8a7"])).toBe(FALLBACK);
  });
  it("mate against the mover", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 1";
    expect(reasonText(fen, "g2g4", "Blunder", [], ["e7e5", "a2a3", "d8h4"])).toBe("2수 만에 체크메이트를 당해요.");
    const fools = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
    expect(reasonText(fools, "g2g4", "Blunder", [], ["d8h4"])).toBe("다음 수에 체크메이트를 당해요.");
    expect(reasonText(START, "a2a3", "Blunder", [], [], { type: "mate", value: -3 })).toBe("3수 안에 체크메이트를 당할 수 있어요.");
  });
  it("best line wins a piece or mates", () => {
    expect(reasonText(free, "e1e2", "Miss", ["d1d5", "e8f8", "d5d1", "f8e8"], ["d5d1"])).toBe("최선 수는 지켜지지 않은 d5 퀸을 잡는 수였어요.");
    const mate = "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1";
    expect(reasonText(mate, "e1d1", "Miss", ["a1a8"], ["g8f8"])).toBe("최선 수는 바로 체크메이트였어요.");
  });
  it("does not name a recaptured queen", () => {
    const fen = "r2qk2r/5p2/8/6N1/8/8/8/3QK3 b - - 0 1";
    expect(reasonText(fen, "a8a7", "Mistake", [], ["d1d8", "e8d8", "g5f7", "d8e8"])).toBe("백이 폰을 잡아요.");
  });
  it("an uneven trade names both pieces", () => {
    const fen = "2rqk2r/1bp1bppp/pp1pp3/4Pn2/1P1PBB2/5N1P/P1QN1PP1/R3K2R b k - 4 16";
    expect(reasonText(fen, "b7d5", "Inaccuracy", ["b7e4", "c2e4"], ["e4d5", "c7c5", "d5e4", "f5d4"])).toBe("비숍을 내주고 폰만 얻어요.");
  });
  it("in the opening, says what the best move does", () => {
    expect(reasonText(START, "a2a3", "Mistake", ["e2e4"], ["e7e5"])).toBe("최선 수 e4: e4 칸을 차지해 중앙을 장악해요. 비숍과 퀸의 길이 열려요.");
  });
  it("falls back when unsure", () => {
    expect(reasonText(START.replace(/1$/, "20"), "a2a3", "Mistake", ["e2e4"], ["e7e5"])).toBe(FALLBACK);
  });
});
