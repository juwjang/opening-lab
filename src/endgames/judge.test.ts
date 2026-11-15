import { describe, expect, it } from "vitest";
import { judgeDrill, userMovesPlayed } from "./judge";

const base = { gameOver: false, winner: null as "w" | "b" | null };

describe("judgeDrill 승리 목표", () => {
  const win = { goal: "win" as const, side: "w" as const, maxMoves: 5 };
  it("내가 메이트하면 success", () => {
    expect(judgeDrill({ ...win, userMoves: 3, gameOver: true, winner: "w" }).status).toBe("success");
  });
  it("상대가 메이트하면 fail", () => {
    expect(judgeDrill({ ...win, userMoves: 3, gameOver: true, winner: "b" }).status).toBe("fail");
  });
  it("무승부로 끝나면 fail", () => {
    const r = judgeDrill({ ...win, userMoves: 3, gameOver: true, winner: null });
    expect(r.status).toBe("fail");
    expect(r.reason).toContain("무승부");
  });
  it("maxMoves 경계", () => {
    expect(judgeDrill({ ...win, ...base, userMoves: 5 }).status).toBe("playing");
    const r = judgeDrill({ ...win, ...base, userMoves: 6 });
    expect(r.status).toBe("fail");
    expect(r.reason).toContain("5");
    expect(judgeDrill({ ...win, userMoves: 5, gameOver: true, winner: "w" }).status).toBe("success");
  });
  it("maxMoves 없으면 계속 playing", () => {
    expect(judgeDrill({ goal: "win", side: "w", ...base, userMoves: 40 }).status).toBe("playing");
  });
});

describe("judgeDrill 무승부 목표", () => {
  const draw = { goal: "draw" as const, side: "b" as const };
  it("무승부로 끝나면 success", () => {
    expect(judgeDrill({ ...draw, userMoves: 3, gameOver: true, winner: null }).status).toBe("success");
  });
  it("상대가 메이트하면 fail", () => {
    expect(judgeDrill({ ...draw, userMoves: 3, gameOver: true, winner: "w" }).status).toBe("fail");
  });
  it("30수 경계", () => {
    expect(judgeDrill({ ...draw, ...base, userMoves: 29 }).status).toBe("playing");
    const r = judgeDrill({ ...draw, ...base, userMoves: 30 });
    expect(r.status).toBe("success");
    expect(r.reason).toContain("30");
  });
  it("내가 메이트하면 success", () => {
    expect(judgeDrill({ ...draw, userMoves: 3, gameOver: true, winner: "b" }).status).toBe("success");
  });
});

describe("userMovesPlayed", () => {
  it.each([[0, 0, 0], [1, 0, 1], [2, 0, 1], [3, 0, 2], [5, 2, 2], [1, 4, 0]])("(%i, %i) -> %i", (h, s, n) => {
    expect(userMovesPlayed(h, s)).toBe(n);
  });
});
