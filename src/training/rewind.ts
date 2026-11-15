import type { ChessGame } from "../chess/game";
import type { TrainingSide } from "../openings/catalog";

export interface TrainingCursor { side: TrainingSide; index: number; offLine: boolean; offLineFen?: string; offLineReplyPlayed?: boolean; floor?: number }

/** Takes back moves until it is the trainee's turn again, keeping `index` on the next expected line move. Never goes below `floor` plies. */
export function rewindTraining(game: ChessGame, cursor: TrainingCursor): void {
  const floor = cursor.floor ?? 0;
  const undo = (): boolean => game.history.length > floor && game.undo() !== null;
  if (cursor.offLine) {
    // An off-line move and its engine reply never advanced the index, so only the board goes back.
    undo();
    if (cursor.offLineReplyPlayed) undo();
  } else if (undo()) {
    cursor.index = Math.max(floor, cursor.index - 1);
    while (game.turn !== cursor.side && undo()) {
      cursor.index = Math.max(floor, cursor.index - 1);
    }
  }
  cursor.offLine = false;
  cursor.offLineFen = undefined;
  cursor.offLineReplyPlayed = false;
}
