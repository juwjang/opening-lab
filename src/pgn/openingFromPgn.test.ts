import { describe, expect, it } from "vitest";
import { openingFromPgn } from "./openingFromPgn";

describe("PGN을 오프닝 학습 자료로 변환", () => {
  it("메인라인과 변형마다 반복 가능한 별도 연습 라인을 만든다", () => {
    const opening = openingFromPgn('[Event "My Repertoire"]\n[ECO "C50"]\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *', "imported-one");
    expect(opening.name).toBe("My Repertoire");
    expect(opening.eco).toBe("C50");
    expect(opening.lines.map((line) => line.moves)).toEqual([
      ["e2e4", "e7e5", "g1f3", "b8c6"],
      ["e2e4", "c7c5", "g1f3"],
    ]);
    expect(openingFromPgn('[Event "My Repertoire"]\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *', "imported-one").lines.map((line) => line.lineId)).toEqual(opening.lines.map((line) => line.lineId));
  });
  it("동일 이름의 파일도 ID가 달라 서로 덮지 않는다", () => {
    const a = openingFromPgn('[Event "Same"]\n1. e4 *', "import-a");
    const b = openingFromPgn('[Event "Same"]\n1. d4 *', "import-b");
    expect(a.openingId).not.toBe(b.openingId);
  });
  it("시작 국면이 지정된 PGN은 연습할 수 없으므로 거절한다", () => {
    expect(() => openingFromPgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n1. e4 *', "fen")).toThrow(/FEN/);
  });
});
