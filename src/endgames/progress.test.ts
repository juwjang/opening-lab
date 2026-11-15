import { describe, expect, it } from "vitest";
import { buildReviewQueue } from "../progress/ReviewQueue";
import { recordPractice, type LineProgress } from "../progress/progress";
import { endgameDrillId, endgameLast, endgameOpeningId, isEndgameProgress, keepEndgameRecord } from "./progress";

const NOW = new Date("2026-11-13T00:00:00Z");
const due = (openingId: string): LineProgress => ({
  ...recordPractice(undefined, openingId, "drill", "w", false, NOW),
});

describe("endgame progress helpers", () => {
  it("endgameOpeningId는 접두사를 붙인다", () => {
    expect(endgameOpeningId("kq-vs-k")).toBe("endgame:kq-vs-k");
  });

  it("isEndgameProgress와 endgameDrillId", () => {
    const eg = due("endgame:kq-vs-k");
    expect(isEndgameProgress(eg)).toBe(true);
    expect(isEndgameProgress(due("family:x"))).toBe(false);
    expect(isEndgameProgress(due("italian"))).toBe(false);
    expect(endgameDrillId(eg)).toBe("kq-vs-k");
    expect(endgameDrillId(due("italian"))).toBeUndefined();
  });

  it("복습 큐는 존재하지 않는 연습 기록만 뺀다", () => {
    const q = buildReviewQueue([due("endgame:kq-vs-k"), due("endgame:unknown"), due("italian")], NOW, keepEndgameRecord);
    expect(q.map((r) => r.openingId).sort()).toEqual(["endgame:kq-vs-k", "italian"]);
  });

  it("잘못된 lineId나 side의 연습 기록은 뺀다", () => {
    const rec = (id: string, lineId: string, side: "w" | "b"): LineProgress => ({ ...recordPractice(undefined, id, lineId, side, false, NOW) });
    expect(keepEndgameRecord(rec("endgame:kq-vs-k", "drill", "w"))).toBe(true);
    expect(keepEndgameRecord(rec("endgame:kq-vs-k", "drill", "b"))).toBe(false);
    expect(keepEndgameRecord(rec("endgame:kq-vs-k", "other", "w"))).toBe(false);
  });

  it("endgameLast는 엔드게임 기록을 뒤로 보내고 나머지 순서는 유지한다", () => {
    const q = [due("endgame:kq-vs-k"), due("family:a"), due("italian"), due("family:b")];
    expect(endgameLast(q).map((r) => r.openingId)).toEqual(["family:a", "italian", "family:b", "endgame:kq-vs-k"]);
  });
});
