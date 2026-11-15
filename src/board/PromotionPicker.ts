import type { PromotionPiece } from "../chess/game";

const promotionPieces: { piece: PromotionPiece; label: string }[] = [
  { piece: "q", label: "퀸" },
  { piece: "r", label: "룩" },
  { piece: "b", label: "비숍" },
  { piece: "n", label: "나이트" },
];

export class PromotionPicker {
  private dialog: HTMLDivElement | null = null;

  open(color: "w" | "b", onChoose: (piece: PromotionPiece) => void): void {
    this.close();
    const layer = document.createElement("div");
    layer.className = "promotion-backdrop";
    layer.innerHTML = `<section class="promotion-dialog" role="dialog" aria-modal="true" aria-labelledby="promotion-title"><h2 id="promotion-title">승격할 기물을 고르세요</h2><div class="promotion-options"></div></section>`;
    const options = layer.querySelector<HTMLDivElement>(".promotion-options")!;
    for (const option of promotionPieces) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "promotion-option";
      button.setAttribute("aria-label", option.label);
      button.innerHTML = `<img src="${pieceImage(color, option.piece)}" alt=""/><span>${option.label}</span>`;
      button.addEventListener("click", () => {
        this.close();
        onChoose(option.piece);
      });
      options.append(button);
    }
    layer.addEventListener("click", (event) => {
      if (event.target === layer) this.close();
    });
    document.body.append(layer);
    this.dialog = layer;
    options.querySelector<HTMLButtonElement>("button")?.focus();
  }

  close(): void {
    this.dialog?.remove();
    this.dialog = null;
  }
}

export function pieceImage(color: "w" | "b", piece: string): string {
  const side = color === "w" ? "white" : "black";
  const names: Record<string, string> = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };
  return assets[`../pieces/${side}-${names[piece]}.svg`];
}

const assets = import.meta.glob<string>("../pieces/*.svg", { eager: true, query: "?url", import: "default" });
