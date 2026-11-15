import { describe, expect, it } from "vitest";
import { nextReviewDate, recordPractice, recordStepResult, isStepProgress, type LineProgress } from "./progress";

describe("복습 간격", () => {
  it("첫 세 복습 간격을 1일, 3일, 7일로 계산한다", () => {
    const date = new Date("2026-11-05T12:00:00Z");
    expect(nextReviewDate(date, 0).toISOString()).toBe("2026-11-06T12:00:00.000Z");
    expect(nextReviewDate(date, 1).toISOString()).toBe("2026-11-08T12:00:00.000Z");
    expect(nextReviewDate(date, 2).toISOString()).toBe("2026-11-12T12:00:00.000Z");
  });
  it("월과 연도가 바뀌어도 날짜를 계산한다", () => {
    expect(nextReviewDate(new Date("2026-12-31T12:00:00Z"), 0).toISOString()).toBe("2027-01-01T12:00:00.000Z");
  });
  it("힌트 없이 두 번 연속 성공하면 익힘으로 표시한다", () => {
    const now = new Date("2026-11-05T12:00:00Z");
    const first = recordPractice(undefined, "italian-game", "italian-giuoco-piano", "w", true, now);
    const second = recordPractice(first, "italian-game", "italian-giuoco-piano", "w", true, now);
    expect(first.status).toBe("연습 중");
    expect(second.status).toBe("익힘");
    expect(second.side).toBe("w");
  });
  it("힌트를 쓰거나 틀리면 연속 성공 횟수를 초기화한다", () => {
    const now = new Date("2026-11-05T12:00:00Z");
    const first = recordPractice(undefined, "italian-game", "italian-giuoco-piano", "b", true, now);
    const second = recordPractice(first, "italian-game", "italian-giuoco-piano", "b", false, now);
    expect(second.streak).toBe(0);
    expect(second.status).toBe("복습 필요");
    expect(second.side).toBe("b");
  });
});

describe("단계 복습 규칙", () => {
  const now = new Date("2026-11-05T12:00:00Z");
  const rec = (reviewIndex: number, nextReviewAt: string): LineProgress => ({
    key: "k", openingId: "family:f", lineId: "s1", side: "w", streak: 1, reviewIndex, status: "익힘", nextReviewAt, updatedAt: "2026-10-01T00:00:00.000Z",
  });
  it("복습 간격은 5단계이고 0..4로 제한한다", () => {
    expect(nextReviewDate(now, 3).toISOString()).toBe("2026-11-19T12:00:00.000Z");
    expect(nextReviewDate(now, 4).toISOString()).toBe("2026-12-05T12:00:00.000Z");
    expect(nextReviewDate(now, 9).toISOString()).toBe("2026-12-05T12:00:00.000Z");
  });
  it("첫 성공은 익힘, 인덱스 0, 1일 뒤", () => {
    const r = recordStepResult(undefined, "family:f", "s1", "w", true, now);
    expect([r.reviewIndex, r.status, r.streak, r.nextReviewAt]).toEqual([0, "익힘", 1, "2026-11-06T12:00:00.000Z"]);
  });
  it("기한이 지난 복습 성공은 인덱스를 올리고 최대 4", () => {
    const a = recordStepResult(rec(3, "2026-11-01T00:00:00.000Z"), "family:f", "s1", "w", true, now);
    expect([a.reviewIndex, a.nextReviewAt]).toEqual([4, "2026-12-05T12:00:00.000Z"]);
    const b = recordStepResult(rec(4, "2026-11-01T00:00:00.000Z"), "family:f", "s1", "w", true, now);
    expect([b.reviewIndex, b.nextReviewAt]).toEqual([4, "2026-12-05T12:00:00.000Z"]);
  });
  it("기한 전 성공은 인덱스를 유지한다", () => {
    const r = recordStepResult(rec(2, "2026-11-20T00:00:00.000Z"), "family:f", "s1", "w", true, now);
    expect([r.reviewIndex, r.nextReviewAt]).toEqual([2, "2026-11-12T12:00:00.000Z"]);
  });
  it("실수나 힌트는 복습 필요, 인덱스 0, 예약 없음", () => {
    const r = recordStepResult(rec(3, "2026-11-01T00:00:00.000Z"), "family:f", "s1", "w", false, now);
    expect([r.reviewIndex, r.status, r.streak, r.nextReviewAt]).toEqual([0, "복습 필요", 0, null]);
  });
  it("recordPractice는 최대 2, 7일을 유지한다", () => {
    const r = recordPractice({ ...rec(2, "2026-11-01T00:00:00.000Z"), openingId: "o", streak: 5 }, "o", "l", "w", true, now);
    expect([r.reviewIndex, r.nextReviewAt]).toEqual([2, "2026-11-12T12:00:00.000Z"]);
  });
  it("isStepProgress는 family: 접두사로 판별한다", () => {
    expect(isStepProgress(rec(0, "x"))).toBe(true);
    expect(isStepProgress({ ...rec(0, "x"), openingId: "italian-game" })).toBe(false);
  });
});
