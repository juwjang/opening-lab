import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { whyMove } from "./whyMove";

/** FEN before the last move of a SAN sequence, plus that move as UCI. */
function last(sans: string[]): { fen: string; uci: string } {
  const chess = new Chess();
  let fen = chess.fen();
  let uci = "";
  for (const san of sans) {
    fen = chess.fen();
    const move = chess.move(san);
    uci = `${move.from}${move.to}${move.promotion ?? ""}`;
  }
  return { fen, uci };
}
const why = (sans: string[]) => { const { fen, uci } = last(sans); return whyMove(fen, uci); };

describe("수를 두는 이유 설명", () => {
  it("첫 폰 수는 중앙 칸과 열리는 길을 설명한다", () => {
    const text = why(["e4"])!;
    expect(text).toContain("e4");
    expect(text).toContain("중앙");
    expect(text).toContain("비숍");
  });

  it("나이트 전개는 겨누는 상대 기물을 말한다", () => {
    const text = why(["e4", "e5", "Nf3"])!;
    expect(text).toContain("전개");
    expect(text).toContain("e5 폰");
  });

  it("Bc4는 f7 약점을 겨냥한다고 말한다", () => {
    const text = why(["e4", "e5", "Nf3", "Nc6", "Bc4"])!;
    expect(text).toContain("f7");
    expect(text).toContain("약점");
  });

  it("캐슬링은 킹 안전과 룩 연결을 말한다", () => {
    const text = why(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"])!;
    expect(text).toContain("캐슬링");
    expect(text).toContain("킹");
    expect(text).toContain("룩");
  });

  it("d3는 e4 폰을 받친다고 말한다", () => {
    const text = why(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3"])!;
    expect(text).toContain("e4 폰");
    expect(text).toContain("받");
  });

  it("a6는 b5 비숍을 공격한다고 말한다", () => {
    const text = why(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"])!;
    expect(text).toContain("b5");
    expect(text).toContain("비숍");
    expect(text).toContain("공격");
  });

  it("잡는 수는 잡은 기물을 말한다", () => {
    const text = why(["e4", "e5", "Nf3", "Nc6", "d4", "exd4"])!;
    expect(text).toContain("d4");
    expect(text).toContain("잡");
  });

  it("체크를 거는 수는 체크를 언급한다", () => {
    const text = why(["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"])!;
    expect(text).toContain("체크");
  });

  it("뚜렷한 이유가 없는 수는 null이다", () => {
    const chess = new Chess();
    for (const san of ["a3", "a6", "Ra2", "Ra7"]) chess.move(san);
    expect(whyMove(chess.fen(), "a2a1")).toBeNull();
  });

  it("합법이 아닌 수나 깨진 FEN은 null이다", () => {
    expect(whyMove(new Chess().fen(), "e2e5")).toBeNull();
    expect(whyMove("not a fen", "e2e4")).toBeNull();
  });
});

describe("설명 문구는 짧고 군더더기가 없다", () => {
  const samples = [["e4"], ["e4", "e5", "Nf3"], ["e4", "e5", "Nf3", "Nc6", "Bc4"], ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"], ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3"], ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"], ["e4", "e5", "Nf3", "Nc6", "d4", "exd4"]];
  it("문장 3개 이하, 합니다체와 기술 용어 없음", () => {
    for (const sans of samples) {
      const text = why(sans)!;
      expect(text.split(/(?<=[.!])\s+/).length).toBeLessThanOrEqual(3);
      expect(text).not.toMatch(/합니다|Stockfish|엔진/);
    }
  });
  it("첫 수와 캐슬링은 짧은 문장이다", () => {
    expect(why(["e4"])).toBe("e4 칸을 차지해 중앙을 장악해요. 비숍과 퀸의 길이 열려요.");
    expect(why(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"])).toBe("캐슬링으로 킹을 지키고 룩을 f1로 연결해요.");
    expect(why(["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"])).toBe("f7 칸의 폰을 잡아 물질 균형을 맞춰요. 체크메이트로 끝나요.");
  });
});
