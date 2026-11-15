import type { CheckmateInfo } from "./checkmate";

const CROWN = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><polygon points="3,18 2,7 8,12 12,5 16,12 22,7 21,18" fill="#fff"/></svg>`;

/**
 * Red/green king squares, corner badges and (optionally) the pills for a checkmate position.
 * `container` must be position:relative and hold `[data-square]` cells laid out as an 8x8 grid in the shown order.
 */
export function markCheckmate(container: HTMLElement, info: CheckmateInfo, shownFiles: readonly string[], shownRanks: readonly (string | number)[], fresh: boolean, showPills: boolean): void {
  const place = (square: string): [number, number] => [shownFiles.indexOf(square[0]), shownRanks.map(String).indexOf(square[1])];
  const [lc, lr] = place(info.loserKing);
  const [wc, wr] = place(info.winnerKing);
  const loserBelow = lr === 0;
  // Flip the winner's pill to the other side when both pills would land on the same row near each other.
  const slot = (r: number, below: boolean): number => (below ? r + 1 : r - 1);
  const winnerBelow = wr === 0 || (wr < 7 && Math.abs(wc - lc) <= 2 && slot(wr, false) === slot(lr, loserBelow));
  const mark = (square: string, kind: "loser" | "winner", text: string): void => {
    const cell = container.querySelector<HTMLElement>(`[data-square="${square}"]`);
    if (!cell) return;
    cell.classList.add(`mate-${kind}`);
    if (fresh && kind === "loser") cell.classList.add("is-falling");
    cell.insertAdjacentHTML("beforeend", `<span class="mate-badge mate-badge-${kind}" aria-hidden="true">${kind === "loser" ? "#" : CROWN}</span>`);
    if (!showPills) return;
    const [col, row] = place(square);
    const below = kind === "loser" ? loserBelow : winnerBelow;
    const anchor = document.createElement("span");
    anchor.className = "mate-pill-anchor";
    anchor.style.left = `${col * 12.5}%`;
    anchor.style.top = `${row * 12.5}%`;
    anchor.setAttribute("aria-hidden", "true");
    const pill = document.createElement("span");
    pill.className = `mate-pill mate-pill-${kind}${fresh ? " is-entering" : ""}${below ? " is-below" : ""}${col === 0 ? " is-left" : col === 7 ? " is-right" : ""}`;
    pill.textContent = text;
    anchor.append(pill);
    container.append(anchor);
  };
  mark(info.loserKing, "loser", "체크메이트");
  mark(info.winnerKing, "winner", "승자");
}
