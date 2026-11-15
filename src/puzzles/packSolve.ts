export type PackVerdict = "correct" | "mate" | "wrong";

export const judgePackMove = (expectedUci: string, playedUci: string, givesMate: boolean): PackVerdict =>
  playedUci === expectedUci ? "correct" : givesMate ? "mate" : "wrong";

// step은 내가 둘 수의 moves 인덱스(1, 3, 5, …)다.
export const expectedAt = (moves: string[], step: number): string | undefined => moves[step];
export const isLastStep = (moves: string[], step: number): boolean => step === moves.length - 1;
export const opponentReplyAfter = (moves: string[], step: number): string | undefined => moves[step + 1];
