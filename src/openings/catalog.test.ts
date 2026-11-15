import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { catalog } from "./catalog";
import { loadLichessCatalog, mergeOpeningCatalog } from "./lichessCatalog";

describe("단계형 오프닝 카탈로그", () => {
  it("안정적인 오프닝/라인 ID와 기초에서 전문까지 단계가 있다", async () => {
    const openings = mergeOpeningCatalog(catalog.openings, await loadLichessCatalog());
    expect(new Set(openings.map((item) => item.openingId)).size).toBe(openings.length);
    expect(new Set(openings.flatMap((item) => item.lines.map((line) => line.lineId))).size).toBe(openings.reduce((sum, item) => sum + item.lines.length, 0));
    expect(new Set(openings.map((item) => item.stage))).toEqual(new Set(["기초", "초급", "중급", "고급", "전문"]));
    expect(openings.length).toBeGreaterThanOrEqual(20);
  });

  it("모든 카탈로그 수순은 체스 규칙상 합법이다", async () => {
    const all = mergeOpeningCatalog(catalog.openings, await loadLichessCatalog());
    expect(all.length).toBeGreaterThan(3800);
    for (const opening of all) for (const line of opening.lines) {
      const chess = new Chess();
      for (const uci of line.moves) {
        const move = chess.move({ from: uci.slice(0, 2) as never, to: uci.slice(2, 4) as never, ...(uci[4] ? { promotion: uci[4] as never } : {}) });
        expect(move, `${opening.openingId}/${line.lineId}: ${uci}`).toBeTruthy();
      }
    }
  }, 30_000);

  it("Lichess 오프닝 ID는 재생성해도 유지된다", async () => {
    const source = await loadLichessCatalog();
    const merged = new Set(mergeOpeningCatalog(catalog.openings, source).map((item) => item.openingId));
    const expected = source.filter((item) => !catalog.openings.some((custom) => custom.eco === item.eco && custom.name === item.name));
    expect(new Set(source.map((item) => item.openingId)).size).toBe(source.length);
    expect(expected.every((item) => merged.has(item.openingId))).toBe(true);
  });
});
