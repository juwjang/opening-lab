import type { Square } from "chess.js";

export type MarkColor = "green" | "red" | "blue" | "yellow";
export type UserMark =
  | { kind: "arrow"; from: Square; to: Square; color: MarkColor }
  | { kind: "circle"; square: Square; color: MarkColor };

export function markColor(event: { shiftKey: boolean; ctrlKey: boolean; altKey: boolean }): MarkColor {
  if (event.shiftKey) return "red";
  if (event.ctrlKey) return "blue";
  if (event.altKey) return "yellow";
  return "green";
}

const sameTarget = (a: UserMark, b: UserMark): boolean =>
  a.kind === "arrow" ? b.kind === "arrow" && a.from === b.from && a.to === b.to
    : b.kind === "circle" && a.square === b.square;

export function toggleMark(marks: UserMark[], mark: UserMark): UserMark[] {
  const existing = marks.find((m) => sameTarget(m, mark));
  if (!existing) return [...marks, mark];
  if (existing.color === mark.color) return marks.filter((m) => m !== existing);
  return marks.map((m) => (m === existing ? mark : m));
}
