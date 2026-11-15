import { describe, expect, it } from "vitest";
import { expectedAt, isLastStep, judgePackMove, opponentReplyAfter } from "./packSolve";

const moves = ["o0", "u1", "o2", "u3"];

describe("packSolve", () => {
  it("judgePackMove", () => {
    expect(judgePackMove("e2e4", "e2e4", false)).toBe("correct");
    expect(judgePackMove("e2e4", "d1h5", true)).toBe("mate");
    expect(judgePackMove("e2e4", "d1h5", false)).toBe("wrong");
  });
  it("expectedAt", () => {
    expect(expectedAt(moves, 1)).toBe("u1");
    expect(expectedAt(moves, 3)).toBe("u3");
    expect(expectedAt(moves, 5)).toBeUndefined();
  });
  it("isLastStep", () => {
    expect(isLastStep(moves, 1)).toBe(false);
    expect(isLastStep(moves, 3)).toBe(true);
    expect(isLastStep(["o0", "u1"], 1)).toBe(true);
  });
  it("opponentReplyAfter", () => {
    expect(opponentReplyAfter(moves, 1)).toBe("o2");
    expect(opponentReplyAfter(moves, 3)).toBeUndefined();
  });
});
