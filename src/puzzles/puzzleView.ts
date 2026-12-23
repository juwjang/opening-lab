import type { Puzzle } from "./derive";
import type { ProgressStatus } from "../progress/progress";
import { CLASS_INFO } from "../review/reviewLabels";

export interface PuzzleListItem { puzzle: Puzzle; status: ProgressStatus }

export function renderPuzzleList(container: HTMLElement, items: PuzzleListItem[], onPick: (puzzleId: string) => void): void {
  if (!items.length) {
    const empty = document.createElement("p");
    empty.textContent = "대국 복기에서 판을 분석하면 퍼즐이 생겨요.";
    container.replaceChildren(empty);
    return;
  }
  container.replaceChildren(...items.map(({ puzzle, status }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "opening-option";
    const name = document.createElement("span");
    name.className = "opening-option-name";
    name.textContent = `${puzzle.playedSan} · ${CLASS_INFO[puzzle.primary].label}`;
    const meta = document.createElement("span");
    meta.className = "opening-option-meta";
    meta.textContent = `${new Date(puzzle.playedAt).toLocaleDateString("ko-KR")} · ${status}`;
    button.append(name, meta);
    button.addEventListener("click", () => onPick(puzzle.id));
    return button;
  }));
}
