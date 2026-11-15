import { Chess } from "chess.js";

// Node가 타입만 지우고 직접 실행하므로 열거형·파라미터 프로퍼티를 쓰지 않는다.
export const PACK_THEMES = ["fork", "pin", "skewer", "discoveredAttack", "mateIn1", "mateIn2", "mateIn3", "hangingPiece", "backRankMate", "deflection"] as const;
export type PackTheme = (typeof PACK_THEMES)[number];
export type PackBand = "easy" | "normal" | "hard";
export const PER_CELL = 17;
const BANDS: readonly PackBand[] = ["easy", "normal", "hard"];

export interface CsvPuzzle { id: string; fen: string; moves: string[]; rating: number; popularity: number; nbPlays: number; themes: string[] }
export interface PackRow { id: string; fen: string; moves: string; rating: number; theme: PackTheme }

export const bandOf = (rating: number): PackBand => (rating < 1200 ? "easy" : rating < 1700 ? "normal" : "hard");

export function parsePuzzleRow(line: string): CsvPuzzle | undefined {
  const f = line.replace(/\r$/, "").split(",");
  if (f.length < 8 || f[0] === "PuzzleId") return undefined;
  const [id, fen, moves, rating, , popularity, nbPlays, themes] = f;
  const r = Number(rating), p = Number(popularity), n = Number(nbPlays);
  if (!id || !fen || !moves || !Number.isFinite(r) || !Number.isFinite(p) || !Number.isFinite(n)) return undefined;
  return { id, fen, moves: moves.split(" "), rating: r, popularity: p, nbPlays: n, themes: themes.split(" ").filter(Boolean) };
}

export const themeOf = (themes: string[]): PackTheme | undefined => PACK_THEMES.find((t) => themes.includes(t));

// mateIn1 퍼즐은 Lichess에서 2수(상대 수 + 해답)뿐이라 최소 수가 다르다.
export const minPliesFor = (theme: PackTheme): number => (theme === "mateIn1" ? 2 : 3);

export function isValidSolution(fen: string, moves: string[], minPlies = 3): boolean {
  if (moves.length < minPlies || moves.length > 8) return false;
  try {
    const chess = new Chess(fen);
    for (const m of moves) {
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)) return false;
      chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    }
    return true;
  } catch { return false; }
}

const better = (a: CsvPuzzle, b: CsvPuzzle) => a.popularity - b.popularity || a.nbPlays - b.nbPlays;

// 칸마다 상위 PER_CELL개만 유지하므로 스트리밍 입력에도 메모리가 일정하다.
// 비싼 합법성 검사는 칸에 들어갈 자격이 있는 행에만 한다.
export function createSelector() {
  const cells = new Map<string, { theme: PackTheme; band: PackBand; kept: CsvPuzzle[] }>();
  let dropped = 0;
  const add = (row: CsvPuzzle): void => {
    const theme = themeOf(row.themes);
    if (!theme) return;
    const band = bandOf(row.rating);
    const key = `${theme}/${band}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { theme, band, kept: [] }));
    const { kept } = cell;
    if (kept.length >= PER_CELL && better(row, kept[kept.length - 1]) <= 0) return;
    if (!isValidSolution(row.fen, row.moves, minPliesFor(theme))) { dropped += 1; return; }
    kept.push(row);
    kept.sort((a, b) => better(b, a));
    if (kept.length > PER_CELL) kept.pop();
  };
  const result = (): { puzzles: PackRow[]; dropped: number } => {
    const puzzles = [...cells.values()]
      .sort((a, b) => PACK_THEMES.indexOf(a.theme) - PACK_THEMES.indexOf(b.theme) || BANDS.indexOf(a.band) - BANDS.indexOf(b.band))
      .flatMap((c) => [...c.kept].sort((a, b) => a.rating - b.rating).map((r) => ({ id: r.id, fen: r.fen, moves: r.moves.join(" "), rating: r.rating, theme: c.theme })));
    return { puzzles, dropped };
  };
  return { add, result };
}

export function selectPack(rows: Iterable<CsvPuzzle>): { puzzles: PackRow[]; dropped: number } {
  const s = createSelector();
  for (const r of rows) s.add(r);
  return s.result();
}
