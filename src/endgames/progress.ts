import { drillById } from "./drills";
import type { LineProgress } from "../progress/progress";

export const ENDGAME_PREFIX = "endgame:";

export const endgameOpeningId = (drillId: string): string => `${ENDGAME_PREFIX}${drillId}`;

export const isEndgameProgress = (item: LineProgress): boolean => item.openingId.startsWith(ENDGAME_PREFIX);

export const endgameDrillId = (item: LineProgress): string | undefined =>
  isEndgameProgress(item) ? item.openingId.slice(ENDGAME_PREFIX.length) : undefined;

// Endgame records survive only while their drill still exists; other records always stay.
export const keepEndgameRecord = (item: LineProgress): boolean => {
  const id = endgameDrillId(item);
  if (id === undefined) return true;
  const drill = drillById(id);
  return drill !== undefined && item.lineId === "drill" && item.side === drill.side;
};

// Due endgame drills must not block opening/lesson reviews, so they go last (stable within each group).
export const endgameLast = (queue: LineProgress[]): LineProgress[] => [
  ...queue.filter((i) => !isEndgameProgress(i)),
  ...queue.filter(isEndgameProgress)
];
