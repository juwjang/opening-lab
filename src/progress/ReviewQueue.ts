import type { LineProgress } from "./progress";

export function buildReviewQueue(records: LineProgress[], now = new Date(), keep: (item: LineProgress) => boolean = () => true): LineProgress[] {
  return records
    .filter((item) => item.status === "복습 필요" || (item.nextReviewAt !== null && Date.parse(item.nextReviewAt) <= now.getTime()))
    .filter(keep) // after the due filter: keep may build a course, so only due records pay for it
    .sort((a, b) => {
      const aDue = a.nextReviewAt ? Date.parse(a.nextReviewAt) : Date.parse(a.updatedAt);
      const bDue = b.nextReviewAt ? Date.parse(b.nextReviewAt) : Date.parse(b.updatedAt);
      return aDue - bDue || Date.parse(a.updatedAt) - Date.parse(b.updatedAt) || a.key.localeCompare(b.key);
    });
}
