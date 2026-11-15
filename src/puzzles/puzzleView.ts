import type { Puzzle } from "./derive";
import type { ProgressStatus } from "../progress/progress";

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
    button.className = "secondary-button lesson-entry";
    button.textContent = `${new Date(puzzle.playedAt).toLocaleDateString("ko-KR")} · ${puzzle.primary} · 내가 둔 수 ${puzzle.playedSan} · ${status}`;
    button.addEventListener("click", () => onPick(puzzle.id));
    return button;
  }));
}
