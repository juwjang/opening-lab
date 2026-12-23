import type { Classification, PrimaryClass } from "../analysis/classifyMove";
import type { IconName } from "../ui/icons";
import { PRIMARY_CLASSES, type GameReview, type ReviewedMove } from "./types";

export const CLASS_INFO: Record<PrimaryClass, { label: string; glyph: string; tone: "great" | "good" | "neutral" | "bad"; icon?: IconName }> = {
  Brilliant: { label: "최고의 수", glyph: "!!", tone: "great" },
  Great: { label: "매우 좋은 수", glyph: "!", tone: "great" },
  Best: { label: "최선 수", glyph: "★", tone: "good", icon: "bestStar" },
  Excellent: { label: "훌륭함", glyph: "👍", tone: "good", icon: "thumb" },
  Good: { label: "좋은 수", glyph: "✓", tone: "good", icon: "check" },
  Inaccuracy: { label: "부정확한 수", glyph: "?!", tone: "neutral" },
  Mistake: { label: "실수", glyph: "?", tone: "bad" },
  Miss: { label: "놓친 수", glyph: "✗", tone: "bad", icon: "cross" },
  Blunder: { label: "블런더", glyph: "??", tone: "bad" },
};

export const BOOK_INFO = { label: "책 수", glyph: "B", tone: "book", icon: "book" } as const;
/** A badge draws `icon` when there is one; `glyph` is the plain-text form. */
export type MoveInfo = { label: string; glyph: string; tone: string; icon?: IconName };
export const FORCED_INFO = { label: "유일한 수", glyph: "□", tone: "forced" } as const;

/** Every label of one practice-board move, in reading order. Unlike moveInfo, book sits beside the engine class. */
export function evaluationInfos(c: Classification): MoveInfo[] {
  return [CLASS_INFO[c.primary], ...(c.forced ? [FORCED_INFO] : []), ...(c.book ? [BOOK_INFO] : []), ...(c.secondary ? [CLASS_INFO[c.secondary]] : [])];
}

/** Book is a flag, not a PrimaryClass, and wins over the engine class for display. */
export function moveInfo(m: ReviewedMove): MoveInfo {
  return m.book ? BOOK_INFO : CLASS_INFO[m.primary];
}

export function isBadMove(m: ReviewedMove): boolean {
  return !m.book && isBadClass(m.primary);
}

export function isBadClass(p: PrimaryClass): boolean {
  return p === "Mistake" || p === "Miss" || p === "Blunder";
}

/** True when the last character is a Hangul syllable with a final consonant (batchim). */
export function hasFinalConsonant(text: string): boolean {
  if (!text) return false;
  const code = text.charCodeAt(text.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
}

export function coachLine(move: ReviewedMove): string {
  const label = moveInfo(move).label;
  return `${move.san} · ${label}${hasFinalConsonant(label) ? "이에요" : "예요"}${move.forced ? " (유일한 수)" : ""}`;
}

export function lossText(move: ReviewedMove): string {
  return move.loss < 0.01 ? "" : `평가 손실 약 ${Math.round(move.loss * 100)}%`;
}

export function classCounts(review: GameReview, color?: "w" | "b"): Record<PrimaryClass, number> {
  const counts = Object.fromEntries(PRIMARY_CLASSES.map((p) => [p, 0])) as Record<PrimaryClass, number>;
  for (const m of review.moves) if (!m.book && (!color || m.color === color)) counts[m.primary]++;
  return counts;
}

export function bookCount(review: GameReview, color?: "w" | "b"): number {
  return review.moves.filter((m) => m.book && (!color || m.color === color)).length;
}

export function arrowPoints(from: string, to: string, flipped: boolean): { x1: number; y1: number; x2: number; y2: number } {
  const center = (sq: string): [number, number] => {
    const x = sq.charCodeAt(0) - 97 + 0.5;
    const y = 7 - (sq.charCodeAt(1) - 49) + 0.5;
    return flipped ? [8 - x, 8 - y] : [x, y];
  };
  const [x1, y1] = center(from);
  const [x2, y2] = center(to);
  return { x1, y1, x2, y2 };
}
