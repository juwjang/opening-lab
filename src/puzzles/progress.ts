import type { LineProgress } from "../progress/progress";

export const PUZZLE_PREFIX = "puzzle:";

export const puzzleOpeningId = (id: string): string => `${PUZZLE_PREFIX}${id}`;

export const isPuzzleProgress = (item: LineProgress): boolean => item.openingId.startsWith(PUZZLE_PREFIX);

export const puzzleIdOf = (item: LineProgress): string | undefined =>
  isPuzzleProgress(item) ? item.openingId.slice(PUZZLE_PREFIX.length) : undefined;

// Puzzle records survive only while their puzzle still exists with the same side; other records always stay.
export const keepPuzzleRecord = (item: LineProgress, existing: ReadonlyMap<string, "w" | "b">): boolean => {
  const id = puzzleIdOf(item);
  if (id === undefined) return true;
  return existing.get(id) === item.side && item.lineId === "puzzle";
};

// Due puzzles must not block opening/lesson reviews, so they go last (stable within each group).
export const puzzleLast = (queue: LineProgress[]): LineProgress[] => [
  ...queue.filter((i) => !isPuzzleProgress(i)),
  ...queue.filter(isPuzzleProgress)
];
