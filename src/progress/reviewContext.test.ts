import { describe, expect, it } from "vitest";
import type { LineProgress } from "./progress";
import { reviewContextText, reviewReason, sideLabel } from "./reviewContext";

const now = new Date("2026-11-15T12:00:00.000Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const DAY = 86400000;
const item = (nextReviewAt: string | null, updatedAt: string): LineProgress =>
  ({ openingId: "o", lineId: "l", side: "w", nextReviewAt, updatedAt }) as unknown as LineProgress;

describe("reviewReason", () => {
  it("null due date, practised a day ago", () => {
    expect(reviewReason(item(null, ago(DAY)), now)).toBe("지난번에 실수나 힌트가 있었어요 · 1일 전");
  });
  it("null due date, practised today", () => {
    expect(reviewReason(item(null, ago(1000)), now)).toBe("지난번에 실수나 힌트가 있었어요 · 오늘");
  });
  it("due date passed", () => {
    expect(reviewReason(item(ago(3 * DAY), ago(5 * DAY)), now)).toBe("예정일이 지났어요 · 마지막 연습 5일 전");
  });
  it("due 24h ago exactly is overdue, 1ms less is today", () => {
    expect(reviewReason(item(ago(DAY), ago(2 * DAY)), now)).toBe("예정일이 지났어요 · 마지막 연습 2일 전");
    expect(reviewReason(item(ago(DAY - 1), ago(2 * DAY)), now)).toBe("오늘이 복습 예정일이에요 · 마지막 연습 2일 전");
  });
  it("due a few hours ago (elapsed hours, under 24h)", () => {
    expect(reviewReason(item(ago(3600000), ago(DAY)), now)).toBe("오늘이 복습 예정일이에요 · 마지막 연습 1일 전");
  });
  it("due exactly now", () => {
    expect(reviewReason(item(now.toISOString(), ago(2 * DAY)), now)).toBe("오늘이 복습 예정일이에요 · 마지막 연습 2일 전");
  });
  it("counts elapsed 24h blocks, not calendar days", () => {
    expect(reviewReason(item(null, ago(DAY - 1)), now)).toContain("오늘");
  });
  it("future updatedAt counts as today", () => {
    expect(reviewReason(item(null, new Date(now.getTime() + DAY).toISOString()), now)).toBe("지난번에 실수나 힌트가 있었어요 · 오늘");
  });
  it("invalid updatedAt or nextReviewAt gives empty", () => {
    expect(reviewReason(item(null, "not-a-date"), now)).toBe("");
    expect(reviewReason(item("broken", ago(DAY)), now)).toBe("");
  });
  it("future due date does not crash and gives empty", () => {
    expect(reviewReason(item(new Date(now.getTime() + DAY).toISOString(), ago(DAY)), now)).toBe("");
  });
});

describe("sideLabel / reviewContextText", () => {
  it("labels sides", () => {
    expect(sideLabel("w")).toBe("백");
    expect(sideLabel("b")).toBe("흑");
  });
  it("combines the four fields", () => {
    expect(reviewContextText({ remaining: 12, title: "T", where: "레슨 2 · 3/5단계", side: "b", reason: "R" })).toEqual({
      head: "복습 · 남은 12개", title: "T", meta: "레슨 2 · 3/5단계 · 흑", reason: "R",
    });
  });
});
