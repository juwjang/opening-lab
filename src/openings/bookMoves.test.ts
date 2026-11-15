import { describe, expect, it } from "vitest";
import { bookPlies, buildBookSet } from "./bookMoves";
import { catalog, type Opening } from "./catalog";
import { loadLichessCatalog, mergeOpeningCatalog } from "./lichessCatalog";
import { replayPgn } from "../review/replay";

const line = (moves: string[]): Opening => ({ openingId: moves.join(""), name: "x", eco: "A00", stage: "기초", lines: [{ lineId: "l", title: "t", moves }] });

describe("book moves", () => {
  it("only counts positions that keep branching", () => {
    const set = buildBookSet([line(["e2e4", "e7e5"]), line(["e2e4", "e7e5", "f2f4"]), line(["e2e4", "e7e5", "g1f3"]), line(["e2e4", "e7e5", "f2f4", "g8f6"])]);
    expect([...set]).toEqual(["e2e4", "e2e4 e7e5"]);
  });
  it("stops at the first move that leaves the set, and never returns", () => {
    const set = new Set(["d2d4", "d2d4 d7d5"]);
    expect(bookPlies(["d2d4", "d7d5", "c2c4", "d5c4"], set)).toEqual([true, true, false, false]);
    expect(bookPlies(["e2e4", "d7d5"], set)).toEqual([false, false]);
  });
  describe("real catalog", () => {
    const book = async (pgn: string) => bookPlies(replayPgn(pgn)!.moves.map((m) => m.uci), buildBookSet(mergeOpeningCatalog(catalog.openings, await loadLichessCatalog())));
    it("King's Gambit sideline 2...Nf6 is not book", async () => {
      expect(await book("1. e4 e5 2. f4 Nf6 3. Qf3 d5")).toEqual([true, true, true, false, false, false]);
    });
    it.each([
      ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5", 6], ["1. e4 c5 2. Nf3 d6", 4], ["1. d4 d5 2. c4 e6", 4],
    ])("keeps mainstream %s in book", async (pgn, n) => {
      expect(await book(pgn)).toEqual(Array(n).fill(true));
    });
  });
});
