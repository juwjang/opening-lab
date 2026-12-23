import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { progressKey, type LineProgress } from "../progress/progress";
import { sampleReview } from "../review/testFixtures";
import { getAllGames, getAppData, mergeAppDataWithSnapshot, restoreLatestSnapshot, saveGame, saveGameReview, saveOpening, saveProgress, saveSetting } from "./db";

const baseProgress = (updatedAt: string, status: LineProgress["status"]): LineProgress => ({
  key: progressKey("test-opening", "line-a", "w"), openingId: "test-opening", lineId: "line-a", side: "w",
  streak: 1, reviewIndex: 0, status, nextReviewAt: null, updatedAt,
});

describe("IndexedDB 데이터 병합과 복원 스냅샷", () => {
  it("ID별 최신 데이터를 병합하고, 복원 전 전체 상태로 되돌린다", async () => {
    const original = baseProgress("2026-01-01T00:00:00.000Z", "연습 중");
    await saveProgress(original);
    await saveOpening({ openingId: "test-opening", name: "before", eco: "C00", stage: "초급", lines: [{ lineId: "line-a", title: "line", moves: ["e2e4"] }] });
    await saveSetting("side", "w");
    await saveGame({ id: "game-a", playedAt: "2026-01-01T00:00:00.000Z", pgn: "1. e4 *", result: "*" });

    await mergeAppDataWithSnapshot({
      progress: [baseProgress("2026-01-02T00:00:00.000Z", "익힘")],
      openings: [{ openingId: "test-opening", name: "after", eco: "C00", stage: "초급", updatedAt: "2030-01-02T00:00:00.000Z", lines: [{ lineId: "line-a", title: "line", moves: ["e2e4"] }] }],
      settings: [{ key: "side", value: "b", updatedAt: "2030-01-02T00:00:00.000Z" }],
      games: [{ id: "game-b", playedAt: "2026-01-02T00:00:00.000Z", pgn: "1. d4 *", result: "*" }],
    });
    const merged = await getAppData();
    expect(merged.progress[0].status).toBe("익힘");
    expect(merged.openings[0].name).toBe("after");
    expect(merged.settings[0].value).toBe("b");
    expect(merged.games.map((game) => game.id).sort()).toEqual(["game-a", "game-b"]);

    expect(await restoreLatestSnapshot()).toBe(true);
    const restored = await getAppData();
    expect(restored.progress[0]).toEqual(original);
    expect(restored.openings[0].name).toBe("before");
    expect(restored.settings[0].value).toBe("w");
    expect(restored.games.map((game) => game.id)).toEqual(["game-a"]);
  });
});

describe("대국 리뷰 저장", () => {
  const emptyData = { progress: [], openings: [], settings: [] };
  const byId = async (id: string) => (await getAppData()).games.find((g) => g.id === id);

  it("saveGameReview는 review만 바꾸고, 없는 id는 false이며 만들지 않는다", async () => {
    await saveGame({ id: "rv-1", playedAt: "2026-02-01T00:00:00.000Z", pgn: "1. e4 e5 *", result: "*", side: "w", startPly: 0 });
    const review = sampleReview(2);
    expect(await saveGameReview("rv-1", review)).toBe(true);
    expect(await byId("rv-1")).toEqual({ id: "rv-1", playedAt: "2026-02-01T00:00:00.000Z", pgn: "1. e4 e5 *", result: "*", side: "w", startPly: 0, review });
    expect(await saveGameReview("rv-missing", review)).toBe(false);
    expect(await byId("rv-missing")).toBeUndefined();
  });

  it("getAllGames는 playedAt 최신순이고, 필드가 없는 예전 대국도 읽는다", async () => {
    await saveGame({ id: "rv-old", playedAt: "2025-01-01T00:00:00.000Z", pgn: "1. e4 *", result: "*" });
    await saveGame({ id: "rv-new", playedAt: "2030-01-01T00:00:00.000Z", pgn: "1. e4 *", result: "*" });
    const ids = (await getAllGames()).map((g) => g.id);
    expect(ids[0]).toBe("rv-new");
    expect(ids.indexOf("rv-new")).toBeLessThan(ids.indexOf("rv-1"));
    expect(ids.indexOf("rv-1")).toBeLessThan(ids.indexOf("rv-old"));
    expect((await byId("rv-old"))?.review).toBeUndefined();
  });

  it("병합: 같은 PGN에 기존 review가 없으면 채우고, 있으면 유지하고, PGN이 다르면 건드리지 않는다", async () => {
    const t = "2026-03-01T00:00:00.000Z";
    await saveGame({ id: "m-fill", playedAt: t, pgn: "1. e4 e5 *", result: "*" });
    await saveGame({ id: "m-keep", playedAt: t, pgn: "1. e4 e5 *", result: "*", review: sampleReview(2) });
    await saveGame({ id: "m-diff", playedAt: t, pgn: "1. d4 d5 *", result: "*" });
    const incoming = { ...sampleReview(2), analyzedAt: "2027-01-01T00:00:00.000Z" };
    await mergeAppDataWithSnapshot({ ...emptyData, games: [
      { id: "m-fill", playedAt: t, pgn: "1. e4 e5 *", result: "*", side: "b", startPly: 0, review: incoming },
      { id: "m-keep", playedAt: t, pgn: "1. e4 e5 *", result: "*", review: incoming },
      { id: "m-diff", playedAt: t, pgn: "1. e4 e5 *", result: "*", review: incoming },
    ] });
    expect((await byId("m-fill"))?.review).toEqual(incoming);
    expect((await byId("m-fill"))?.side).toBe("b");
    expect((await byId("m-keep"))?.review?.analyzedAt).toBe("2026-11-12T00:00:00.000Z");
    expect(await byId("m-diff")).toEqual({ id: "m-diff", playedAt: t, pgn: "1. d4 d5 *", result: "*" });
  });

  it("병합: 채울 때 값이 없는 side/startPly 키는 만들지 않는다", async () => {
    const t = "2026-04-01T00:00:00.000Z";
    await saveGame({ id: "m-nokey", playedAt: t, pgn: "1. e4 e5 *", result: "*" });
    await mergeAppDataWithSnapshot({ ...emptyData, games: [{ id: "m-nokey", playedAt: t, pgn: "1. e4 e5 *", result: "*", review: sampleReview(2) }] });
    const saved = (await byId("m-nokey"))!;
    expect(saved.review).toBeDefined();
    expect("side" in saved).toBe(false);
    expect("startPly" in saved).toBe(false);
  });

  it("병합: 기존 review가 쓸 수 없으면(오래된 plyCount) 들어온 review로 교체한다", async () => {
    const t = "2026-05-01T00:00:00.000Z";
    await saveGame({ id: "m-stale", playedAt: t, pgn: "1. e4 e5 *", result: "*", review: sampleReview(3) });
    await mergeAppDataWithSnapshot({ ...emptyData, games: [{ id: "m-stale", playedAt: t, pgn: "1. e4 e5 *", result: "*", review: sampleReview(2) }] });
    expect((await byId("m-stale"))?.review).toEqual(sampleReview(2));
  });

  it("병합: PGN이 다르면 나중에 저장된 쪽을 남긴다(이어 둔 AI 대국)", async () => {
    await saveGame({ id: "m-behind", playedAt: "2026-06-01T00:00:00.000Z", pgn: "1. e4 *", result: "*" });
    await saveGame({ id: "m-ahead", playedAt: "2026-06-03T00:00:00.000Z", pgn: "1. e4 e5 2. Nf3 *", result: "*" });
    await mergeAppDataWithSnapshot({ ...emptyData, games: [
      { id: "m-behind", playedAt: "2026-06-02T00:00:00.000Z", pgn: "1. e4 e5 0-1", result: "0-1" },
      { id: "m-ahead", playedAt: "2026-06-02T00:00:00.000Z", pgn: "1. e4 *", result: "*" },
    ] });
    expect((await byId("m-behind"))?.result).toBe("0-1");
    expect((await byId("m-ahead"))?.pgn).toBe("1. e4 e5 2. Nf3 *");
  });
});
