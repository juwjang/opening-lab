import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return name === "data" ? [] : sources(path);
  return /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
});

describe("수 평가 문구에 면책·출처 문장이 없다", () => {
  const forbidden = ["Stockfish 분석 결과를 표시", "Chess.com의 내부 분류", "Chess.com과 다를 수", "Lichess 퍼즐 데이터(CC0)", "로컬 근사", "style-tags"];
  it("소스에 금지 문구가 없다", () => {
    const root = fileURLToPath(new URL(".", import.meta.url));
    for (const file of sources(root)) {
      const text = readFileSync(file, "utf8");
      for (const phrase of forbidden) expect(text.includes(phrase), `${file}: ${phrase}`).toBe(false);
    }
  });
});
