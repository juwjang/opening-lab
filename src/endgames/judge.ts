export type DrillGoal = "win" | "draw";
export type DrillStatus = "playing" | "success" | "fail";
export const SURVIVE_MOVES = 30;

export function judgeDrill(input: {
  goal: DrillGoal;
  side: "w" | "b";
  maxMoves?: number;
  userMoves: number;
  gameOver: boolean;
  winner: "w" | "b" | null;
}): { status: DrillStatus; reason: string } {
  const { goal, side, maxMoves, userMoves, gameOver, winner } = input;
  if (gameOver && winner) {
    return winner === side
      ? { status: "success", reason: "체크메이트! 목표를 달성했어요." }
      : { status: "fail", reason: "상대에게 체크메이트당했어요." };
  }
  if (gameOver) {
    return goal === "draw"
      ? { status: "success", reason: "무승부로 마무리했어요." }
      : { status: "fail", reason: "무승부로 끝나서 승리 목표를 이루지 못했어요." };
  }
  if (goal === "win" && maxMoves !== undefined && userMoves > maxMoves) {
    return { status: "fail", reason: `수가 너무 오래 걸렸어요 (최대 ${maxMoves}수).` };
  }
  if (goal === "draw" && userMoves >= SURVIVE_MOVES) {
    return { status: "success", reason: `${SURVIVE_MOVES}수 동안 버텼어요.` };
  }
  return { status: "playing", reason: "" };
}

/** 시작 국면에서 둘 차례가 사용자라는 전제. */
export function userMovesPlayed(historyLength: number, startPly: number): number {
  return Math.max(0, Math.ceil((historyLength - startPly) / 2));
}
