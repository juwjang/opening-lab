import { describe, expect, it } from "vitest";
import { markColor, toggleMark, type UserMark } from "./userMarks";

const keys = { shiftKey: false, ctrlKey: false, altKey: false };

describe("markColor", () => {
  it("maps modifiers to colors with Shift > Ctrl > Alt", () => {
    expect(markColor(keys)).toBe("green");
    expect(markColor({ ...keys, shiftKey: true })).toBe("red");
    expect(markColor({ ...keys, ctrlKey: true })).toBe("blue");
    expect(markColor({ ...keys, altKey: true })).toBe("yellow");
    expect(markColor({ shiftKey: true, ctrlKey: true, altKey: true })).toBe("red");
    expect(markColor({ shiftKey: false, ctrlKey: true, altKey: true })).toBe("blue");
  });
});

describe("toggleMark", () => {
  const arrow: UserMark = { kind: "arrow", from: "e2", to: "e4", color: "green" };
  const circle: UserMark = { kind: "circle", square: "e4", color: "green" };

  it("adds a new mark", () => {
    expect(toggleMark([], arrow)).toEqual([arrow]);
  });
  it("removes the same arrow", () => {
    expect(toggleMark([arrow], arrow)).toEqual([]);
  });
  it("replaces color of the same arrow keeping length", () => {
    expect(toggleMark([arrow], { ...arrow, color: "red" })).toEqual([{ ...arrow, color: "red" }]);
  });
  it("toggles circles on the same square", () => {
    expect(toggleMark([circle], circle)).toEqual([]);
    expect(toggleMark([circle], { ...circle, color: "blue" })).toEqual([{ ...circle, color: "blue" }]);
  });
  it("keeps arrows and circles independent", () => {
    expect(toggleMark([arrow], circle)).toEqual([arrow, circle]);
    expect(toggleMark([arrow, circle], circle)).toEqual([arrow]);
  });
  it("does not mutate the input", () => {
    const input = [arrow];
    toggleMark(input, arrow);
    toggleMark(input, { ...arrow, color: "red" });
    expect(input).toEqual([arrow]);
  });
});
