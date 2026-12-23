import { describe, expect, it } from "vitest";
import { catalog, type Opening } from "../openings/catalog";
import { buildLichessCatalog } from "../openings/lichessCatalog";
import a from "../openings/data/a-openings.json";
import b from "../openings/data/b-openings.json";
import c from "../openings/data/c-openings.json";
import d from "../openings/data/d-openings.json";
import e from "../openings/data/e-openings.json";
import { buildTree, familyKey, familyKeyOf, familyLines, groupFamilies, nodeAt } from "./tree";

const lichess = buildLichessCatalog([...a, ...b, ...c, ...d, ...e]);
const curated = catalog.openings;
const mk = (id: string, name: string, moves: string): Opening => ({
  openingId: id, name, eco: "A00", stage: "기초", lines: [{ lineId: `${id}-l`, title: "t", moves: moves.split(" ") }],
});

describe("familyKey", () => {
  it("strips variation suffix", () => {
    expect(familyKey("Italian Game: Two Knights Defense")).toBe("italiangame");
    expect(familyKey("Italian Game")).toBe("italiangame");
  });
});

describe("buildTree", () => {
  const lines = [
    { name: "A", moves: ["e2e4", "e7e5", "g1f3"] },
    { name: "B", moves: ["e2e4", "e7e5", "f1c4"] },
    { name: "C", moves: ["e2e4", "c7c5"] },
  ];
  it("counts and sorts children", () => {
    const root = buildTree(lines);
    expect(root.move).toBeNull();
    expect(root.count).toBe(3);
    expect(root.children[0].move).toBe("e2e4");
    expect(root.children[0].count).toBe(3);
    expect(root.children[0].children[0].move).toBe("e7e5");
    expect(root.children[0].children[0].count).toBe(2);
    expect(nodeAt(root, ["e2e4", "e7e5"])!.children.map((n) => n.move)).toEqual(["f1c4", "g1f3"]);
    expect(nodeAt(root, ["d2d4"])).toBeUndefined();
  });
  it("names: ending line first, else biggest child", () => {
    const root = buildTree([...lines, { name: "E", moves: ["e2e4", "e7e5"] }]);
    expect(nodeAt(root, ["e2e4", "e7e5"])!.name).toBe("E");
    const r2 = buildTree(lines);
    expect(nodeAt(r2, ["e2e4"])!.name).toBe("B"); // e7e5 child wins, its tie broken by move order -> f1c4 -> B
  });
});

describe("families", () => {
  const catalogs = { curated, lichess, saved: [] as Opening[] };
  it("keys", () => {
    const italian = curated.find((o) => o.openingId === "italian-game")!;
    expect(familyKeyOf(italian, catalogs)).toBe("italiangame");
    const pgn = mk("my-pgn", "Mine", "e2e4");
    expect(familyKeyOf(pgn, { ...catalogs, saved: [pgn] })).toBe("pgn:my-pgn");
    const fake = mk("fake", "Fake", "z9z9 y8y8");
    expect(familyKeyOf(fake, { curated: [fake], lichess, saved: [] })).toBe("curated:fake");
  });
  it("lines include curated", () => {
    const lines = familyLines("italiangame", catalogs);
    expect(lines.some((l) => l.moves.join(" ") === curated.find((o) => o.openingId === "italian-game")!.lines[0].moves.join(" ") && l.name === "이탈리안 게임")).toBe(true);
    expect(familyLines("curated:x", catalogs)).toEqual([]);
  });
  it("memo follows in-place changes to a Catalogs object", () => {
    const fake = mk("fake2", "Fake", "z9z9 y8y8");
    const cats = { curated: [fake], lichess: [] as Opening[], saved: [] as Opening[] };
    expect(familyKeyOf(fake, cats)).toBe("curated:fake2");
    cats.lichess = [mk("lz", "Zed Opening: Main", "z9z9 y8y8 x7x7")];
    expect(familyKeyOf(fake, cats)).toBe("zedopening");
    cats.lichess.push(mk("lz2", "Zed Opening: Side", "z9z9"));
    expect(familyLines("zedopening", cats).map((l) => l.name)).toEqual(["Zed Opening: Main", "Zed Opening: Side", "Fake"]);
  });
});

describe("groupFamilies", () => {
  const catalogs = { curated, lichess, saved: [mk("game-1", "내 대국: 2024, 봄", "a2a3")] };
  const families = groupFamilies([...curated, ...lichess, ...catalogs.saved], catalogs);
  it("folds every variation of a family into one entry named after the curated opening", () => {
    const sicilian = families.get("siciliandefense")!;
    expect(sicilian.label).toBe("시실리안 디펜스");
    expect(sicilian.size).toBe(lichess.filter((o) => familyKey(o.name) === "siciliandefense").length + 2); // + 시실리안 디펜스, 나이도프
    expect(families.size).toBeLessThan(200);
    expect([...families.values()].reduce((sum, f) => sum + f.size, 0)).toBe(curated.length + lichess.length + 1);
  });
  it("names a Lichess-only family by the part before the colon, and keeps a saved game's name whole", () => {
    expect(families.get("alekhinedefense")!.label).toBe("Alekhine Defense");
    expect(families.get("pgn:game-1")!.label).toBe("내 대국: 2024, 봄");
  });
  it("marks a one-opening family that only continues in other families as a stub", () => {
    expect(families.get("queensgambit")!.stub).toBe(true); // 1.d4 d5 2.c4, continued by Accepted and Declined
    expect(families.get("kingsgambit")!.stub).toBe(true);
    expect(families.get("siciliandefense")!.stub).toBeFalsy();
    expect(families.get("pgn:game-1")!.stub).toBeFalsy();
    expect([...families.values()].filter((f) => f.stub).length).toBeLessThan(20);
  });
});
