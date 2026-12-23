import type { TrainingSide } from "../openings/catalog";
import { nodeAt, type TreeNode } from "./tree";
import generatedFixes from "./moveFixes.json";

export interface LessonStep { id: string; moves: string[]; start: number; openingName: string }
export interface Lesson { index: number; title: string; steps: LessonStep[] }
export interface Course { familyKey: string; side: TrainingSide; lessons: Lesson[] }
export type LessonJudgement = "lesson" | "alternative" | "good" | "mistake";
export const GOOD_MOVE_LOSS = 0.05;
/** A lesson never teaches a move the engine rates a Mistake or worse (classifyMove's band). */
export const LESSON_MOVE_MAX_LOSS = 0.10;
/** Per position (moves so far, space-joined): tree moves that lose LESSON_MOVE_MAX_LOSS or more, and the engine's move there. Built by scripts/build-lesson-fixes.mjs. */
export type MoveFixes = Record<string, { avoid: string[]; best: string }>;
const moveFixes: MoveFixes = generatedFixes;

/** A move most of a family's lines play is what the family is, so it stays even when it loses: the Latvian Gambit course still plays 2...f5. */
function avoided(root: TreeNode, path: string[], child: TreeNode, fixes: MoveFixes): boolean {
  return child.count * 2 <= root.count && Boolean(fixes[path.join(" ")]?.avoid.includes(child.move!));
}

const MOVES_PER_STEP = 3;
const STEPS_PER_LESSON = 10;

export function buildCourse(familyKey: string, side: TrainingSide, root: TreeNode, fixes: MoveFixes = moveFixes): Course {
  const mine = side === "w" ? 0 : 1;
  const branches: { moves: string[]; name: string }[] = [];
  // named: the nearest position on the path with a name of its own.
  const walk = (node: TreeNode, path: string[], named: string): void => {
    if (node.own) named = node.name;
    if (node.children.length === 0) {
      if (path.length > 0) branches.push({ moves: path, name: node.name });
      return;
    }
    if (path.length % 2 !== mine) {
      for (const child of node.children) walk(child, [...path, child.move!], named);
      return;
    }
    // My turn: the most common sound child on a curated line, else the most common sound child (children are sorted by count).
    const sound = node.children.filter((c) => !avoided(root, path, c, fixes));
    const child = sound.find((c) => c.preferred) ?? sound[0];
    if (child) walk(child, [...path, child.move!], named);
    // Every named move here is a mistake: teach the engine's move and stop, since no named line follows it.
    else branches.push({ moves: [...path, fixes[path.join(" ")].best], name: named || node.name });
  };
  walk(root, [], "");

  const covered = new Set<string>();
  const steps: LessonStep[] = [];
  for (const { moves, name } of branches) {
    const keys = moves.map((_, i) => moves.slice(0, i + 1).join(" "));
    const firstNew = keys.findIndex((k) => !covered.has(k));
    keys.forEach((k) => covered.add(k));
    if (firstNew < 0) continue;
    const myPlies: number[] = [];
    for (let i = firstNew; i < moves.length; i += 1) if (i % 2 === mine) myPlies.push(i);
    for (let g = 0; g < myPlies.length; g += MOVES_PER_STEP) {
      const group = myPlies.slice(g, g + MOVES_PER_STEP);
      const start = g === 0 ? firstNew : group[0] - 1;
      const stepMoves = moves.slice(0, group[group.length - 1] + 1);
      steps.push({ id: `step:${start}:${stepMoves.join(",")}`, moves: stepMoves, start, openingName: name });
    }
  }

  const lessons: Lesson[] = [];
  for (let i = 0; i < steps.length; i += STEPS_PER_LESSON) {
    const chunk = steps.slice(i, i + STEPS_PER_LESSON);
    const index = lessons.length;
    // The family is already chosen, so a lesson is named by its variation alone: "Sicilian Defense: Dragon Variation, Yugoslav Attack" → "Dragon Variation".
    const name = chunk[0].openingName;
    lessons.push({ index, title: `레슨 ${index + 1} · ${name.split(":")[1]?.split(",")[0].trim() || name}`, steps: chunk });
  }
  return { familyKey, side, lessons };
}

export function findStep(course: Course, stepId: string): { lesson: Lesson; step: LessonStep } | undefined {
  for (const lesson of course.lessons) {
    const step = lesson.steps.find((s) => s.id === stepId);
    if (step) return { lesson, step };
  }
  return undefined;
}

type ReviewRef = { openingId: string; lineId: string; side: TrainingSide };

/** Review-queue filter: line records stay; a step record ("family:<key>") stays only while its course still has that step. */
export function keepReviewRecord(item: ReviewRef, courseOf: (familyKey: string, side: TrainingSide) => Course): boolean {
  if (!item.openingId.startsWith("family:")) return true;
  return Boolean(findStep(courseOf(item.openingId.slice("family:".length), item.side), item.lineId));
}

/** Per lesson, how many of its steps are in the review queue for this course's family and side. */
export function lessonReviewCounts(course: Course, queue: ReviewRef[]): number[] {
  const due = new Set(queue.filter((item) => item.openingId === `family:${course.familyKey}` && item.side === course.side).map((item) => item.lineId));
  return course.lessons.map((lesson) => lesson.steps.filter((step) => due.has(step.id)).length);
}

export function judgeLessonMove(root: TreeNode, path: string[], expected: string, uci: string, loss?: number, fixes: MoveFixes = moveFixes): LessonJudgement {
  if (uci === expected) return "lesson";
  // A named move the lessons skip as a mistake is left to the engine, so it is not praised as theory.
  if (nodeAt(root, path)?.children.some((c) => c.move === uci && !avoided(root, path, c, fixes))) return "alternative";
  if (loss !== undefined && loss < GOOD_MOVE_LOSS) return "good";
  return "mistake";
}

/** Coach title and body for a non-lesson move that is still fine (spec §3.3 wording). */
export function lessonVerdictCopy(kind: "alternative" | "good", san: string, lessonSan: string, name: string): { title: string; body: string } {
  return kind === "alternative"
    ? { title: "다른 이론 수예요", body: `${san}도 이론 수예요 (${name}).\n이 레슨은 ${lessonSan}를 배워요.` }
    : { title: "괜찮은 수예요", body: `${san}도 둘 만해요.\n이 레슨은 ${lessonSan}를 배워요.` };
}
