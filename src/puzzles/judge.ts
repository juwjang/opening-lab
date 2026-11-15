import { GOOD_MOVE_LOSS } from "../lessons/course";

export type PuzzleVerdict = "correct" | "good" | "wrong" | "pending";

export const judgePuzzleMove = (playedUci: string, bestUci: string, loss: number | undefined): PuzzleVerdict => {
  if (playedUci === bestUci) return "correct";
  if (loss === undefined) return "pending";
  return loss < GOOD_MOVE_LOSS ? "good" : "wrong";
};
