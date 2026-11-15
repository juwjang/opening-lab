import { describe, expect, it } from "vitest";
import { ChessGame } from "../chess/game";
import { rewindTraining, type TrainingCursor } from "./rewind";

const line = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"];
const play = (game: ChessGame, uci: string) => game.move(uci.slice(0, 2) as never, uci.slice(2, 4) as never);

describe("연습 중 무르기", () => {
  it("오답과 엔진 응수를 무르면 다음 정답 수를 그대로 기대한다", () => {
    const game = new ChessGame();
    const cursor: TrainingCursor = { side: "w", index: 2, offLine: true, offLineReplyPlayed: true };
    for (const uci of ["e2e4", "e7e5", "d2d4", "e5d4"]) play(game, uci);
    rewindTraining(game, cursor);
    expect(game.history).toEqual(["e4", "e5"]);
    expect(line[cursor.index]).toBe("g1f3");
    expect(cursor.offLine).toBe(false);
  });

  it("수순대로 둔 뒤 무르면 내 차례의 이전 수로 돌아간다", () => {
    const game = new ChessGame();
    const cursor: TrainingCursor = { side: "w", index: 4, offLine: false };
    for (const uci of line.slice(0, 4)) play(game, uci);
    rewindTraining(game, cursor);
    expect(game.history).toEqual(["e4", "e5"]);
    expect(line[cursor.index]).toBe("g1f3");
  });

  it("흑으로 연습할 때 첫 수까지 무르면 백의 첫 수 전으로 돌아간다", () => {
    const game = new ChessGame();
    const cursor: TrainingCursor = { side: "b", index: 1, offLine: false };
    play(game, "e2e4");
    rewindTraining(game, cursor);
    expect(game.history).toEqual([]);
    expect(cursor.index).toBe(0);
  });
});

describe("레슨 단계 무르기 하한", () => {
  it("정상 무르기는 floor 아래로 가지 않는다", () => {
    const game = new ChessGame();
    const cursor: TrainingCursor = { side: "w", index: 3, offLine: false, floor: 2 };
    for (const uci of line.slice(0, 3)) play(game, uci);
    rewindTraining(game, cursor);
    expect(game.history).toEqual(["e4", "e5"]);
    expect(cursor.index).toBe(2);
    expect(game.turn).toBe("w");
  });

  it("floor에 도달하면 더 무르지 않는다", () => {
    const game = new ChessGame();
    const cursor: TrainingCursor = { side: "w", index: 2, offLine: false, floor: 2 };
    for (const uci of line.slice(0, 2)) play(game, uci);
    rewindTraining(game, cursor);
    expect(game.history).toEqual(["e4", "e5"]);
    expect(cursor.index).toBe(2);
  });

  it("offLine 무르기도 floor 아래로 가지 않는다", () => {
    const game = new ChessGame();
    const cursor: TrainingCursor = { side: "w", index: 2, offLine: true, offLineReplyPlayed: true, floor: 2 };
    for (const uci of ["e2e4", "e7e5", "d2d4"]) play(game, uci);
    rewindTraining(game, cursor);
    expect(game.history).toEqual(["e4", "e5"]);
    expect(cursor.offLine).toBe(false);
  });
});
