import { describe, expect, it } from "vitest";
import { PACK_THEMES } from "./packBuild";
import { BAND_LABELS, cachedLoader, filterPack, loadPack, nextUnsolved, packSolvedIds, parsePack, sanOf, THEME_LABELS, type PackPuzzle } from "./pack";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const item = (o: Record<string, unknown> = {}) => ({ id: "abc", fen: START, moves: "e2e4 e7e5", rating: 1500, theme: "fork", ...o });
const raw = (puzzles: unknown) => ({ schemaVersion: 1, puzzles });

describe("packSolvedIds / sanOf", () => {
  it("collects only pack puzzle ids", () => {
    const ids = packSolvedIds([{ openingId: "puzzle:lichess:abc" }, { openingId: "puzzle:g1:3" }, { openingId: "italian" }]);
    expect([...ids]).toEqual(["lichess:abc"]);
  });
  it("gives SAN, or the uci when illegal", () => {
    expect(sanOf(START, "e2e4")).toBe("e4");
    expect(sanOf(START, "e2e5")).toBe("e2e5");
  });
});

describe("parsePack", () => {
  it("parses a valid entry", () => {
    const [p] = parsePack(raw([item()]));
    expect(p).toEqual({ id: "lichess:abc", fen: START, moves: ["e2e4", "e7e5"], rating: 1500, theme: "fork", band: "normal", side: "b" });
  });
  it("drops odd entries", () => {
    const bad = [item({ theme: "nope" }), item({ moves: "e2e4" }), item({ moves: "e2e4 e7e5 g1f3 g8f6 f3e5 f6e4 e5c6 d7c6 d2d3" }),
      item({ fen: "bad fen" }), item({ rating: "x" }), null, 5, item({ moves: 3 }),
      item({ moves: "e2e4  e7e5" }), item({ moves: "xx yy zz aa" }), item({ moves: "e2e4 e7e5 g1f3" }), item({ moves: "e2e4 e7e5 " })];
    expect(parsePack(raw([...bad, item({ moves: "e2e4 e7e5" })]))).toHaveLength(1);
  });
  it("sets side for black-to-move FENs", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    expect(parsePack(raw([item({ fen, moves: "e7e5 g1f3" })]))[0].side).toBe("w");
  });
  it("throws on wrong shape", () => {
    expect(() => parsePack({ schemaVersion: 2, puzzles: [] })).toThrow();
    expect(() => parsePack(raw("x"))).toThrow();
    expect(() => parsePack(null)).toThrow();
  });
});

const mk = (id: string, theme: PackPuzzle["theme"], band: PackPuzzle["band"]): PackPuzzle =>
  ({ id, fen: START, moves: [], rating: 0, theme, band, side: "w" });
const list = [mk("a", "fork", "easy"), mk("b", "pin", "easy"), mk("c", "fork", "hard"), mk("d", "pin", "hard")];

describe("filterPack", () => {
  it("filters", () => {
    expect(filterPack(list, {}).length).toBe(4);
    expect(filterPack(list, { theme: "fork" }).map((p) => p.id)).toEqual(["a", "c"]);
    expect(filterPack(list, { band: "hard" }).map((p) => p.id)).toEqual(["c", "d"]);
    expect(filterPack(list, { theme: "pin", band: "hard" }).map((p) => p.id)).toEqual(["d"]);
  });
});

describe("nextUnsolved", () => {
  it("works", () => {
    expect(nextUnsolved(list, new Set(["b"]), "a")?.id).toBe("c");
    expect(nextUnsolved(list, new Set(["d"]), "c")?.id).toBe("a");
    expect(nextUnsolved(list, new Set(list.map((p) => p.id)), "a")).toBeUndefined();
    expect(nextUnsolved(list, new Set(["a"]), "zzz")?.id).toBe("b");
    expect(nextUnsolved(list, new Set())?.id).toBe("a");
  });
});

describe("labels", () => {
  it("cover all themes and bands", () => {
    for (const t of PACK_THEMES) expect(THEME_LABELS[t]).toBeTruthy();
    expect(Object.keys(BAND_LABELS)).toHaveLength(3);
    expect(PACK_THEMES.map((t) => THEME_LABELS[t])).toEqual(["포크", "핀", "스큐어", "디스커버드 어택", "1수 메이트", "2수 메이트", "3수 메이트", "방치된 기물", "백랭크 메이트", "유인"]);
  });
});

describe("loadPack", () => {
  it("loads the real pack once", async () => {
    const a = await loadPack();
    expect(a.length).toBeGreaterThan(0);
    expect(await loadPack()).toBe(a);
  });
  it("concurrent calls share one result", async () => {
    const [x, y] = await Promise.all([loadPack(), loadPack()]);
    expect(x).toBe(y);
  });
  it("cachedLoader shares concurrent calls and does not cache failure", async () => {
    let n = 0;
    const load = cachedLoader(async () => { n += 1; if (n === 1) throw new Error("x"); return [n]; });
    await expect(load()).rejects.toThrow();
    const [a, b] = await Promise.all([load(), load()]);
    expect(a).toBe(b);
    expect(n).toBe(2);
  });
});
