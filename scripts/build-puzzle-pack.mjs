import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { createZstdDecompress } from "node:zlib";
import { createSelector, parsePuzzleRow } from "../src/puzzles/packBuild.ts";

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const out = resolve(outIdx >= 0 ? args[outIdx + 1] ?? "" : "src/puzzles/data/pack.json");
const input = args.find((a, i) => !a.startsWith("--") && i !== (outIdx >= 0 ? outIdx + 1 : -1));
if (!input || (outIdx >= 0 && !args[outIdx + 1])) {
  console.error("사용법: node scripts/build-puzzle-pack.mjs <입력 csv|csv.zst> [--out <출력 경로>]");
  process.exit(1);
}

const selector = createSelector();
const parts = [createReadStream(resolve(input))];
if (input.endsWith(".zst")) parts.push(createZstdDecompress());
try {
  await pipeline(...parts, async (source) => {
    for await (const line of createInterface({ input: source, crlfDelay: Infinity })) {
      const row = parsePuzzleRow(line);
      if (row) selector.add(row);
    }
  });
} catch (e) {
  console.error(`입력을 읽지 못했습니다: ${e.message}`);
  process.exit(1);
}
const { puzzles, dropped } = selector.result();
const cells = {};
for (const p of puzzles) cells[p.theme] = (cells[p.theme] ?? 0) + 1;
mkdirSync(dirname(out), { recursive: true });
const pack = { schemaVersion: 1, source: "lichess-org/database", sourceLicense: "CC0-1.0", generatedAt: new Date().toISOString().slice(0, 10), puzzles };
writeFileSync(out, `${JSON.stringify(pack)}\n`, "utf8");
console.log(`퍼즐 ${puzzles.length}개 기록, 불법으로 제거 ${dropped}개`, cells, `-> ${out}`);
