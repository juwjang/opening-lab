import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { getAppData, saveGame } from "../storage/db";
import { sampleReview } from "../review/testFixtures";
import { importBackup } from "./backup";

describe("전체 JSON 백업 검증", () => {
  it("V2 데이터의 모든 종류를 검증 후 ID 병합한다", async () => {
    const exportedAt = "2026-11-05T00:00:00.000Z";
    const backup = {
      schemaVersion: 2, exportedAt,
      progress: [],
      openings: [{ openingId: "custom", name: "Custom", eco: "A00", stage: "초급", updatedAt: exportedAt, lines: [{ lineId: "custom-line", title: "Main", moves: ["e2e4"], opponentReplies: {} }] }],
      settings: [{ key: "side", value: "b", updatedAt: exportedAt }],
      games: [{ id: "g1", playedAt: exportedAt, pgn: "1. e4 *", result: "*" }],
    };
    await importBackup(JSON.stringify(backup));
    const state = await getAppData();
    expect(state.openings[0].openingId).toBe("custom");
    expect(state.settings[0].value).toBe("b");
    expect(state.games[0].id).toBe("g1");
  });

  it("불완전하거나 중복된 백업은 기존 저장소를 바꾸지 않는다", async () => {
    const before = await getAppData();
    const invalid = { schemaVersion: 2, progress: [], openings: [], settings: [], games: [{ id: "x" }, { id: "x" }] };
    await expect(importBackup(JSON.stringify(invalid))).rejects.toThrow(/백업 데이터/);
    expect(await getAppData()).toEqual(before);
  });

  it("예전 백업에 들어 있던 기본 카탈로그 사본은 저장하지 않는다", async () => {
    const builtin = { openingId: "italian-game", name: "이탈리안 게임", eco: "C50", stage: "초급", updatedAt: "1970-01-01T00:00:00.000Z", lines: [{ lineId: "italian-giuoco-piano", title: "기본 전개", moves: ["e2e4"] }] };
    await importBackup(JSON.stringify({ schemaVersion: 2, progress: [], openings: [builtin], settings: [], games: [] }));
    expect((await getAppData()).openings.some((item) => item.openingId === "italian-game")).toBe(false);
  });

  it("이전 버전의 진도 전용 백업도 가져온다", async () => {
    const progress = { key: "old:line:w", openingId: "old", lineId: "line", side: "w", streak: 1, reviewIndex: 0, status: "연습 중", nextReviewAt: null, updatedAt: "2026-11-05T00:00:00.000Z" };
    expect(await importBackup(JSON.stringify({ schemaVersion: 1, progress: [progress] }))).toBe(1);
  });

  it("진도 reviewIndex는 4까지 허용하고 5는 거부한다", async () => {
    const mk = (reviewIndex: number) => ({ key: `family:f:s:w`, openingId: "family:f", lineId: "s", side: "w", streak: 1, reviewIndex, status: "익힘", nextReviewAt: null, updatedAt: "2026-11-05T00:00:00.000Z" });
    expect(await importBackup(JSON.stringify({ schemaVersion: 1, progress: [mk(3)] }))).toBe(1);
    expect(await importBackup(JSON.stringify({ schemaVersion: 1, progress: [mk(4)] }))).toBe(1);
    await expect(importBackup(JSON.stringify({ schemaVersion: 1, progress: [mk(5)] }))).rejects.toThrow(/백업 데이터/);
  });

  const T = "2026-11-05T00:00:00.000Z";
  const backupOf = (games: unknown[]) => JSON.stringify({ schemaVersion: 2, progress: [], openings: [], settings: [], games });
  const gameById = async (id: string) => (await getAppData()).games.find((g) => g.id === id);

  it("review가 있는 대국은 그대로 가져온다", async () => {
    const review = sampleReview(2);
    await importBackup(backupOf([{ id: "bk-ok", playedAt: T, pgn: "1. e4 e5 *", result: "*", side: "w", startPly: 0, review }]));
    expect(await gameById("bk-ok")).toEqual({ id: "bk-ok", playedAt: T, pgn: "1. e4 e5 *", result: "*", side: "w", startPly: 0, review });
  });

  it("손상된 review/side/startPly는 그 필드만 지우고 대국은 가져온다", async () => {
    await importBackup(backupOf([
      { id: "bk-bad1", playedAt: T, pgn: "1. e4 *", result: "*", review: { ...sampleReview(2), moves: "x" } },
      { id: "bk-bad2", playedAt: T, pgn: "1. e4 *", result: "*", side: "x", startPly: -1, review: sampleReview(2) },
    ]));
    expect(await gameById("bk-bad1")).toEqual({ id: "bk-bad1", playedAt: T, pgn: "1. e4 *", result: "*" });
    const g2 = await gameById("bk-bad2");
    expect(g2?.side).toBeUndefined();
    expect(g2?.startPly).toBeUndefined();
    expect(g2?.review).toBeDefined();
  });

  it("기존 기록에 같은 PGN의 review를 채운다", async () => {
    await saveGame({ id: "bk-fill", playedAt: T, pgn: "1. e4 e5 *", result: "*" });
    await importBackup(backupOf([{ id: "bk-fill", playedAt: T, pgn: "1. e4 e5 *", result: "*", review: sampleReview(2) }]));
    expect((await gameById("bk-fill"))?.review).toEqual(sampleReview(2));
  });
});
