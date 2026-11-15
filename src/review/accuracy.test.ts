import { describe, expect, it } from "vitest";
import { averageAccuracy, moveAccuracy } from "./accuracy";

describe("moveAccuracy", () => {
  it("anchors", () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 1);
    expect(moveAccuracy(0.1)).toBeCloseTo(63.6, 0);
  });
  it("decreases strictly within 0..100", () => {
    const v = [0, 0.02, 0.1, 0.3, 0.6, 1].map(moveAccuracy);
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeLessThan(v[i - 1]);
    for (const x of v) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(100); }
  });
  it("clamps out-of-range loss", () => {
    expect(moveAccuracy(5)).toBeGreaterThanOrEqual(0);
    expect(moveAccuracy(-1)).toBeLessThanOrEqual(100);
  });
});

describe("averageAccuracy", () => {
  it("handles empty and mean", () => {
    expect(averageAccuracy([])).toBeUndefined();
    expect(averageAccuracy([100, 50])).toBe(75);
  });
});
