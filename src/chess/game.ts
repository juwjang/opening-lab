import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";

export type PromotionPiece = Extract<PieceSymbol, "q" | "r" | "b" | "n">;

export class ChessGame {
  private chess: Chess;

  constructor(fen?: string) {
    this.chess = fen ? new Chess(fen) : new Chess();
  }

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): "w" | "b" {
    return this.chess.turn();
  }

  get board() {
    return this.chess.board();
  }

  get history(): string[] {
    return this.chess.history();
  }

  get pgn(): string { return this.chess.pgn({ maxWidth: 120 }); }

  get lastMove(): Move | undefined {
    return this.chess.history({ verbose: true }).at(-1);
  }

  get movesVerbose(): Move[] {
    return this.chess.history({ verbose: true });
  }

  get isGameOver(): boolean {
    return this.chess.isGameOver();
  }

  get outcome(): string {
    if (this.chess.isCheckmate()) return `체크메이트 · ${this.turn === "w" ? "흑" : "백"} 승리`;
    if (this.chess.isStalemate()) return "스테일메이트 · 무승부";
    if (this.chess.isThreefoldRepetition()) return "3회 반복 · 무승부";
    if (this.chess.isDrawByFiftyMoves()) return "50수 규칙 · 무승부";
    if (this.chess.isInsufficientMaterial()) return "기물 부족 · 무승부";
    if (this.chess.isDraw()) return "무승부";
    return "";
  }

  legalMovesFrom(square: Square): Move[] {
    return this.chess.moves({ square, verbose: true });
  }

  // Rook that moves with a castling king; null for every other move (a rook or queen can also slide two files).
  castlingRookMove(from: Square, to: Square): { from: Square; to: Square } | null {
    const move = this.legalMovesFrom(from).find((candidate) => candidate.to === to);
    if (!move || !/[kq]/.test(move.flags)) return null;
    const kingSide = move.flags.includes("k");
    return { from: `${kingSide ? "h" : "a"}${from[1]}` as Square, to: `${kingSide ? "f" : "d"}${from[1]}` as Square };
  }

  move(from: Square, to: Square, promotion?: PromotionPiece): Move | null {
    try {
      return this.chess.move({ from, to, ...(promotion ? { promotion } : {}) });
    } catch {
      return null;
    }
  }

  undo(): Move | null {
    return this.chess.undo();
  }

  load(fen: string): boolean {
    try {
      this.chess.load(fen);
      return true;
    } catch {
      return false;
    }
  }

  reset(): void {
    this.chess.reset();
  }
}
