import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { DEFAULT_MAX_MOVES, DRILLS, drillById, effectiveMaxMoves } from "./drills";

describe("DRILLS", () => {
  it("10개이고 id가 유일하며 제목·설명이 있다", () => {
    expect(DRILLS.length).toBe(10);
    const ids = DRILLS.map((d) => d.id);
    expect(new Set(ids).size).toBe(10);
    for (const d of DRILLS) {
      expect(d.id).toMatch(/^[a-z0-9-]+$/);
      expect(d.title.length).toBeGreaterThan(0);
      expect(d.idea.length).toBeGreaterThan(0);
    }
    expect(DRILLS.filter((d) => d.goal === "draw").length).toBeGreaterThanOrEqual(2);
  });

  it.each(DRILLS.map((d) => [d.id, d] as const))("%s 국면이 유효하다", (_id, d) => {
    const chess = new Chess(d.fen);
    expect(chess.isGameOver()).toBe(false);
    expect(chess.turn()).toBe(d.side);
    const parts = d.fen.split(" ");
    parts[1] = d.side === "w" ? "b" : "w";
    parts[3] = "-";
    // 둘 차례가 아닌 쪽이 이미 체크 상태면 불법 국면
    expect(new Chess(parts.join(" "), { skipValidation: true }).isCheck()).toBe(false);
    const kings = chess.board().flat().filter((p) => p?.type === "k");
    expect(kings.filter((p) => p?.color === "w").length).toBe(1);
    expect(kings.filter((p) => p?.color === "b").length).toBe(1);
  });
});

describe("side 규칙", () => {
  it("승리 항목은 백, 무승부 항목은 흑", () => {
    for (const d of DRILLS) expect(d.side).toBe(d.goal === "win" ? "w" : "b");
  });
});

describe("drillById / effectiveMaxMoves", () => {
  it("id로 찾는다", () => {
    expect(drillById("kq-vs-k")).toBe(DRILLS[0]);
    expect(drillById("nope")).toBeUndefined();
  });
  it("승리 항목은 예산, 무승부 항목은 undefined", () => {
    const withMax = DRILLS.find((d) => d.goal === "win" && d.maxMoves !== undefined)!;
    expect(effectiveMaxMoves(withMax)).toBe(withMax.maxMoves);
    expect(effectiveMaxMoves({ ...withMax, maxMoves: undefined })).toBe(DEFAULT_MAX_MOVES);
    expect(DEFAULT_MAX_MOVES).toBe(50);
    const draw = DRILLS.find((d) => d.goal === "draw")!;
    expect(effectiveMaxMoves(draw)).toBeUndefined();
  });
});
