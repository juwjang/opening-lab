import { afterEach, describe, expect, it } from "vitest";
import { cacheEvaluation, clearEvaluationCache, evaluationKey, getCachedEvaluation } from "./evaluationCache";

describe("엔진 평가 캐시 키", () => {
  afterEach(clearEvaluationCache);
  const result = { bestMove: "e2e4", lines: [{ index: 1, depth: 9, scoreType: "cp" as const, score: 32, moves: ["e2e4"] }] };
  it("같은 FEN과 같은 검색 설정은 재사용한다", () => {
    cacheEvaluation("fen", { depth: 9, multiPV: 3 }, result);
    expect(getCachedEvaluation("fen", { depth: 9, multiPV: 3 })).toEqual(result);
  });
  it("깊이, MultiPV, 난이도 또는 버전이 다르면 분리한다", () => {
    const key = evaluationKey("fen", { depth: 9, multiPV: 3, elo: 1700 });
    expect(evaluationKey("fen", { depth: 10, multiPV: 3, elo: 1700 })).not.toBe(key);
    expect(evaluationKey("fen", { depth: 9, multiPV: 2, elo: 1700 })).not.toBe(key);
    expect(evaluationKey("fen", { depth: 9, multiPV: 3, elo: 2100 })).not.toBe(key);
    expect(evaluationKey("fen", { depth: 9, multiPV: 3, elo: 1700 }, "different-engine")).not.toBe(key);
  });
});
