import type { TrainingSide } from "../openings/catalog";
import type { LineProgress } from "./progress";

const DAY = 86400000;

export const sideLabel = (side: TrainingSide): "백" | "흑" => (side === "w" ? "백" : "흑");

const daysAgo = (ms: number): string => {
  const n = Math.max(0, Math.floor(ms / DAY)); // elapsed 24h blocks, negative -> 0
  return n === 0 ? "오늘" : `${n}일 전`;
};

/** Empty string when dates are broken or the due date is still in the future (possible for 복습 필요 records on imported/legacy data, which buildReviewQueue admits). */
export function reviewReason(item: LineProgress, now = new Date()): string {
  const updated = new Date(item.updatedAt).getTime();
  if (Number.isNaN(updated)) return "";
  const last = daysAgo(now.getTime() - updated);
  if (item.nextReviewAt === null) return `지난번에 실수나 힌트가 있었어요 · ${last}`;
  const due = new Date(item.nextReviewAt).getTime();
  if (Number.isNaN(due)) return "";
  const overdue = now.getTime() - due;
  if (overdue < 0) return "";
  return `${overdue >= DAY ? "예정일이 지났어요" : "오늘이 복습 예정일이에요"} · 마지막 연습 ${last}`;
}

export const reviewContextText = (i: { remaining: number; title: string; where: string; side: TrainingSide; reason: string }) => ({
  head: `복습 · 남은 ${i.remaining}개`,
  title: i.title,
  meta: `${i.where} · ${sideLabel(i.side)}`,
  reason: i.reason,
});
