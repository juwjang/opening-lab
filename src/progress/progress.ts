import type { TrainingSide } from "../openings/catalog";

export type ProgressStatus = "새 항목" | "연습 중" | "복습 필요" | "익힘";
export interface LineProgress {
  key: string;
  openingId: string;
  lineId: string;
  side: TrainingSide;
  streak: number;
  reviewIndex: number;
  status: ProgressStatus;
  nextReviewAt: string | null;
  updatedAt: string;
}

export function progressKey(openingId: string, lineId: string, side: TrainingSide): string {
  return `${openingId}:${lineId}:${side}`;
}

export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30];

export const isStepProgress = (item: LineProgress): boolean => item.openingId.startsWith("family:");

export function nextReviewDate(date: Date, reviewIndex: number): Date {
  const days = REVIEW_INTERVAL_DAYS[Math.min(Math.max(0, reviewIndex), REVIEW_INTERVAL_DAYS.length - 1)];
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function statusAt(progress: LineProgress | undefined, now = new Date()): ProgressStatus {
  if (!progress) return "새 항목";
  if (progress.nextReviewAt && new Date(progress.nextReviewAt) <= now) return "복습 필요";
  return progress.status;
}

export function recordPractice(previous: LineProgress | undefined, openingId: string, lineId: string, side: TrainingSide, clean: boolean, now = new Date()): LineProgress {
  const streak = clean ? (previous?.streak ?? 0) + 1 : 0;
  const mastered = streak >= 2;
  const wasDue = previous?.nextReviewAt != null && new Date(previous.nextReviewAt) <= now;
  const reviewIndex = !clean ? 0 : (wasDue ? Math.min((previous?.reviewIndex ?? 0) + 1, 2) : (previous?.reviewIndex ?? 0));
  return {
    key: progressKey(openingId, lineId, side), openingId, lineId, side, streak, reviewIndex,
    status: clean ? (mastered ? "익힘" : "연습 중") : "복습 필요",
    nextReviewAt: mastered ? nextReviewDate(now, reviewIndex).toISOString() : null,
    updatedAt: now.toISOString(),
  };
}

export function recordStepResult(previous: LineProgress | undefined, openingId: string, lineId: string, side: TrainingSide, clean: boolean, now = new Date()): LineProgress {
  const wasDue = previous?.nextReviewAt != null && new Date(previous.nextReviewAt) <= now;
  const prevIndex = previous?.reviewIndex ?? 0;
  const reviewIndex = !clean ? 0 : (wasDue ? Math.min(prevIndex + 1, 4) : prevIndex);
  return {
    key: progressKey(openingId, lineId, side), openingId, lineId, side,
    streak: clean ? (previous?.streak ?? 0) + 1 : 0, reviewIndex,
    status: clean ? "익힘" : "복습 필요",
    nextReviewAt: clean ? nextReviewDate(now, reviewIndex).toISOString() : null,
    updatedAt: now.toISOString(),
  };
}
