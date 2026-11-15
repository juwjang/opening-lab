import { Chess } from "chess.js";
import { PUZZLE_PREFIX, puzzleOpeningId } from "./progress";
import { bandOf, PACK_THEMES, type PackBand, type PackTheme } from "./packBuild";

export const THEME_LABELS: Record<PackTheme, string> = {
  fork: "포크", pin: "핀", skewer: "스큐어", discoveredAttack: "디스커버드 어택", mateIn1: "1수 메이트",
  mateIn2: "2수 메이트", mateIn3: "3수 메이트", hangingPiece: "방치된 기물", backRankMate: "백랭크 메이트", deflection: "유인",
};
export const BAND_LABELS: Record<PackBand, string> = { easy: "쉬움", normal: "보통", hard: "어려움" };

export interface PackPuzzle { id: string; fen: string; moves: string[]; rating: number; theme: PackTheme; band: PackBand; side: "w" | "b" }

function parseItem(x: unknown): PackPuzzle | undefined {
  if (typeof x !== "object" || x === null) return undefined;
  const { id, fen, moves, rating, theme } = x as Record<string, unknown>;
  if (typeof id !== "string" || !id || typeof fen !== "string" || typeof moves !== "string") return undefined;
  if (typeof rating !== "number" || !Number.isFinite(rating) || !PACK_THEMES.includes(theme as PackTheme)) return undefined;
  const list = moves.split(" ");
  // 짝수 개여야 마지막 수가 내 수다.
  if (list.length < 2 || list.length > 8 || list.length % 2 !== 0) return undefined;
  if (!list.every((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) return undefined;
  try {
    const side = new Chess(fen).turn() === "w" ? "b" : "w";
    return { id: `lichess:${id}`, fen, moves: list, rating, theme: theme as PackTheme, band: bandOf(rating), side };
  } catch { return undefined; }
}

export function parsePack(raw: unknown): PackPuzzle[] {
  const r = raw as { schemaVersion?: unknown; puzzles?: unknown } | null;
  if (!r || r.schemaVersion !== 1 || !Array.isArray(r.puzzles)) throw new Error("퍼즐 팩 형식이 올바르지 않습니다.");
  return r.puzzles.map(parseItem).filter((p): p is PackPuzzle => p !== undefined);
}

// 동시 호출이 같은 배열을 받도록 값이 아니라 프라미스를 캐시하고, 실패하면 비운다.
export function cachedLoader<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    pending ??= load().catch((e) => { pending = undefined; throw e; });
    return pending;
  };
}

export const loadPack = cachedLoader(async () => parsePack((await import("./data/pack.json")).default));

export const filterPack = (pack: PackPuzzle[], opts: { theme?: PackTheme; band?: PackBand }): PackPuzzle[] =>
  pack.filter((p) => (!opts.theme || p.theme === opts.theme) && (!opts.band || p.band === opts.band));

// 진도 기록(openingId "puzzle:lichess:<id>")에서 푼 팩 퍼즐 id("lichess:<id>")만 모은다. 기록은 성공할 때만 생긴다.
export function packSolvedIds(records: ReadonlyArray<{ openingId: string }>): Set<string> {
  const prefix = puzzleOpeningId("lichess:");
  return new Set(records.filter((r) => r.openingId.startsWith(prefix)).map((r) => r.openingId.slice(PUZZLE_PREFIX.length)));
}

// fen에서 uci 수의 SAN. 둘 수 없으면 uci 그대로.
export function sanOf(fen: string, uci: string): string {
  try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch { return uci; }
}

export function nextUnsolved(list: PackPuzzle[], solved: ReadonlySet<string>, afterId?: string): PackPuzzle | undefined {
  const start = afterId === undefined ? 0 : list.findIndex((p) => p.id === afterId) + 1;
  for (let i = 0; i < list.length; i++) {
    const p = list[(start + i) % list.length];
    if (!solved.has(p.id)) return p;
  }
  return undefined;
}
