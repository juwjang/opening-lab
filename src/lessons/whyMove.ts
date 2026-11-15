import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";

const NAMES: Record<PieceSymbol, string> = { p: "폰", n: "나이트", b: "비숍", r: "룩", q: "퀸", k: "킹" };
const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const object = (name: string): string => (name === "나이트" ? "나이트를" : `${name}을`);
const topic = (square: string): string => (["1", "3", "6", "7", "8"].includes(square[1]) ? `${square}은` : `${square}는`);
const CENTER = ["d4", "e4", "d5", "e5"] as const;
const WIDE_CENTER = ["c4", "f4", "c5", "f5"] as const;
const HOME: Record<Color, { minors: string[]; back: string }> = {
  w: { minors: ["b1", "g1", "c1", "f1"], back: "1" },
  b: { minors: ["b8", "g8", "c8", "f8"], back: "8" },
};

interface Target { square: Square; type: PieceSymbol }

/** Enemy pieces (not the king) that the piece standing on `from` attacks in `position`. */
function attacked(position: Chess, mover: Color, from: Square): Target[] {
  const found: Target[] = [];
  for (const row of position.board()) {
    for (const cell of row) {
      if (cell && cell.color !== mover && cell.type !== "k" && position.attackers(cell.square, mover).includes(from)) found.push({ square: cell.square, type: cell.type });
    }
  }
  return found;
}

const best = (targets: Target[]): Target | undefined => [...targets].sort((a, b) => VALUES[b.type] - VALUES[a.type])[0];

/** A concrete reason (Korean) why a move is played, built from facts about the position; null when nothing concrete stands out. */
export function whyMove(fen: string, uci: string): string | null {
  try {
    const before = new Chess(fen);
    const after = new Chess(fen);
    const mover = before.turn();
    const move = after.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] });
    const parts: string[] = [];

    if (move.isKingsideCastle() || move.isQueensideCastle()) {
      parts.push(`캐슬링으로 킹을 지키고 룩을 ${move.isKingsideCastle() ? "f" : "d"}${HOME[mover].back}로 연결해요.`);
    } else if (move.captured) {
      const sameKind = move.piece === "p" && move.captured === "p";
      parts.push(`${move.to} 칸의 ${object(NAMES[move.captured])} 잡아 ${sameKind ? "중앙 폰 구조를 바꿔요" : VALUES[move.captured] >= 3 ? "상대 전력을 줄여요" : "물질 균형을 맞춰요"}.`);
    } else if (move.promotion) {
      parts.push(`폰이 ${NAMES[move.promotion] === "나이트" ? "나이트로" : `${NAMES[move.promotion]}으로`} 승진해 전력이 크게 늘어요.`);
    } else {
      const newTargets = attacked(after, mover, move.to).filter((target) => !before.attackers(target.square, mover).includes(move.from));
      const top = best(newTargets);
      const weak = top && top.type === "p" && (top.square === "f7" || top.square === "f2") && move.piece !== "p";
      if (move.piece === "p") {
        const centre = (CENTER as readonly string[]).includes(move.to);
        const wide = (WIDE_CENTER as readonly string[]).includes(move.to);
        const dir = mover === "w" ? 1 : -1;
        const rank = Number(move.to[1]) + dir;
        const controlled = [-1, 1].map((d) => `${String.fromCharCode(move.to.charCodeAt(0) + d)}${rank}`).filter((sq) => /^[a-h][1-8]$/.test(sq));
        if (centre || wide) parts.push(`${move.to} 칸을 차지해 ${centre ? "중앙을 장악해요" : "중앙 쪽 공간을 확보해요"}.`);
        const start = move.from[1] === (mover === "w" ? "2" : "7");
        const file = move.from[0];
        if (start && (file === "e" || file === "d")) {
          const bishop = before.get(`${file === "e" ? "f" : "c"}${HOME[mover].back}` as Square);
          const queen = before.get(`d${HOME[mover].back}` as Square);
          const opened = [bishop?.type === "b" && bishop.color === mover ? "비숍" : "", file === "e" && queen?.type === "q" && queen.color === mover ? "퀸" : ""].filter(Boolean);
          if (opened.length) parts.push(`${opened.join("과 ")}의 길이 열려요.`);
        }
        const supported = after.board().flat().find((cell) => cell && cell.color === mover && cell.type === "p" && cell.square !== move.to && after.attackers(cell.square, mover).includes(move.to) && !before.attackers(cell.square, mover).includes(move.from));
        if (supported) parts.push(`${supported.square} 폰을 받쳐요.`);
        if (top) parts.push(`${top.square} ${object(NAMES[top.type])} 공격해 ${top.type === "p" ? "압박해요" : "자리를 옮기게 해요"}.`);
        if (!parts.length) {
          const dPawn = before.get(`d${mover === "w" ? "2" : "7"}` as Square);
          const g = before.get(`f${HOME[mover].back}` as Square);
          if ((move.to === "c3" || move.to === "c6") && dPawn?.type === "p" && dPawn.color === mover) parts.push(`${mover === "w" ? "d4" : "d5"} 중앙 진출을 준비해요.`);
          else if ((move.to === "g3" || move.to === "g6") && g?.type === "b" && g.color === mover) parts.push(`비숍을 ${mover === "w" ? "g2" : "g7"}로 내보낼 길(피앙케토)을 열어요.`);
          else parts.push(`${controlled.join("·")} 칸을 통제해요.`);
        }
      } else {
        const minor = move.piece === "n" || move.piece === "b";
        const developed = minor && HOME[mover].minors.includes(move.from);
        if (developed) {
          const count = after.board().flat().filter((cell) => cell && cell.color === mover && (cell.type === "n" || cell.type === "b") && !HOME[mover].minors.includes(cell.square)).length;
          parts.push(`${count}번째 기물을 전개해 ${top ? `${top.square} ${object(NAMES[top.type])} 겨냥해요.` : ""}`.trim());
        } else if (minor && before.attackers(move.from, mover === "w" ? "b" : "w").length) {
          parts.push(`공격받는 ${object(NAMES[move.piece])} 안전한 ${move.to} 칸으로 옮겨요.`);
        } else if (top) {
          parts.push(`${top.square} ${object(NAMES[top.type])} 겨냥해요.`);
        }
        if (weak) parts.push(`${topic(top.square)} 킹만 지키는 약점이에요.`);
        if (developed && !top) {
          const controlled = CENTER.filter((sq) => after.attackers(sq, mover).includes(move.to));
          parts[0] = `${parts[0]} ${controlled.length ? `${controlled.join("·")} 중앙 칸을 통제해요.` : "캐슬링을 준비해요."}`;
        }
      }
    }

    if (parts.length === 0) return null;
    parts.splice(2); // headline + one reason: two sentences at most
    if (after.isCheckmate()) parts.push("체크메이트로 끝나요.");
    else if (after.inCheck()) parts.push("체크를 걸어요.");
    return parts.join(" ");
  } catch {
    return null;
  }
}
