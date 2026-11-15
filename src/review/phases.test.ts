import { describe, expect, it } from "vitest";
import { plyPhases, phaseAccuracy } from "./phases";
import { replayPgn } from "./replay";
import { matchGameOpening, matchOpening } from "./openingInfo";
import type { Opening } from "../openings/catalog";
import { catalog } from "../openings/catalog";
import { sampleReview } from "./testFixtures";

const phases = (pgn: string, book: boolean[] = []) => plyPhases(replayPgn(pgn)!.positions, book);

describe("plyPhases", () => {
  it("short game: opening then middlegame, no endgame", () => {
    const p = phases("1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0");
    expect(p).toHaveLength(7);
    expect(p.includes("endgame")).toBe(false);
    expect(p[0]).toBe("opening");
  });
  it("book plies keep the opening alive even with developed pieces (until ply 20)", () => {
    const pgn = "1. Nf3 Nf6 2. Nc3 Nc6 3. e3 e6 4. Be2 Be7";
    expect(phases(pgn)[7]).toBe("middlegame");
    expect(phases(pgn, Array(8).fill(true))[7]).toBe("opening");
    const long = replayPgn("1. Nf3 Nf6 2. Nc3 Nc6 3. e3 e6 4. Be2 Be7 5. O-O O-O 6. d3 d6 7. h3 h6 8. a3 a6 9. b3 b6 10. Bb2 Bb7 11. Nd4 Nxd4")!;
    expect(plyPhases(long.positions, Array(22).fill(true))[21]).toBe("middlegame");
  });
  it("long game reaches an endgame and stays there", () => {
    const p = phases("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. Nxe5 Qd4 6. Nf3 Qxe4+ 7. Qe2 Qxe2+ 8. Kxe2 Bg4 9. Rf1 O-O-O 10. d3 Bd6 11. Nbd2 Nf6 12. Nc4 Bc5 13. Bd2 Rhe8+ 14. Kd1 Nd5 15. h3 Bxf3+ 16. gxf3 Re5 17. Nxe5 Bxf2 18. Nxc6 bxc6 19. Rxf2 Nb4 20. Bxb4 f6");
    expect(p[p.length - 1]).toBe("endgame");
    expect(p.indexOf("endgame")).toBeGreaterThan(p.indexOf("middlegame"));
    expect(p.slice(p.indexOf("endgame")).every((x) => x === "endgame")).toBe(true);
  });
  it("early queen trade is a middlegame, not an endgame", () => {
    const p = phases("1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Nxd4 5. Qxd4 Qf6 6. Qxf6 Nxf6 7. Nc3 Bb4 8. Bd2 O-O 9. O-O-O d6 10. f3 Be6 11. a3 Bxc3 12. Bxc3 Nd7 13. Kb1 a6 14. h4 h6");
    expect(p.includes("endgame")).toBe(false);
    expect(p[p.length - 1]).toBe("middlegame");
  });
});

describe("phaseAccuracy", () => {
  it("averages per side/phase and leaves empty phases undefined", () => {
    const r = sampleReview(4);
    r.moves[0].accuracy = 50;
    const acc = phaseAccuracy(r.moves, ["opening", "opening", "middlegame", "middlegame"]);
    expect(acc.w.opening).toBe(50);
    expect(acc.b.middlegame).toBe(100);
    expect(acc.w.endgame).toBeUndefined();
  });
});

const op = (name: string, eco: string, moves: string): Opening => ({ openingId: name, name, eco, stage: "기초", lines: [{ lineId: name, title: "", moves: moves.split(" ") }] });

describe("matchOpening", () => {
  it("picks the deepest matching line", () => {
    const o = matchOpening(catalog.openings, "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 a7a6".split(" "));
    expect(o).toEqual({ name: "이탈리안 게임", eco: "C50", plies: 9 });
    expect(matchOpening(catalog.openings, ["a2a3"])).toBeNull();
  });
});

describe("matchGameOpening language policy", () => {
  const ucis = "e2e4 c7c6 d2d4 d7d5 b1c3".split(" ");
  it("curated-only", () => {
    expect(matchGameOpening([op("카로칸", "B10", "e2e4 c7c6")], [], ucis)).toEqual({ name: "카로칸", eco: "B10", plies: 2 });
  });
  it("lichess-only", () => {
    expect(matchGameOpening([], [op("Caro-Kann", "B12", "e2e4 c7c6 d2d4")], ucis)).toEqual({ name: "Caro-Kann", eco: "B12", plies: 3 });
  });
  it("tie keeps the Korean name without a detail line", () => {
    expect(matchGameOpening([op("카로칸", "B10", "e2e4 c7c6")], [op("Caro-Kann", "B10", "e2e4 c7c6")], ucis)?.detail).toBeUndefined();
  });
  it("deeper English line becomes the detail and sets the departure depth", () => {
    expect(matchGameOpening([op("카로칸", "B10", "e2e4 c7c6")], [op("Caro-Kann: Advance", "B12", "e2e4 c7c6 d2d4 d7d5")], ucis))
      .toEqual({ name: "카로칸", eco: "B10", plies: 4, detail: { name: "Caro-Kann: Advance", eco: "B12" } });
  });
});

describe("edge cases", () => {
  it("partial reviews (startPly > 0): opening phase follows matched plies, early plies simply have no review move", () => {
    const g = replayPgn("1. Nf3 Nf6 2. Nc3 Nc6 3. e3 e6 4. Be2 Be7")!;
    const p = plyPhases(g.positions, Array.from({ length: g.positions.length }, (_, i) => i < 8));
    expect(p[7]).toBe("opening");
    const r = sampleReview(8);
    r.moves = r.moves.slice(4);
    const acc = phaseAccuracy(r.moves, p);
    expect(acc.w.opening).toBe(100);
    expect(acc.w.endgame).toBeUndefined();
  });
  it("promotion adds the new queen to material", () => {
    const g = replayPgn(['[SetUp "1"]', '[FEN "4k3/P7/8/8/8/8/R7/R3K2R w - - 0 1"]', "", "1. a8=Q+ Kd7"].join("\n"))!;
    expect(plyPhases(g.positions).includes("endgame")).toBe(false);
  });
  it("handles 300 plies", () => {
    const fen = "4k3/8/8/8/8/8/8/4K3 w - - 0 1";
    const p = plyPhases(Array(301).fill(fen));
    expect(p).toHaveLength(300);
    expect(p[299]).toBe("endgame");
  });
});
