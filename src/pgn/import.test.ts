import { describe, expect, it } from "vitest";
import { exportPgn, parsePgn } from "./import";

describe("PGN 변형 수순", () => {
  it("메인라인과 괄호 변형을 원래 분기 지점에 보존한다", () => {
    const parsed = parsePgn(`[Event "Italian"]\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 (2... d6) 3. Bb5 *`);
    expect(parsed.headers.Event).toBe("Italian");
    expect(parsed.moves.map((move) => move.san)).toEqual(["e4"]);
    const e4 = parsed.moves[0];
    expect(e4.children.map((move) => move.san)).toEqual(["e5", "c5"]);
    expect(e4.children[1].children.map((move) => move.san)).toEqual(["Nf3"]);
    expect(e4.children[0].children.map((move) => move.san)).toEqual(["Nf3"]);
    expect(e4.children[0].children[0].children.map((move) => move.san)).toEqual(["Nc6", "d6"]);
  });

  it("주석, NAG, move number를 건너뛰고 합법 수를 변환한다", () => {
    const parsed = parsePgn('1. d4 {Queen pawn} d5 $1 2. c4 e6 1/2-1/2');
    expect(parsed.result).toBe("1/2-1/2");
    expect(parsed.moves.map((move) => move.uci)).toEqual(["d2d4"]);
    expect(parsed.moves[0].children[0].children.map((move) => move.san)).toEqual(["c4"]);
  });

  it("잘못된 SAN의 토큰과 위치를 알려주고 실패한 입력을 반환하지 않는다", () => {
    expect(() => parsePgn("1. e4 e5 2. Zz9")).toThrow(/Zz9/);
  });

  it("변형을 내보낸 뒤 다시 읽어도 같은 분기 구조를 유지한다", () => {
    const source = parsePgn("1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 (2... d6) 3. Bb5 *");
    const roundTrip = parsePgn(exportPgn(source));
    expect(roundTrip.moves).toEqual(source.moves);
  });
});
