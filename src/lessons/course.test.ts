import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { catalog } from "../openings/catalog";
import { buildLichessCatalog } from "../openings/lichessCatalog";
import a from "../openings/data/a-openings.json";
import b from "../openings/data/b-openings.json";
import c from "../openings/data/c-openings.json";
import d from "../openings/data/d-openings.json";
import e from "../openings/data/e-openings.json";
import { buildCourse, findStep, GOOD_MOVE_LOSS, judgeLessonMove, keepReviewRecord, lessonReviewCounts, lessonVerdictCopy } from "./course";
import { buildTree, familyKey, familyKeyOf, familyLines } from "./tree";

const tree = (...lines: string[][]) => buildTree(lines.map((moves) => ({ name: "N", moves })));
const steps = (root: ReturnType<typeof tree>, side: "w" | "b" = "w") =>
  buildCourse("k", side, root).lessons.flatMap((l) => l.steps);

describe("buildCourse", () => {
  it("groups three of my moves per step", () => {
    const s = steps(tree(["m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7"]));
    expect(s.map((x) => [x.start, x.moves.length])).toEqual([[0, 5], [5, 7]]);
  });
  it("drops trailing opponent move", () => {
    const s = steps(tree(["w1", "b1", "w2", "b2"]));
    expect(s).toHaveLength(1);
    expect(s[0].moves).toEqual(["w1", "b1", "w2"]);
  });
  it("skips learned part", () => {
    const s = steps(tree(["w1", "b1", "w2"], ["w1", "b1'", "w2'"]));
    expect(s).toHaveLength(2);
    expect(s[1].start).toBe(1);
    expect(s[1].moves).toEqual(["w1", "b1'", "w2'"]);
  });
  it("no step when no move of mine; empty lessons", () => {
    expect(steps(tree(["w1"]), "b")).toEqual([]);
    expect(buildCourse("k", "b", tree(["w1"])).lessons).toEqual([]);
  });
  it("prunes my turn to the most common child", () => {
    const s = steps(tree(["w1", "b1", "w2"], ["w1", "b1", "w2"], ["w1", "b1", "w3"]));
    expect(s.some((x) => x.moves.includes("w3"))).toBe(false);
  });
  it("my turn prefers a child on a curated line over a more common one", () => {
    const root = buildTree([
      { name: "N", moves: ["w1", "b1", "w2"] }, { name: "N", moves: ["w1", "b1", "w2"] },
      { name: "C", moves: ["w1", "b1", "w3"], curated: true },
      { name: "N", moves: ["w1", "b2", "w2"] }, { name: "N", moves: ["w1", "b2", "w2"] }, { name: "N", moves: ["w1", "b2", "w4"] },
    ]);
    const s = steps(root);
    expect(s.map((x) => x.moves)).toEqual([["w1", "b1", "w3"], ["w1", "b2", "w2"]]); // under b2 no curated line: count decides
    expect(s.some((x) => x.moves.includes("w4") || x.moves.join() === "w1,b1,w2")).toBe(false);
  });
  it("curated preference leaves opponent nodes alone", () => {
    const root = buildTree([
      { name: "N", moves: ["w1", "b1", "w2"] }, { name: "N", moves: ["w1", "b1", "w2"] },
      { name: "C", moves: ["w1", "b2", "w3"], curated: true },
    ]);
    // b1/b2 are opponent moves: both stay, most common first, even though only b2 is curated
    expect(steps(root).map((x) => x.moves)).toEqual([["w1", "b1", "w2"], ["w1", "b2", "w3"]]);
  });
  it("real catalog: curated openings teach their own line on their natural side", () => {
    const lichess = buildLichessCatalog([...a, ...b, ...c, ...d, ...e]);
    const cats = { curated: catalog.openings, lichess, saved: [] };
    const cases = [["italian-game", "w"], ["london-system", "w"], ["scotch-game", "w"], ["english-opening", "w"], ["scandinavian", "b"], ["semi-slav", "b"]] as const;
    for (const [id, side] of cases) {
      const opening = catalog.openings.find((o) => o.openingId === id)!;
      const key = familyKeyOf(opening, cats);
      const lesson1 = buildCourse(key, side, buildTree(familyLines(key, cats))).lessons[0].steps;
      const moves = opening.lines[0].moves;
      for (let i = side === "w" ? 0 : 1; i < moves.length; i += 2) {
        expect(lesson1.some((st) => moves.slice(0, i + 1).every((m, j) => st.moves[j] === m)), `${id} ply ${i} ${moves[i]}`).toBe(true);
      }
    }
    const italian = catalog.openings.find((o) => o.openingId === "italian-game")!;
    const italianSteps = buildCourse("italiangame", "w", buildTree(familyLines(familyKeyOf(italian, cats), cats))).lessons[0].steps;
    expect(italianSteps.some((st) => st.moves.slice(0, 7).join(" ") === "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3")).toBe(true); // 4.c3
  });
  it("splits 10 steps per lesson", () => {
    const lines = Array.from({ length: 25 }, (_, i) => ["w1", `b${i}`, "w2"]);
    const lessons = buildCourse("k", "w", tree(...lines)).lessons;
    expect(lessons.map((l) => l.steps.length)).toEqual([10, 10, 5]);
    expect(lessons[0].title).toBe("레슨 1 · N");
    const named = buildCourse("k", "w", buildTree([{ name: "Sicilian Defense: Dragon Variation, Yugoslav Attack", moves: ["w1", "b1", "w2"] }])).lessons;
    expect(named[0].title).toBe("레슨 1 · Dragon Variation"); // the family is already chosen, so only the variation is shown
    expect(lessons[2].index).toBe(2);
  });
  it("uses step:<start>:<moves joined by commas> ids", () => {
    const s = steps(tree(["w1", "b1", "w2"], ["w1", "b1'", "w2'"]));
    expect(s.map((x) => x.id)).toEqual(["step:0:w1,b1,w2", "step:1:w1,b1',w2'"]);
  });
  it("is deterministic and findStep works", () => {
    const lines = [["w1", "b1", "w2"], ["w1", "b2", "w3"]];
    const c1 = buildCourse("k", "w", tree(...lines));
    expect(c1).toEqual(buildCourse("k", "w", tree(...lines)));
    const step = c1.lessons[0].steps[1];
    expect(findStep(c1, step.id)?.step).toBe(step);
    expect(findStep(c1, "nope")).toBeUndefined();
  });
  it("handles real Sicilian Defense (black) quickly with legal moves", () => {
    const lichess = buildLichessCatalog([...a, ...b, ...c, ...d, ...e]);
    const t0 = performance.now();
    const root = buildTree(familyLines(familyKey("Sicilian Defense"), { curated: catalog.openings, lichess, saved: [] }));
    const course = buildCourse(familyKey("Sicilian Defense"), "b", root);
    expect(performance.now() - t0).toBeLessThan(1500); // cold: first familyLines call for a fresh Catalogs
    expect(course.lessons.length).toBeGreaterThanOrEqual(2);
    for (const step of course.lessons.flatMap((l) => l.steps)) {
      const game = new Chess();
      for (const uci of step.moves) {
        expect(() => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })).not.toThrow();
      }
    }
  });
});

describe("judgeLessonMove", () => {
  const root = tree(["e2e4", "e7e5"], ["e2e4", "c7c5"], ["d2d4", "d7d5"]);
  it("judges", () => {
    expect(judgeLessonMove(root, ["e2e4"], "e7e5", "e7e5")).toBe("lesson");
    expect(judgeLessonMove(root, ["e2e4"], "e7e5", "c7c5")).toBe("alternative");
    expect(judgeLessonMove(root, ["e2e4"], "e7e5", "d7d5", 0)).toBe("good");
    expect(judgeLessonMove(root, ["e2e4"], "e7e5", "a7a6", 0.3)).toBe("mistake");
  });
  it("boundaries use loss", () => {
    const j = (loss?: number) => judgeLessonMove(root, ["e2e4"], "e7e5", "a7a6", loss);
    expect(j(0.0499)).toBe("good");
    expect(j(GOOD_MOVE_LOSS)).toBe("mistake");
    expect(j(undefined)).toBe("mistake");
  });
});


describe("lessonVerdictCopy", () => {
  it("uses the spec wording for another theory move", () => {
    expect(lessonVerdictCopy("alternative", "Bc4", "Nf3", "Italian Game")).toEqual({
      title: "다른 이론 수예요",
      body: "Bc4도 이론 수예요 (Italian Game).\n이 레슨은 Nf3를 배워요.",
    });
  });

  it("uses the spec wording for a good move outside the tree", () => {
    expect(lessonVerdictCopy("good", "h3", "Nf3", "")).toEqual({
      title: "괜찮은 수예요",
      body: "h3도 둘 만해요.\n이 레슨은 Nf3를 배워요.",
    });
  });
});

describe("lesson review helpers", () => {
  const course = buildCourse("k", "w", tree(["w1", "b1", "w2", "b2", "w3", "b3", "w4", "b4", "w5"], ["w1", "b1'", "w2'"]));
  const [first, second] = course.lessons.flatMap((l) => l.steps);
  const rec = (lineId: string, openingId = "family:k", side: "w" | "b" = "w") => ({ openingId, lineId, side });
  it("keeps line records and step records whose step is in the course", () => {
    const courseOf = (key: string, side: "w" | "b") => (key === "k" && side === "w" ? course : buildCourse(key, side, tree()));
    expect(keepReviewRecord(rec("line-1", "italian"), courseOf)).toBe(true);
    expect(keepReviewRecord(rec(first.id), courseOf)).toBe(true);
    expect(keepReviewRecord(rec("step:0:bogus"), courseOf)).toBe(false);
    expect(keepReviewRecord(rec(first.id, "family:k", "b"), courseOf)).toBe(false);
    expect(keepReviewRecord(rec(first.id, "family:gone"), courseOf)).toBe(false);
  });
  it("counts due steps per lesson for this family and side only", () => {
    const counts = lessonReviewCounts(course, [rec(first.id), rec(second.id), rec(first.id, "family:other"), rec(second.id, "family:k", "b"), rec("x", "italian")]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(2);
    expect(counts).toHaveLength(course.lessons.length);
  });
});