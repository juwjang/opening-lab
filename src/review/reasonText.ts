import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import type { PrimaryClass } from "../analysis/classifyMove";
import { whyMove } from "../lessons/whyMove";
import { playLine } from "./bestLine";
import { OPENING_MAX_PLIES } from "./phases";
import { hasFinalConsonant } from "./reviewLabels";

// the king is never captured; its high value only says "a king attacks nothing that is guarded" and "anything in front of a king is pinned"
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME: Record<string, string> = { p: "폰", n: "나이트", b: "비숍", r: "룩", q: "퀸", k: "킹" };
const SIDE: Record<Color, string> = { w: "백", b: "흑" };
const josa = (word: string, closed: string, open: string) => `${word}${hasFinalConsonant(word) ? closed : open}`;
const obj = (t: string) => josa(NAME[t], "을", "를");
const subj = (t: string) => josa(NAME[t], "이", "가");
const FALLBACK = "더 좋은 수가 있었어요.";
type Step = { color: string; captured?: string; promotion?: string };
type Cell = { square: Square; type: PieceSymbol; color: Color };
const flip = (c: Color): Color => (c === "w" ? "b" : "w");
const cells = (pos: Chess, color: Color) => pos.board().flat().filter((c): c is Cell => !!c && c.color === color);

/** Material won by `color` along a line (promotions count), its most valuable capture, and the most valuable one worth no more than the net. */
function won(moves: Step[], color: string) {
  let net = 0;
  const taken: string[] = [];
  for (const m of moves) {
    const sign = m.color === color ? 1 : -1;
    if (m.captured) { net += sign * VALUE[m.captured]; if (sign > 0) taken.push(m.captured); }
    if (m.promotion) net += sign * (VALUE[m.promotion] - 1);
  }
  taken.sort((a, b) => VALUE[b] - VALUE[a]);
  return { net, biggest: taken[0], top: taken.find((t) => VALUE[t] <= net) };
}

/** A capture that wins material on the spot: it takes something worth more than the capturer, or nothing can take back. */
function winsPiece(m: Move): boolean {
  if (!m.captured || m.isEnPassant()) return false;
  return VALUE[m.captured] > VALUE[m.piece] || !new Chess(m.after).moves({ verbose: true }).some((r) => r.to === m.to);
}

const RAYS: Record<string, number[][]> = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
RAYS.q = [...RAYS.b, ...RAYS.r];

/** The first two pieces met walking from `from` in one direction. */
function ahead(pos: Chess, from: string, [df, dr]: number[]): Cell[] {
  const found: Cell[] = [];
  for (let f = from.charCodeAt(0) + df, r = Number(from[1]) + dr; f >= 97 && f <= 104 && r >= 1 && r <= 8 && found.length < 2; f += df, r += dr) {
    const square = `${String.fromCharCode(f)}${r}` as Square;
    const piece = pos.get(square);
    if (piece) found.push({ square, type: piece.type, color: piece.color });
  }
  return found;
}

function names(targets: Cell[]): string {
  const all = [...new Set([...targets].sort((a, b) => VALUE[b.type] - VALUE[a.type]).map((c) => NAME[c.type]))];
  if (all.length === 1) return `${all[0]} 둘을`;
  const last = all.pop()!;
  return `${all.length > 1 ? `${all.join(", ")}, ` : josa(all[0], "과 ", "와 ")}${josa(last, "을", "를")}`;
}

/**
 * The tactic a move sets up, as a Korean predicate without its subject ("킹과 룩을 동시에 공격해요(포크)."); null when nothing stands out.
 * Only board facts right after the move are used: what the moved piece (or a piece it uncovered) newly attacks.
 */
function tactic(m: Move): string | null {
  if (m.isKingsideCastle() || m.isQueensideCastle() || m.isEnPassant()) return null;
  const before = new Chess(m.before);
  const after = new Chess(m.after);
  const foe = flip(m.color);
  const type = m.promotion ?? m.piece;
  const me = VALUE[type];
  // no tactic if the moved piece can simply be taken (a capture that costs the capturer material does not count)
  const guarded = after.attackers(m.to, m.color).length > 0;
  if (after.moves({ verbose: true }).some((r) => r.to === m.to && !(guarded && VALUE[r.piece] > me))) return null;
  const fresh = (c: Cell, from: Square) => !before.attackers(c.square, m.color).includes(from);
  // worth attacking: the king (check), something worth more than the attacker, or an unguarded piece
  const prize = (c: Cell, attacker: number) => c.type === "k" || VALUE[c.type] > attacker || after.attackers(c.square, foe).length === 0;
  const big = cells(after, foe).filter((c) => VALUE[c.type] >= 3);
  const hits = big.filter((c) => after.attackers(c.square, m.color).includes(m.to) && fresh(c, m.from) && prize(c, me));
  if (hits.length >= 2) return `${names(hits)} 동시에 공격해요(포크).`;
  for (const c of big) {
    for (const a of after.attackers(c.square, m.color)) {
      if (a === m.to || !fresh(c, a)) continue;
      const behind = after.get(a)!.type;
      if (!prize(c, VALUE[behind])) continue;
      return c.type === "k" ? `길을 열어 뒤에 있던 ${subj(behind)} 체크를 걸어요(디스커버드 체크).` : `길을 열어 뒤에 있던 ${subj(behind)} ${c.square} ${obj(c.type)} 공격하게 해요(디스커버드 어택).`;
    }
  }
  for (const dir of RAYS[type] ?? []) {
    const [x, y] = ahead(after, m.to, dir);
    if (!x || !y || x.color !== foe || y.color !== foe || !fresh(x, m.from)) continue;
    // skewer: the piece in front has to step away and the one behind falls
    if (VALUE[x.type] > me && y.type !== "k" && VALUE[y.type] >= 3 && VALUE[y.type] <= VALUE[x.type] && prize(y, me)) return `${obj(x.type)} 공격하고 그 뒤의 ${NAME[y.type]}까지 노려요(스큐어).`;
    // pin: the piece in front cannot leave without losing the one behind, and cannot take the pinning piece itself
    if (x.type !== "k" && VALUE[x.type] >= 3 && VALUE[y.type] > VALUE[x.type] && VALUE[y.type] > me && !after.attackers(m.to, foe).includes(x.square)) return `${x.square} ${obj(x.type)} ${NAME[y.type]} 앞에 묶어요(핀).`;
  }
  const [hit] = hits;
  return hit && hit.type !== "k" ? `${hit.square} ${obj(hit.type)} 공격해요.` : null;
}

/** One or two Korean sentences about a bad move, using only facts visible in the engine lines. */
export function reasonText(fen: string, uci: string, primary: PrimaryClass, bestPv: readonly string[] = [], playedPv: readonly string[] = [], evalWhite?: { type: "cp" | "mate"; value: number }): string {
  if (!["Inaccuracy", "Mistake", "Miss", "Blunder"].includes(primary)) return "";
  const mover: Color = fen.split(" ")[1] === "b" ? "b" : "w";
  const foe = flip(mover);
  const opp = `${SIDE[foe]}이`;
  // the played move, then the opponent's reply line
  const played = playLine(fen, [uci, ...playedPv]);
  if (played.length === 0) return FALLBACK;
  const mated = played.findIndex((m) => m.color !== mover && m.san.endsWith("#"));
  if (mated > 0) return mated === 1 ? "다음 수에 체크메이트를 당해요." : `${(mated + 1) / 2}수 만에 체크메이트를 당해요.`;
  if (evalWhite?.type === "mate" && (mover === "w" ? evalWhite.value < 0 : evalWhite.value > 0)) return `${Math.abs(evalWhite.value)}수 안에 체크메이트를 당할 수 있어요.`;
  const [own, reply] = played;
  const ownGain = own.captured ? VALUE[own.captured] : 0;
  // whole move pairs only so a half-finished exchange is not judged
  const whole = played.slice(0, played.length - (played.length % 2 ? 0 : 1));
  const loss = won(whole, mover);
  const best = playLine(fen, bestPv);

  /** What the played move lets the opponent do. */
  const allowed = (): string | null => {
    // the rest of the line must agree: a piece that is won straight back is not a loss
    if (reply?.captured && winsPiece(reply) && VALUE[reply.captured] > ownGain && won(played, foe).net * 2 >= VALUE[reply.captured] - ownGain) {
      const sq = reply.to;
      const piece = `${sq} ${obj(reply.captured)}`;
      const start = new Chess(fen);
      const now = new Chess(own.after);
      if (sq === own.to) return own.captured ? `${obj(own.captured)} 잡은 ${subj(reply.captured)} ${sq}에서 다시 잡혀요.` : `옮긴 ${subj(reply.captured)} ${sq}에서 잡혀요.`;
      if (start.attackers(sq, mover).includes(own.from) && !now.attackers(sq, mover).includes(own.to)) return `${subj(own.piece)} 떠나면서 ${piece} 지키지 못해 ${opp} 잡아요.`;
      if (!start.attackers(sq, foe).includes(reply.from)) return `길이 열리면서 ${opp} ${piece} 잡아요.`;
      if (now.attackers(sq, mover).length >= start.attackers(sq, mover).length) return `공격받던 ${piece} 그대로 둬서 ${opp} 잡아요.`;
      return `${opp} ${piece} 잡아요.`;
    }
    const threat = reply && tactic(reply);
    if (threat) return `${SIDE[foe]}의 다음 수 ${reply.san}: ${subj(reply.promotion ?? reply.piece)} ${threat}`;
    const lost = won(whole, foe);
    if (lost.net > 0) {
      if (lost.top) return `${opp} ${obj(lost.top)} 잡아요.`;
      if (lost.biggest && loss.biggest && VALUE[lost.biggest] > VALUE[loss.biggest]) return `${obj(lost.biggest)} 내주고 ${NAME[loss.biggest]}만 얻어요.`;
      if (lost.net >= 3) return "기물을 잃어요.";
    }
    return null;
  };

  /** What the best move would have done instead. */
  const missed = (): string | null => {
    const first = best[0];
    if (!first) return null;
    const mate = best.findIndex((m) => m.color === mover && m.san.endsWith("#"));
    if (mate >= 0) return mate === 0 ? "최선 수는 바로 체크메이트였어요." : `최선 수는 ${mate / 2 + 1}수 만에 체크메이트로 이어졌어요.`;
    if (first.captured && winsPiece(first) && VALUE[first.captured] > ownGain && won(best, mover).net * 2 >= VALUE[first.captured]) {
      const free = new Chess(fen).attackers(first.to, foe).length === 0;
      return `최선 수는 ${free ? "지켜지지 않은 " : ""}${first.to} ${obj(first.captured)} 잡는 수였어요.`;
    }
    const threat = tactic(first);
    if (threat) return `최선 수 ${first.san}: ${subj(first.promotion ?? first.piece)} ${threat}`;
    const gain = won(best.slice(0, best.length - (best.length % 2)), mover);
    if (gain.net > loss.net) {
      if (gain.top) return `최선 수는 ${obj(gain.top)} 잡는 수였어요.`;
      if (gain.net >= 3) return "최선 수는 기물을 얻는 수였어요.";
    }
    return null;
  };

  // a Miss is about the chance that was there, so that comes first
  const found = primary === "Miss" ? missed() ?? allowed() : allowed() ?? missed();
  if (found) return found;
  // nothing tactical: in the opening, say what the best move does (whyMove is written for opening moves; captures are left to the material checks above)
  const opening = Number(fen.split(" ")[5]) <= OPENING_MAX_PLIES / 2;
  const why = opening && best[0] && !best[0].captured ? whyMove(fen, bestPv[0]) : null;
  return why ? `최선 수 ${best[0].san}: ${why}` : FALLBACK;
}
