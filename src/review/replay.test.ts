import { describe, expect, it } from "vitest";
import { replayPgn } from "./replay";

describe("replayPgn", () => {
  it("handles fool's mate", () => {
    const r = replayPgn("1. f3 e5 2. g4 Qh4#")!;
    expect(r.moves).toHaveLength(4);
    expect(r.positions).toHaveLength(5);
    expect(r.over).toBe(true);
    expect(r.finalScore).toEqual({ type: "mate", value: 1 });
    expect(r.moves[3].color).toBe("b");
  });
  it("scores threefold repetition as a draw", () => {
    const r = replayPgn("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8")!;
    expect(r.over).toBe(true);
    expect(r.finalScore).toEqual({ type: "cp", value: 0 });
  });
  it("handles unfinished games and headers", () => {
    const r = replayPgn("1. e4 e5")!;
    expect(r.over).toBe(false);
    expect(r.finalScore).toBeUndefined();
    expect(replayPgn('[Event "x"]\n[Result "*"]\n\n1. e4 e5 *')!.moves).toHaveLength(2);
  });
  it("records promotion uci and san", () => {
    const m = replayPgn("1. a4 b5 2. axb5 a6 3. bxa6 Nc6 4. a7 Nb8 5. axb8=Q")!.moves.at(-1)!;
    expect(m.uci).toBe("a7b8q");
    expect(m.san).toBe("axb8=Q");
  });
  it("accepts older saves with two trailing result tokens", () => {
    expect(replayPgn('[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# * 0-1')!.moves).toHaveLength(4);
  });
  it("returns null for garbage", () => {
    expect(replayPgn("garbage ###")).toBeNull();
  });
});
