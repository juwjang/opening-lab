import { describe, expect, it } from "vitest";
import { judgePuzzleMove } from "./judge";

describe("judgePuzzleMove", () => {
  it("같은 수는 loss와 상관없이 correct", () => {
    expect(judgePuzzleMove("e2e4", "e2e4", undefined)).toBe("correct");
    expect(judgePuzzleMove("e2e4", "e2e4", 0.9)).toBe("correct");
  });
  it("다른 수는 loss로 판정한다", () => {
    expect(judgePuzzleMove("d2d4", "e2e4", undefined)).toBe("pending");
    expect(judgePuzzleMove("d2d4", "e2e4", 0)).toBe("good");
    expect(judgePuzzleMove("d2d4", "e2e4", 0.049)).toBe("good");
    expect(judgePuzzleMove("d2d4", "e2e4", 0.05)).toBe("wrong");
    expect(judgePuzzleMove("d2d4", "e2e4", 0.3)).toBe("wrong");
  });
});
