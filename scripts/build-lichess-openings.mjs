import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Chess } from "chess.js";

const root = process.cwd();
const rowGroups = {};
let total = 0;
for (const volume of ["a", "b", "c", "d", "e"]) {
  const file = resolve(root, "src/openings/data", `${volume}.tsv`);
  const lines = readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/).slice(1);
  for (const [lineIndex, line] of lines.entries()) {
    const [eco, name, pgn] = line.split("\t");
    if (!eco || !name || !pgn) throw new Error(`잘못된 Lichess TSV 행: ${volume}.tsv:${lineIndex + 2}`);
    const chess = new Chess();
    for (const token of pgn.split(/\s+/)) {
      if (/^\d+\.+$/.test(token)) continue;
      try { chess.move(token); } catch { throw new Error(`합법 수로 변환할 수 없습니다: ${volume}.tsv:${lineIndex + 2} (${token})`); }
    }
    const verbose = chess.history({ verbose: true });
    const moves = verbose.map((move) => `${move.from}${move.to}${move.promotion ?? ""}`);
    const id = createHash("sha256").update(`${eco}\0${name}\0${moves.join(" ")}`).digest("hex").slice(0, 16);
    rowGroups[volume] ??= [];
    rowGroups[volume].push({ id: `${eco.toLowerCase()}-${id}`, eco, name, moves });
    total += 1;
  }
  rowGroups[volume].sort((a, b) => a.eco.localeCompare(b.eco) || a.name.localeCompare(b.name));
  const output = { schemaVersion: 1, source: "lichess-org/chess-openings", sourceLicense: "CC0-1.0", generatedAt: new Date().toISOString().slice(0, 10), openings: rowGroups[volume] };
  writeFileSync(resolve(root, `src/openings/data/${volume}-openings.json`), `${JSON.stringify(output.openings)}\n`, "utf8");
}
console.log(`변환 완료: ${total}개 ECO 오프닝 수순`);
