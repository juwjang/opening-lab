import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const token = (name: string): string => {
  const m = css.match(new RegExp(String.raw`--${name}:\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`토큰 --${name} 없음`);
  return m[1];
};
const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("walnut tokens contrast", () => {
  it("wood-ink on wood >= 4.5", () => expect(contrast(token("wood-ink"), token("wood"))).toBeGreaterThanOrEqual(4.5));
  it("accent-ink on accent >= 4.5", () => {
    expect(token("accent-ink")).toBe("#241b0e");
    expect(contrast(token("accent-ink"), token("accent"))).toBeGreaterThanOrEqual(4.5);
  });
  it("muted on panel >= 4.5", () => expect(contrast(token("muted"), token("panel"))).toBeGreaterThanOrEqual(4.5));
  it("muted on bg >= 4.5", () => {
    expect(token("bg")).toBe("#1e1915");
    expect(contrast(token("muted"), token("bg"))).toBeGreaterThanOrEqual(4.5);
  });
  it("text on panel >= 7", () => {
    expect(token("text")).toBe("#efe6d8");
    expect(contrast(token("text"), token("panel"))).toBeGreaterThanOrEqual(7);
  });
  it("wood-ink on wood-hover >= 4.5", () => expect(contrast(token("wood-ink"), token("wood-hover"))).toBeGreaterThanOrEqual(4.5));
  it("text and muted on well", () => {
    expect(contrast(token("text"), token("well"))).toBeGreaterThanOrEqual(7);
    expect(contrast(token("muted"), token("well"))).toBeGreaterThanOrEqual(4.5);
  });
  // lightest stop of each coach state gradient (hint/alternative are 16%/18% tints over #242a27, computed)
  it.each([["wrong", "#422b2d"], ["correct", "#2b3828"], ["hint", "#2f4740"], ["alternative", "#494728"], ["good", "#3a3f3e"]])("text on %s card >= 7", (_state, bg) => {
    expect(contrast(token("text"), bg)).toBeGreaterThanOrEqual(7);
  });
});
