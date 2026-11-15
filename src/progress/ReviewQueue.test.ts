import { describe, expect, it } from "vitest";
import { buildReviewQueue } from "./ReviewQueue";
import type { LineProgress } from "./progress";

const item = (key: string, status: LineProgress["status"], nextReviewAt: string | null, updatedAt: string): LineProgress => ({
  key, openingId: "open", lineId: key, side: "w", streak: 1, reviewIndex: 0, status, nextReviewAt, updatedAt,
});

describe("복습 대기열", () => {
  it("복습 필요 항목과 도래한 날짜만 남기고 먼저 기한이 온 순으로 정렬한다", () => {
    const now = new Date("2026-11-05T12:00:00.000Z");
    const queue = buildReviewQueue([
      item("future", "익힘", "2026-11-06T12:00:00.000Z", "2026-11-04T00:00:00.000Z"),
      item("missed", "복습 필요", null, "2026-11-04T00:00:00.000Z"),
      item("due-late", "익힘", "2026-11-05T11:00:00.000Z", "2026-11-01T00:00:00.000Z"),
      item("due-early", "익힘", "2026-11-03T11:00:00.000Z", "2026-11-01T00:00:00.000Z"),
    ], now);
    expect(queue.map((entry) => entry.key)).toEqual(["due-early", "missed", "due-late"]);
  });
  it("keep 필터로 기록을 거르고 라인·단계 기록을 함께 정렬한다", () => {
    const now = new Date("2026-11-05T12:00:00.000Z");
    const step = { ...item("step", "익힘", "2026-11-02T00:00:00.000Z", "2026-11-01T00:00:00.000Z"), openingId: "family:f" };
    const queue = buildReviewQueue([
      item("line", "익힘", "2026-11-03T00:00:00.000Z", "2026-11-01T00:00:00.000Z"),
      step,
      item("gone", "복습 필요", null, "2026-11-01T00:00:00.000Z"),
    ], now, (entry) => entry.lineId !== "gone");
    expect(queue.map((entry) => entry.key)).toEqual(["step", "line"]);
  });
  it("keep 필터는 기한이 온 기록에만 호출된다", () => {
    const now = new Date("2026-11-05T12:00:00.000Z");
    const seen: string[] = [];
    buildReviewQueue([
      item("future", "익힘", "2026-11-06T12:00:00.000Z", "2026-11-04T00:00:00.000Z"),
      item("never", "연습 중", null, "2026-11-04T00:00:00.000Z"),
      item("due", "익힘", "2026-11-05T11:00:00.000Z", "2026-11-01T00:00:00.000Z"),
      item("missed", "복습 필요", null, "2026-11-04T00:00:00.000Z"),
    ], now, (entry) => { seen.push(entry.key); return true; });
    expect(seen).toEqual(["due", "missed"]);
  });
});
