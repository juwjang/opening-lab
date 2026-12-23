import { Chess, type Square } from "chess.js";
import { hasFinalConsonant } from "../review/reviewLabels";

const NAME: Record<string, string> = { p: "폰", n: "나이트", b: "비숍", r: "룩", q: "퀸", k: "킹" };
const josa = (word: string, closed: string, open: string) => `${word}${hasFinalConsonant(word) ? closed : open}`;

/** Why a move the piece could otherwise make is not allowed, and the attack that forbids it (`from` attacker, `to` the king or the square it wanted). */
export interface IllegalReason { text: string; from: Square; to: Square }

/**
 * Explains moves that are illegal only because of the mover's king: a pinned piece, an unanswered check, a king stepping into an attack.
 * Null for legal moves and for moves the piece cannot make at all. Castling and en passant are not explained.
 */
export function illegalReason(fen: string, from: Square, to: Square): IllegalReason | null {
  const pos = new Chess(fen);
  const piece = pos.get(from);
  if (!piece || piece.color !== pos.turn() || pos.moves({ square: from, verbose: true }).some((move) => move.to === to)) return null;
  const target = pos.get(to);
  if (target?.color === piece.color) return null;
  if (piece.type === "p") {
    const forward = piece.color === "w" ? 1 : -1;
    const files = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
    const steps = (Number(to[1]) - Number(from[1])) * forward;
    const firstStep = !pos.get(`${from[0]}${Number(from[1]) + forward}` as Square);
    const push = !files && !target && firstStep && (steps === 1 || (steps === 2 && from[1] === (piece.color === "w" ? "2" : "7")));
    if (!push && !(files === 1 && steps === 1 && target)) return null;
  } else if (!pos.attackers(to, piece.color).includes(from)) return null;
  // Make the move without the legality check and see who attacks the king afterwards.
  const after = new Chess(fen);
  after.remove(from);
  after.remove(to);
  after.put(piece, to);
  const foe = piece.color === "w" ? "b" : "w";
  const king = piece.type === "k" ? to : pos.board().flat().find((cell) => cell?.type === "k" && cell.color === piece.color)?.square;
  const attacker = king && after.attackers(king, foe)[0];
  if (!king || !attacker) return null;
  const by = `${attacker} ${josa(NAME[after.get(attacker)!.type], "이", "가")}`;
  const text = piece.type === "k" ? `그 칸은 ${by} 공격하고 있어요.`
    : pos.inCheck() ? `체크예요. ${attacker} ${NAME[after.get(attacker)!.type]}의 체크부터 막아야 해요.`
    : `${from} ${josa(NAME[piece.type], "은", "는")} 핀이에요. 움직이면 ${by} 킹을 잡아요.`;
  return { text, from: attacker, to: king };
}
