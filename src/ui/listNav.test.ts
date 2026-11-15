import { describe, expect, it } from "vitest";
import { nextIndex, placement, typeAheadIndex } from "./listNav";

describe("nextIndex", () => {
  it("starts from nothing selected", () => {
    expect(nextIndex(3, -1, "ArrowDown")).toBe(0);
    expect(nextIndex(3, -1, "ArrowUp")).toBe(2);
  });
  it("stops at the ends", () => {
    expect(nextIndex(3, 0, "ArrowUp")).toBe(0);
    expect(nextIndex(3, 2, "ArrowDown")).toBe(2);
    expect(nextIndex(3, 0, "ArrowDown")).toBe(1);
  });
  it("jumps with Home/End and handles empty", () => {
    expect(nextIndex(3, 1, "Home")).toBe(0);
    expect(nextIndex(3, 1, "End")).toBe(2);
    expect(nextIndex(0, -1, "ArrowDown")).toBe(-1);
  });
});

describe("typeAheadIndex", () => {
  const labels = ["전체 단계", "초급", "초중급"];
  it("searches after the current item, then wraps", () => {
    expect(typeAheadIndex(labels, 0, "초")).toBe(1);
    expect(typeAheadIndex(labels, 1, "초")).toBe(2);
    expect(typeAheadIndex(labels, 2, "초")).toBe(1);
  });
  it("cycles on a repeated letter and keeps the current match for a longer prefix", () => {
    expect(typeAheadIndex(labels, 1, "초초")).toBe(2);
    expect(typeAheadIndex(labels, 1, "초중")).toBe(2);
    expect(typeAheadIndex(labels, 2, "초중")).toBe(2);
    expect(typeAheadIndex(labels, 1, "초급")).toBe(1);
  });
  it("ignores case and surrounding spaces; -1 when absent", () => {
    expect(typeAheadIndex(["Alpha", "beta"], 0, "  B ")).toBe(1);
    expect(typeAheadIndex(labels, 0, "x")).toBe(-1);
    expect(typeAheadIndex(labels, 0, "  ")).toBe(-1);
  });
});

describe("placement", () => {
  const anchor = { top: 300, bottom: 344 };
  it("opens below when it fits", () => {
    const p = placement(anchor, 800, 200);
    expect(p.above).toBe(false);
    expect(p.maxHeight).toBeLessThanOrEqual(800 - 344);
  });
  it("flips above when below is short and above is larger", () => {
    const p = placement({ top: 600, bottom: 644 }, 700, 300);
    expect(p.above).toBe(true);
    expect(p.maxHeight).toBeLessThanOrEqual(600);
  });
  it("picks the larger side when both are tight", () => {
    expect(placement({ top: 100, bottom: 144 }, 400, 500).above).toBe(false);
    expect(placement({ top: 250, bottom: 294 }, 400, 500).above).toBe(true);
  });
});
