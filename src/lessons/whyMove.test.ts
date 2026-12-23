import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { explainMove, planText, whyMove } from "./whyMove";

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
    expect(why(["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"])).toBe("f7 칸의 폰을 잡아요. 체크메이트로 끝나요.");
  });
});

/** Explains the move at `index` of a SAN line, with the rest of the line as its future. */
function explain(sans: string[], index: number) {
  const chess = new Chess();
  const fens: string[] = [];
  const ucis = sans.map((san) => {
    fens.push(chess.fen());
    const move = chess.move(san);
    return `${move.from}${move.to}${move.promotion ?? ""}`;
  });
  return explainMove(fens[index], ucis[index], ucis.slice(index + 1));
}

describe("수 설명은 지금 하는 일과 다음에 둘 수를 실제 칸으로 말한다", () => {
  // Smith-Morra, Chicago Defense; 10.Be3 Rd7 is the engine's line after 9...Ra7 (stockfish-19-lite, depth 9 to 16).
  const chicago = ["e4", "c5", "d4", "cxd4", "c3", "dxc3", "Nxc3", "Nc6", "Bc4", "e6", "Nf3", "d6", "O-O", "a6", "Qe2", "b5", "Bb3", "Ra7", "Be3", "Rd7", "Rac1"];

  it("Ra7은 다음에 Rd7로 d6 폰을 받친다고 말하고 a7→d7 화살표를 준다", () => {
    const { reason, plan } = explain(chicago, 17);
    expect(reason).toBe("룩을 7번째 줄로 옮겨 가로로 움직일 수 있게 해요.");
    expect(plan).toEqual({ label: "다음에 Rd7", purpose: "d6 폰을 받쳐요.", from: "a7", to: "d7" });
    expect(planText(plan!)).toBe("다음에 Rd7: d6 폰을 받쳐요.");
  });

  it("Qe2는 e4 폰을 받치고 d1을 룩에게 비운다고 말한다", () => {
    const { reason, plan } = explain(chicago, 14);
    expect(reason).toBe("e4 폰을 받쳐요.");
    expect(plan).toEqual({ label: "d1에 룩이 올 자리를 만들어요", purpose: null, from: "f1", to: "d1" });
  });

  it("a6는 b5를 막고 다음 수 b5를 준비한다", () => {
    const { reason, plan } = explain(chicago, 13);
    expect(reason).toBe("나이트·비숍이 b5로 오지 못하게 막아요.");
    expect(plan).toMatchObject({ label: "다음에 b5", purpose: "c4 비숍을 공격해 자리를 옮기게 해요.", from: "b7", to: "b5" });
  });

  it("두 수 뒤의 계획은 '나중에'라고 말한다", () => {
    // ...b5 leaves b7, the square the rook crosses on its way from a7 to d7.
    expect(explain(chicago, 15).plan).toMatchObject({ label: "나중에 Rd7", from: "a7", to: "d7" });
  });

  it("뒤따르는 수가 없으면 계획은 지어내지 않는다", () => {
    expect(explain(chicago.slice(0, 18), 17).plan).toBeNull();
  });

  it("조용한 수도 보드에서 읽히는 이유를 말한다", () => {
    const last = (sans: string[]) => explain(sans, sans.length - 1).reason;
    // Italian, the lesson move that showed no reason: b4 and d4 would both hit the c5 bishop.
    expect(last(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O", "Nf6", "d3", "d6", "c3", "a6", "a4", "Ba7"])).toBe("상대가 d4·b4로 비숍을 공격하기 전에 미리 a7로 옮겨요.");
    expect(last(["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7", "e3", "O-O", "Rc1"])).toBe("폰 교환으로 열릴 수 있는 c열에 룩을 미리 둬요.");
    expect(last(["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5", "O-O", "Nc6", "d5", "Ne7", "Ne1"])).toBe("f폰이 전진할 길을 열어요.");
    expect(last(["e4", "e6", "d4", "d5", "e5", "c5", "Qg4"])).toBe("g7 폰을 겨냥해 지키는 f8 비숍을 묶어 둬요.");
    expect(last(["e4", "e5", "Ke2"])).toBe("킹을 직접 움직여서 캐슬링은 못 하게 돼요.");
    expect(last(["e4", "e5", "f4", "exf4", "Nf3", "Be7", "Bc4", "Bh4+"])).toBe("체크를 걸어요.");
  });

  it("이어지는 수가 국면과 맞지 않아도 지금 하는 일은 말한다", () => {
    const chess = new Chess();
    expect(explainMove(chess.fen(), "e2e4", ["e7e5", "a1a8"]).reason).toContain("중앙");
  });

  it("움직인 기물이 잡히면 계획을 말하지 않는다", () => {
    expect(explain(["e4", "d5", "exd5", "Qxd5", "Nc3"], 1).plan).toBeNull();
  });

  it("공격받는 기물을 지키는 수와 핀을 말한다", () => {
    expect(explain(["e4", "e5", "Nf3", "Nc6"], 3).reason).toBe("1번째 기물을 전개해 공격받는 e5 폰을 지켜요.");
    expect(explain(["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5"], 6).reason).toBe("2번째 기물을 전개해 f6 나이트를 퀸 앞에 묶어요.");
  });

  it("어느 수에나 맞는 빈말을 쓰지 않는다", () => {
    for (let index = 0; index < chicago.length; index += 1) {
      const { reason, plan } = explain(chicago, index);
      expect(`${reason ?? ""} ${plan ? planText(plan) : ""}`).not.toMatch(/다음 계획|활동적인 자리|공간을 얻어요|전력을 줄여요/);
    }
  });
});
