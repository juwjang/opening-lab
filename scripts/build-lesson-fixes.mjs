// Finds lesson answers that lose LESSON_MOVE_MAX_LOSS or more and writes src/lessons/moveFixes.json.
// Usage: node scripts/build-lesson-fixes.mjs [cacheFile] [reportFile]   (about 40 minutes cold; the cache makes reruns quick)
// Needs the network for the Lichess masters explorer; without it the engine's own move is kept.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { createInterface } from "node:readline";
import { Chess } from "chess.js";
import { createServer } from "vite";

const DEPTH = 18;
const DEEP_DEPTH = 22; // second opinion for losses near the threshold
const NEAR = 0.03;
const MASTER_GAMES = 5;
const EXCELLENT_LOSS = 0.02; // classifyMove's Excellent band
const [cacheFile = "lesson-evals.cache.json", reportFile] = process.argv.slice(2);

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const { catalog } = await vite.ssrLoadModule("/src/openings/catalog.ts");
const { buildLichessCatalog } = await vite.ssrLoadModule("/src/openings/lichessCatalog.ts");
const { buildTree, familyLines, familyKeyOf } = await vite.ssrLoadModule("/src/lessons/tree.ts");
const { buildCourse, LESSON_MOVE_MAX_LOSS } = await vite.ssrLoadModule("/src/lessons/course.ts");
const { expectedPoints } = await vite.ssrLoadModule("/src/analysis/classifyMove.ts");

const lichess = buildLichessCatalog("abcde".split("").flatMap((letter) => JSON.parse(readFileSync(`src/openings/data/${letter}-openings.json`, "utf8"))));
const catalogs = { curated: catalog.openings, lichess, saved: [] };
const families = [...new Set([...lichess, ...catalog.openings].map((opening) => familyKeyOf(opening, catalogs)))];

// The full-size engine, not the lite one the site ships: this runs once, offline.
function startEngine() {
  const child = spawn(process.execPath, ["node_modules/stockfish/bin/stockfish-19-single.js"], { stdio: ["pipe", "pipe", "ignore"] });
  let onLine = () => {};
  createInterface({ input: child.stdout }).on("line", (line) => onLine(line.trim()));
  child.stdin.write("uci\n");
  return {
    quit: () => child.stdin.end("quit\n"),
    search: (moves, depth) => new Promise((resolve) => {
      let score;
      onLine = (line) => {
        const match = /^info depth \d+ .*?score (cp|mate) (-?\d+)/.exec(line);
        if (match) score = { type: match[1], value: Number(match[2]) };
        if (line.startsWith("bestmove ")) resolve({ score, best: line.split(" ")[1] });
      };
      child.stdin.write(`position startpos moves ${moves}\ngo depth ${depth}\n`);
    }),
  };
}

const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
const idle = Array.from({ length: Math.max(1, availableParallelism() - 2) }, startEngine);
const waiting = [];
const inflight = {};
let searched = 0;
/** Score from the side to move, and its best move, after `moves` (space-joined UCI). */
function evaluate(moves, depth) {
  const key = `${depth}|${moves}`;
  if (cache[key]) return cache[key];
  return inflight[key] ??= (async () => {
    const engine = idle.pop() ?? await new Promise((resolve) => waiting.push(resolve));
    cache[key] = await engine.search(moves, depth);
    // Save as it goes: a cold run takes a while and may be cut short.
    if ((searched += 1) % 200 === 0) { writeFileSync(cacheFile, JSON.stringify(cache)); console.log(`  ${searched} positions searched`); }
    const next = waiting.shift();
    if (next) next(engine); else idle.push(engine);
    return cache[key];
  })();
}

function positionAfter(moves) {
  const chess = new Chess();
  for (const uci of moves.split(" ")) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess;
}

function terminalPoints(moves) {
  const chess = positionAfter(moves);
  return chess.isCheckmate() ? 1 : chess.isGameOver() ? 0.5 : undefined;
}

async function lossOf(path, move, depth) {
  const before = await evaluate(path, depth);
  if (before.best === move) return { loss: 0, best: move };
  const played = `${path} ${move}`.trim();
  const after = terminalPoints(played) ?? 1 - expectedPoints((await evaluate(played, depth)).score);
  return { loss: Math.max(0, expectedPoints(before.score) - after), best: before.best };
}

const fixes = {};
const report = [];
const judged = new Set();
for (let round = 1; ; round += 1) {
  const edges = new Map(); // "path|move" → an example family, for the report
  for (const key of families) {
    const root = buildTree(familyLines(key, catalogs));
    for (const side of ["w", "b"]) {
      for (const lesson of buildCourse(key, side, root, fixes).lessons) {
        for (const step of lesson.steps) {
          for (let i = side === "w" ? 0 : 1; i < step.moves.length; i += 2) {
            const edge = `${step.moves.slice(0, i).join(" ")}|${step.moves[i]}`;
            if (!judged.has(edge)) edges.set(edge, { key, side, name: step.openingName });
          }
        }
      }
    }
  }
  if (edges.size === 0) break;
  console.log(`round ${round}: ${edges.size} lesson moves to check`);
  await Promise.all([...edges].map(async ([edge, where]) => {
    const [path, move] = edge.split("|");
    let result = await lossOf(path, move, DEPTH);
    if (Math.abs(result.loss - LESSON_MOVE_MAX_LOSS) < NEAR) result = await lossOf(path, move, DEEP_DEPTH);
    judged.add(edge);
    // A fix's own engine move is taught as it is.
    if (result.loss < LESSON_MOVE_MAX_LOSS || fixes[path]?.best === move) return;
    fixes[path] ??= { avoid: [], best: result.best };
    fixes[path].avoid.push(move);
    report.push({ ...where, path, move, loss: Number(result.loss.toFixed(3)), best: result.best });
  }));
  writeFileSync(cacheFile, JSON.stringify(cache));
}

// Where every named move is avoided the course teaches `best`: take the masters' most played move when the engine rates it as good as its own.
async function mastersMoves(path) {
  const key = `masters|${path}`;
  if (!cache[key]) {
    const response = await fetch(`https://explorer.lichess.ovh/masters?play=${path.replaceAll(" ", ",")}&moves=4&topGames=0`);
    if (!response.ok) { console.log(`  masters lookup failed (${response.status}) for ${path}`); return []; }
    // The explorer writes castling as king-takes-rook (e1h1), so read its SAN instead.
    cache[key] = (await response.json()).moves.filter((move) => move.white + move.draws + move.black >= MASTER_GAMES).map(({ san }) => {
      const played = positionAfter(path).move(san);
      return `${played.from}${played.to}${played.promotion ?? ""}`;
    });
    await new Promise((resolve) => setTimeout(resolve, 400)); // the explorer asks for one request at a time
  }
  return cache[key];
}
for (const path of Object.keys(fixes).filter(Boolean)) {
  for (const uci of await mastersMoves(path)) {
    if ((await lossOf(path, uci, DEPTH)).loss >= EXCELLENT_LOSS) continue;
    fixes[path].best = uci;
    break;
  }
}
writeFileSync(cacheFile, JSON.stringify(cache));
idle.forEach((engine) => engine.quit());
await vite.close();

const sorted = Object.fromEntries(Object.keys(fixes).sort().map((path) => [path, { avoid: fixes[path].avoid.sort(), best: fixes[path].best }]));
writeFileSync("src/lessons/moveFixes.json", `${JSON.stringify(sorted, null, 1)}\n`);
if (reportFile) writeFileSync(reportFile, JSON.stringify(report, null, 1));
console.log(`${report.length} lesson moves at ${Object.keys(fixes).length} positions lose ${LESSON_MOVE_MAX_LOSS} or more`);
