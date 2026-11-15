import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { replayPgn } from "../review/replay";
import { prepareImportedGame } from "./gameImport";

const HEAD = `[Event "Casual"]\n[White "Kim"]\n[Black "Lee"]\n[Date "2026.01.02"]\n\n`;
const ok = (text: string, side?: "w" | "b") => {
  const r = prepareImportedGame(text, side);
  if (!r.ok) throw new Error(r.error);
  return r.game;
};
const err = (text: string) => {
  const r = prepareImportedGame(text, undefined);
  return r.ok ? "" : r.error;
};
const resultTokens = (pgn: string) => pgn.split("\n\n").pop()!.split(/\s+/).filter((t) => ["1-0", "0-1", "1/2-1/2", "*"].includes(t)).length;
const STALEMATE = "1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. h4 Rah6 5. Qxc7 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3 8. Qxb8 Qh7 9. Qxc8 Kg6 10. Qe6";

describe("prepareImportedGame", () => {
  it("정상 PGN을 정규화한다", () => {
    const g = ok(`${HEAD}1. e4 e5 2. Nf3 Nc6 1-0`);
    expect(g).toMatchObject({ plyCount: 4, result: "1-0", firstOnly: false, side: undefined });
    expect(g.pgn).toContain('[White "Kim"]');
    expect(g.pgn).toContain('[Event "Casual"]');
    expect(g.pgn.trimEnd().endsWith("1. e4 e5 2. Nf3 Nc6 1-0")).toBe(true);
    expect(resultTokens(g.pgn)).toBe(1);
    expect(replayPgn(g.pgn)?.moves.length).toBe(g.plyCount);
  });
  it("결과 헤더가 없으면 국면에서 결과를 유도한다", () => {
    expect(ok("1. f3 e5 2. g4 Qh4#").result).toBe("0-1");
    expect(ok("1. e4 f6 2. d4 g5 3. Qh5#").result).toBe("1-0");
    expect(ok("1. e4 e5").result).toBe("*");
  });
  it("결과 헤더가 있으면 그것을 쓰고 토큰은 하나만 둔다", () => {
    const g = ok(`[Result "1/2-1/2"]\n\n1. e4 e5 *`);
    expect(g.result).toBe("1/2-1/2");
    expect(g.pgn).toContain('[Result "1/2-1/2"]');
    expect(resultTokens(g.pgn)).toBe(1);
  });
  it("주석, 변형, NAG를 제거한다", () => {
    const g = ok(`${HEAD}1. e4 { 좋은 수 } e5 ( 1... c5 ) 2. Nf3 $1 Nc6 *`);
    expect(g.plyCount).toBe(4);
    expect(g.pgn).not.toMatch(/[{}()$]|좋은/);
    expect(replayPgn(g.pgn)?.moves.length).toBe(4);
  });
  it("대국이 둘이면 첫 대국만 쓴다", () => {
    const g = ok(`[Event "A"]\n\n1. e4 e5 *\n\n[Event "B"]\n\n1. d4 d5 d6 *`);
    expect(g.firstOnly).toBe(true);
    expect(g.plyCount).toBe(2);
    expect(g.pgn).toContain('[Event "A"]');
  });
  it("빈 입력을 거부한다", () => {
    expect(err("")).toBe("PGN을 입력해 주세요.");
    expect(err("  \n ")).toBe("PGN을 입력해 주세요.");
  });
  it("잘못된 수를 거부한다", () => {
    expect(err("1. e4 e4")).toMatch(/^PGN을 읽을 수 없어요\./);
  });
  it("비표준 시작 국면을 거부하고 표준 FEN은 허용한다", () => {
    expect(err(`[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e3 *`)).toBe("시작 국면이 있는 PGN은 지원하지 않아요.");
    const std = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(ok(`[SetUp "1"]\n[FEN "${std}"]\n\n1. e4 e5 *`).plyCount).toBe(2);
  });
  it("수가 없으면 거부한다", () => {
    expect(err(HEAD)).toBe("PGN에 읽을 수 있는 수가 없어요.");
  });
  it("301반수 이상을 거부한다", () => {
    const cycle = (n: number) => Array.from({ length: n }, (_, i) => `${i * 2 + 1}. Nf3 Nf6 ${i * 2 + 2}. Ng1 Ng8`).join(" ");
    expect(err(cycle(75) + " 76. Nf3")).toBe("분석은 최대 300반수까지만 지원해요.");
    expect(ok(cycle(75)).plyCount).toBe(300);
  });
  it("side를 그대로 싣는다", () => {
    expect(ok("1. e4 e5", "b").side).toBe("b");
  });
  it("결과 토큰이 두 번이어도 처리한다", () => {
    const g = ok(`${HEAD}1. e4 e5 1-0 1-0`);
    expect(g.plyCount).toBe(2);
    expect(resultTokens(g.pgn)).toBe(1);
  });
  it("BOM, CRLF, 0-0 표기를 처리한다", () => {
    const g = ok("\uFEFF[Event \"x\"]\r\n\r\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. 0-0 Nf6 *\r\n");
    expect(g.plyCount).toBe(8);
    expect(g.pgn).toContain("O-O");
    expect(new Chess().loadPgn(g.pgn)).toBeUndefined();
  });
  it("헤더 값의 이스케이프된 따옴표를 읽는다", () => {
    const g = ok(String.raw`[White "Bob \"B\" K"]` + `

1. e4 *`);
    expect(g.pgn).toContain(`[White "Bob 'B' K"]`);
  });
  it("[Event]가 첫 태그가 아니어도 한 대국으로 읽는다", () => {
    const g = ok(`[White "a"]\n[Event "x"]\n\n1. e4 e5 *`);
    expect(g).toMatchObject({ plyCount: 2, firstOnly: false });
  });
  it("앞쪽 잡글을 버린다", () => {
    expect(ok(`hello\n[Event "A"]\n\n1. e4 e5 *`).plyCount).toBe(2);
  });
  it("주석 안의 [Event, [Result 줄은 무시한다", () => {
    const g = ok(`[Event "A"]\n\n1. e4 { note\n[Event "B"]\n[Result "1-0"] } e5 *`);
    expect(g).toMatchObject({ plyCount: 2, firstOnly: false, result: "*" });
  });
  it("결과 우선순위: 체크메이트는 헤더보다, 비종료 국면은 헤더/토큰을 따른다", () => {
    const fools = "1. f3 e5 2. g4 Qh4#";
    expect(ok(`[Result "*"]\n\n${fools}`).result).toBe("0-1");
    expect(ok(`[Result "1-0"]\n\n${fools} 1-0`).result).toBe("0-1");
    expect(ok(`[Result "*"]\n\n${STALEMATE}`).result).toBe("1/2-1/2");
    expect(ok(`[Result "*"]\n\n1. e4 e5 1-0`).result).toBe("1-0");
    expect(ok(`[Result "0-1"]\n\n1. e4 e5`).result).toBe("0-1");
  });
  it("소문자 [fen]도 시작 국면 검사를 한다", () => {
    expect(err(`[fen "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e3 *`)).toBe("시작 국면이 있는 PGN은 지원하지 않아요.");
  });
  it("표준이 아닌 Variant를 거부한다", () => {
    expect(err(`[Variant "Crazyhouse"]\n\n1. e4 e5 *`)).toBe("PGN을 읽을 수 없어요. 변형 규칙은 지원하지 않아요.");
    expect(ok(`[Variant "Standard"]\n\n1. e4 e5 *`).plyCount).toBe(2);
  });
  it("앙파상과 프로모션을 다시 읽을 수 있다", () => {
    const ep = ok("1. e4 a6 2. e5 d5 3. exd6 *");
    expect(ep.pgn).toContain("exd6");
    expect(replayPgn(ep.pgn)?.moves.length).toBe(5);
    const promo = ok("1. h4 g5 2. hxg5 h5 3. g6 Rh6 4. g7 Rh7 5. gxf8=Q+ Kxf8 *");
    expect(promo.pgn).toContain("gxf8=Q+");
    expect(replayPgn(promo.pgn)?.moves.length).toBe(promo.plyCount);
  });
  it("1MB 병적 입력도 선형 시간에 끝난다", () => {
    const MB = 1_000_000;
    const cases: Record<string, string> = {
      braces: "{".repeat(MB),
      braceLines: "{\n".repeat(MB / 2),
      events: '[Event "x"]\n'.repeat(MB / 12),
      spaces: "1. e4 e5" + " ".repeat(MB) + "x",
      brackets: "[".repeat(MB),
      parens: "(".repeat(MB),
      results: "1. e4 e5" + " 1-0".repeat(MB / 4),
    };
    for (const [name, text] of Object.entries(cases)) {
      const t0 = performance.now();
      prepareImportedGame(text, undefined);
      expect(performance.now() - t0, name).toBeLessThan(1000);
    }
  });
  it("정확히 300반수는 받아들인다", () => {
    const text = Array.from({ length: 75 }, (_, i) => `${i * 2 + 1}. Nf3 Nf6 ${i * 2 + 2}. Ng1 Ng8`).join(" ");
    const g = ok(text);
    expect(g).toMatchObject({ plyCount: 300, result: "1/2-1/2" }); // repetition is a chess.js game-over
    expect(g.pgn.endsWith(" 1/2-1/2")).toBe(true);
    expect(replayPgn(g.pgn)?.moves.length).toBe(300);
  });
  it("입력과 저장될 PGN의 길이를 제한한다", () => {
    expect(err("x".repeat(1_000_001))).toContain("너무 길어요");
    const withTag = (n: number) => `[Event "${"a".repeat(n)}"]

1. e4 e5 *`;
    const base = ok(withTag(0)).pgn.length;
    expect(ok(withTag(100_000 - base)).pgn.length).toBe(100_000);
    expect(err(withTag(100_001 - base))).toContain("너무 길어요");
    expect(err(withTag(200_000))).toContain("너무 길어요");
  });
});
