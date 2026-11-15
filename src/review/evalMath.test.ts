import { describe, expect, it } from "vitest";
import { START_EVAL, evalDescription, evalLabel, evalSeries, graphPoints, toWhite, whiteShare } from "./evalMath";
import { sampleReview } from "./testFixtures";

describe("evalMath", () => {
  it("흑이 둔 수의 점수를 백 기준으로 뒤집는다", () => {
    expect(toWhite({ type: "cp", value: 50 }, "b")).toEqual({ type: "cp", value: -50 });
    expect(toWhite({ type: "mate", value: -2 }, "b")).toEqual({ type: "mate", value: 2 });
    expect(toWhite({ type: "cp", value: 50 }, "w")).toEqual({ type: "cp", value: 50 });
  });
  it("막대 비율", () => {
    expect(whiteShare({ type: "cp", value: 0 })).toBe(0.5);
    expect(whiteShare({ type: "mate", value: 3 })).toBe(1);
    expect(whiteShare({ type: "mate", value: -3 })).toBe(0);
    expect(whiteShare({ type: "cp", value: 300 })).toBeGreaterThan(whiteShare({ type: "cp", value: 100 }));
    expect(whiteShare({ type: "cp", value: 5000 })).toBeLessThanOrEqual(1);
  });
  it("라벨", () => {
    expect(evalLabel({ type: "cp", value: 123 })).toBe("+1.2");
    expect(evalLabel({ type: "cp", value: -40 })).toBe("-0.4");
    expect(evalLabel({ type: "cp", value: 0 })).toBe("0.0");
    expect(evalLabel({ type: "cp", value: 1530 })).toBe("+15");
    expect(evalLabel({ type: "mate", value: 3 })).toBe("M3");
    expect(evalLabel({ type: "mate", value: -3 })).toBe("M3");
    expect(evalLabel({ type: "cp", value: 996 })).toBe("+10");
    expect(evalLabel({ type: "cp", value: -994 })).toBe("-9.9");
    expect(evalLabel({ type: "cp", value: 4 })).toBe("0.0");
    expect(evalLabel({ type: "mate", value: 1 }, true)).toBe("1-0");
    expect(evalLabel({ type: "mate", value: -1 }, true)).toBe("0-1");
    expect(evalDescription({ type: "cp", value: 123 })).toBe("백 1.2 유리");
    expect(evalDescription({ type: "cp", value: -123 })).toBe("흑 1.2 유리");
    expect(evalDescription({ type: "cp", value: 4 })).toBe("균형 0.0");
    expect(evalDescription({ type: "cp", value: 12 })).toBe("백 0.1 유리");
    expect(evalDescription({ type: "mate", value: -2 })).toBe("흑 M2 유리");
    expect(evalDescription({ type: "mate", value: -1 }, true)).toBe("흑 승리");
  });
  it("그래프 점은 시작 국면 포함, 백 우세일수록 위", () => {
    const r = sampleReview(2);
    r.moves[0].eval = { type: "cp", value: 300 };
    r.moves[1].eval = { type: "cp", value: -300 };
    const s = evalSeries(r)!;
    expect(evalSeries({ ...r, startEval: { type: "cp", value: -50 } })![0]).toEqual({ type: "cp", value: -50 });
    expect(s).toHaveLength(3);
    expect(s[0]).toEqual(START_EVAL);
    const y = graphPoints(s);
    expect(y[1]).toBeLessThan(y[0]);
    expect(y[2]).toBeGreaterThan(y[0]);
  });
  it("eval이 없거나 일부만 있으면 시리즈가 없다", () => {
    const r = sampleReview(2);
    expect(evalSeries(r)).toBeUndefined();
    r.moves[0].eval = { type: "cp", value: 0 };
    expect(evalSeries(r)).toBeUndefined();
  });
});
