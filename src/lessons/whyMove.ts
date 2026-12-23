import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

const NAMES: Record<PieceSymbol, string> = { p: "폰", n: "나이트", b: "비숍", r: "룩", q: "퀸", k: "킹" };
const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const object = (name: string): string => (name === "나이트" ? "나이트를" : `${name}을`);
const subject = (name: string): string => (name === "나이트" ? "나이트가" : `${name}이`);
// Square names are read by their rank digit: 일·삼·육·칠·팔 end in a consonant.
const topic = (square: string): string => (["1", "3", "6", "7", "8"].includes(square[1]) ? `${square}은` : `${square}는`);
const squareObject = (square: string): string => (["1", "3", "6", "7", "8"].includes(square[1]) ? `${square}을` : `${square}를`);
// Works for a square or a move name: what counts is the last digit read aloud.
const toward = (place: string): string => (/[36]\D*$/.test(place) ? `${place}으로` : `${place}로`);
const together = (name: string): string => (name === "나이트" ? "나이트와" : `${name}과`);
const CENTER = ["d4", "e4", "d5", "e5"] as const;
const WIDE_CENTER = ["c4", "f4", "c5", "f5"] as const;
const HOME: Record<Color, { minors: string[]; back: string }> = {
  w: { minors: ["b1", "g1", "c1", "f1"], back: "1" },
  b: { minors: ["b8", "g8", "c8", "f8"], back: "8" },
};

interface Target { square: Square; type: PieceSymbol }
/** The next move this one prepares: `label` is the part the user can press to see the arrow from `from` to `to`. */
export interface MovePlan { label: string; purpose: string | null; from: Square; to: Square }

const pieces = (position: Chess, color: Color): Target[] =>
  position.board().flat().flatMap((cell) => (cell && cell.color === color && cell.type !== "k" ? [{ square: cell.square, type: cell.type }] : []));

/** Enemy pieces (not the king) that the piece standing on `from` attacks in `position`. */
const attacked = (position: Chess, mover: Color, from: Square): Target[] =>
  pieces(position, mover === "w" ? "b" : "w").filter((target) => position.attackers(target.square, mover).includes(from));

const best = (targets: Target[]): Target | undefined => [...targets].sort((a, b) => VALUES[b.type] - VALUES[a.type])[0];
const material = (position: Chess, color: Color): number => pieces(position, color).reduce((sum, piece) => sum + VALUES[piece.type], 0);

/** The same position with the other side to move, to ask what they could do; null when that is not a legal position. */
function passed(position: Chess): Chess | null {
  try {
    const fields = position.fen().split(" ");
    fields[1] = fields[1] === "w" ? "b" : "w";
    fields[3] = "-";
    return new Chess(fields.join(" "));
  } catch {
    return null;
  }
}

/** Squares strictly between two squares on one rank, file or diagonal; empty for a knight's jump. */
function between(from: string, to: string): string[] {
  const df = to.charCodeAt(0) - from.charCodeAt(0);
  const dr = Number(to[1]) - Number(from[1]);
  if (df !== 0 && dr !== 0 && Math.abs(df) !== Math.abs(dr)) return [];
  const squares: string[] = [];
  for (let i = 1; i < Math.max(Math.abs(df), Math.abs(dr)); i += 1) squares.push(`${String.fromCharCode(from.charCodeAt(0) + Math.sign(df) * i)}${Number(from[1]) + Math.sign(dr) * i}`);
  return squares;
}

/** The enemy king or queen standing right behind the piece `target` on the line from `from`: the target is pinned to it. */
function pinnedTo(position: Chess, mover: Color, from: Square, target: Target): PieceSymbol | null {
  const df = Math.sign(target.square.charCodeAt(0) - from.charCodeAt(0));
  const dr = Math.sign(Number(target.square[1]) - Number(from[1]));
  for (let file = target.square.charCodeAt(0) + df, rank = Number(target.square[1]) + dr; file >= 97 && file <= 104 && rank >= 1 && rank <= 8; file += df, rank += dr) {
    const piece = position.get(`${String.fromCharCode(file)}${rank}` as Square);
    if (!piece) continue;
    return piece.color !== mover && (piece.type === "k" || piece.type === "q") ? piece.type : null;
  }
  return null;
}

/** Concrete facts (Korean sentences) about what a move does, most important first. */
function facts(before: Chess, after: Chess, move: Move): string[] {
  const mover = move.color;
  const enemy: Color = mover === "w" ? "b" : "w";
  const parts: string[] = [];

  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    parts.push(`캐슬링으로 킹을 지키고 룩을 ${move.isKingsideCastle() ? "f" : "d"}${HOME[mover].back}로 연결해요.`);
    return parts;
  }
  if (move.captured) {
    const even = material(after, mover) === material(after, enemy);
    const centre = move.piece === "p" && move.captured === "p" && ([...CENTER, ...WIDE_CENTER] as string[]).includes(move.to);
    parts.push(`${move.to} 칸의 ${object(NAMES[move.captured])} 잡아${even ? " 물질이 다시 같아져요" : centre ? " 중앙 폰 구조를 바꿔요" : "요"}.`);
    return parts;
  }
  if (move.promotion) {
    parts.push(`폰이 ${NAMES[move.promotion] === "나이트" ? "나이트로" : `${NAMES[move.promotion]}으로`} 승진해 전력이 크게 늘어요.`);
    return parts;
  }

  if (before.inCheck()) parts.push(move.piece === "k" ? "체크를 피해요." : "체크를 막아요.");
  const newTargets = attacked(after, mover, move.to).filter((target) => !before.attackers(target.square, mover).includes(move.from));
  // f7/f2 while only the king protects it; otherwise a piece aims at something only if it could take it without losing material.
  const weak = move.piece === "p" ? undefined : newTargets.find((target) => target.type === "p" && (target.square === "f7" || target.square === "f2") && after.attackers(target.square, enemy).every((sq) => after.get(sq)?.type === "k"));
  const top = move.piece === "p" ? best(newTargets) : best(newTargets.filter((target) => VALUES[target.type] >= VALUES[move.piece] || after.attackers(target.square, enemy).length === 0)) ?? weak;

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
      // A knight or bishop that could come to a square this pawn now guards (h3 against Bg4, a6 against Nb5).
      const visits = (passed(before)?.moves({ verbose: true }) ?? []).filter((m) => controlled.includes(m.to) && (m.piece === "n" || m.piece === "b"));
      if ((move.to === "c3" || move.to === "c6") && dPawn?.type === "p" && dPawn.color === mover) parts.push(`${mover === "w" ? "d4" : "d5"} 중앙 진출을 준비해요.`);
      else if ((move.to === "g3" || move.to === "g6") && g?.type === "b" && g.color === mover) parts.push(`비숍을 ${mover === "w" ? "g2" : "g7"}로 내보낼 길(피앙케토)을 열어요.`);
      else if (visits.length) {
        const names = [...new Set(visits.map((m) => NAMES[m.piece]))].sort();
        parts.push(`${names.slice(0, -1).map((name) => `${name}·`).join("")}${subject(names[names.length - 1])} ${toward(visits[0].to)} 오지 못하게 막아요.`);
      } else parts.push(`${controlled.join("·")} 칸을 통제해요.`);
    }
    return parts;
  }

  // An own piece this move newly protects: one under attack first, else a pawn in the middle of the board.
  const protectedNow = pieces(after, mover).filter((own) => own.square !== move.to && after.attackers(own.square, mover).includes(move.to) && !before.attackers(own.square, mover).includes(move.from));
  const rescued = best(protectedNow.filter((own) => after.attackers(own.square, enemy).length > 0));
  const propped = protectedNow.filter((own) => own.type === "p" && /^[c-f][3-6]$/.test(own.square)).sort((a, b) => Number("cf".includes(a.square[0])) - Number("cf".includes(b.square[0])))[0];
  const guard = rescued ? `공격받는 ${rescued.square} ${object(NAMES[rescued.type])} 지켜요.` : propped ? `${propped.square} 폰을 받쳐요.` : null;
  const pinned = "brq".includes(move.piece) ? newTargets.filter((target) => target.type !== "p" && target.type !== "q").map((target) => ({ target, behind: pinnedTo(after, mover, move.to, target) })).find((pin) => pin.behind) : undefined;
  const pin = pinned ? `${pinned.target.square} ${object(NAMES[pinned.target.type])} ${NAMES[pinned.behind!]} 앞에 묶어요.` : null;
  const aim = pin ?? (top ? `${top.square} ${object(NAMES[top.type])} 겨냥해요.` : null);

  const minor = move.piece === "n" || move.piece === "b";
  if (minor && HOME[mover].minors.includes(move.from)) {
    const count = after.board().flat().filter((cell) => cell && cell.color === mover && (cell.type === "n" || cell.type === "b") && !HOME[mover].minors.includes(cell.square)).length;
    const centre = CENTER.filter((sq) => after.attackers(sq, mover).includes(move.to));
    const reason = (rescued ? guard : null) ?? aim ?? (centre.length ? `${centre.join("·")} 중앙 칸을 통제해요.` : null) ?? guard;
    parts.push(reason ? `${count}번째 기물을 전개해 ${reason}` : `${count}번째 기물을 전개해요.`);
  } else {
    const chasers = before.attackers(move.from, enemy);
    // A piece moves away when something cheaper attacks it or nothing protects it.
    const chased = chasers.length > 0 && (minor || before.attackers(move.from, mover).length === 0 || chasers.some((sq) => VALUES[before.get(sq)!.type] < VALUES[move.piece]));
    if (chased && move.piece !== "k") parts.push(`공격받는 ${object(NAMES[move.piece])} ${after.attackers(move.to, enemy).length ? "" : "안전한 "}${move.to} 칸으로 옮겨요.`);
    if (aim) parts.push(aim);
    if (guard) parts.push(guard);
    if (move.piece === "r" && move.from[0] !== move.to[0]) {
      const filePawns = after.board().flat().filter((cell) => cell && cell.type === "p" && cell.square[0] === move.to[0]);
      if (!filePawns.some((cell) => cell!.color === mover)) parts.push(`${filePawns.length ? "반쯤 열린" : "열린"} ${move.to[0]}열을 차지해요.`);
    }
  }
  const aimed = weak && weak === top && !pin ? parts.findIndex((part) => part.includes(`${weak.square} 폰을 겨냥`)) : -1;
  if (aimed >= 0) parts.splice(aimed + 1, 0, `${topic(weak!.square)} 킹만 지키는 약점이에요.`);
  return parts;
}

/**
 * What a quiet piece move is for when `facts` finds nothing: prevention, a line it opens, pressure, support.
 * Every sentence is still read off the board (legal moves, attackers, pawn positions). Returns the telling ones,
 * or failing those the single plainest thing the move changes.
 */
function quiet(before: Chess, after: Chess, move: Move): string[] {
  if (move.piece === "p" || move.captured || move.isKingsideCastle() || move.isQueensideCastle() || after.isCheckmate()) return [];
  const mover = move.color;
  const enemy: Color = mover === "w" ? "b" : "w";
  const name = NAMES[move.piece];
  const dir = mover === "w" ? 1 : -1;
  const file = move.to[0];
  const rank = Number(move.to[1]);
  const back = HOME[mover].back;
  const strong: string[] = [];
  const weak: string[] = [];
  const theirs = passed(before); // what the opponent could have played had this move not come
  const threats = theirs?.moves({ verbose: true }) ?? [];
  const replies = after.moves({ verbose: true });
  const type = (position: Chess, square: Square): PieceSymbol => position.get(square)!.type;

  if (!after.inCheck()) {
    for (const [side, castles] of [["킹사이드", (m: Move) => m.isKingsideCastle()], ["퀸사이드", (m: Move) => m.isQueensideCastle()]] as const) {
      if (threats.some(castles) && !replies.some(castles)) strong.push(`상대가 ${side}로 캐슬링하지 못하게 막아요.`);
    }
  }

  let dodge: string | null = null;
  if (move.piece === "k") {
    // A check the opponent could give without losing the piece, which is no check once the king has stepped away.
    const check = threats.find((m) => /[+#]$/.test(m.san) && before.attackers(m.to, mover).length === 0 && !/[+#]$/.test(replies.find((r) => r.from === m.from && r.to === m.to)?.san ?? "+"));
    if (check) strong.push(`상대가 ${check.san}로 체크하지 못하게 킹을 ${toward(move.to)} 옮겨요.`);
    if (move.from === `g${back}` && move.to === `h${back}`) {
      const shield = before.get(`f${mover === "w" ? 2 : 7}` as Square);
      const diagonal = `g${back}–a${mover === "w" ? 7 : 2}`;
      if (shield?.type === "p" && shield.color === mover) strong.push(`f폰을 밀어도 ${diagonal} 대각선으로 체크받지 않게 킹을 구석으로 옮겨요.`);
      else if (!shield) strong.push(`f${mover === "w" ? 2 : 7} 칸이 비어 열린 ${diagonal} 대각선에서 킹을 빼요.`);
    }
    const rights = before.getCastlingRights(mover);
    if (rights.k || rights.q) weak.push("킹을 직접 움직여서 캐슬링은 못 하게 돼요.");
  } else if (theirs && !after.inCheck() && after.attackers(move.to, enemy).length === 0) {
    // Moves that would have attacked this piece where it stood, by something cheaper or while nothing protects it,
    // and that no longer attack it where it stands now.
    const old = before.attackers(move.from, enemy);
    const guarded = before.attackers(move.from, mover).length > 0;
    const chasers = threats.flatMap((m) => {
      if (m.to === move.from) return [];
      const next = new Chess(theirs.fen());
      next.move(m.san);
      const fresh = next.attackers(move.from, enemy).filter((sq) => !old.includes(sq === m.to ? m.from : sq));
      const real = fresh.filter((sq) => VALUES[type(next, sq)] < VALUES[move.piece] || (!guarded && next.attackers(sq, mover).length === 0));
      if (!real.length) return [];
      // A chaser that could be taken by something cheaper, or for nothing, is no threat.
      const takers = next.attackers(m.to, mover);
      if (real.includes(m.to) && (takers.some((sq) => VALUES[type(next, sq)] < VALUES[m.piece]) || (takers.length > 0 && next.attackers(m.to, enemy).length === 0))) return [];
      const later = new Chess(after.fen());
      try {
        later.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (later.attackers(move.to, enemy).length) return [];
      } catch {
        // this move stopped it altogether
      }
      return [{ san: m.san, cost: (real.includes(m.to) ? 0 : 20) + (VALUES[m.piece] || 10) }];
    });
    // Name two direct attacks at most; an attack uncovered by another piece's move only when there is no direct one.
    const sans = chasers.sort((x, y) => x.cost - y.cost).filter((chaser, i) => (chaser.cost < 20 ? i < 2 : i === 0)).map((chaser) => chaser.san);
    if (sans.length) dodge = `상대가 ${toward(sans.join("·"))} ${object(name)} 공격하기 전에 미리 ${toward(move.to)} 옮겨요.`;
  }
  // Stepping back out of the way is the point of a retreat; for a piece going forward it comes after what it does there.
  const advancing = (rank - Number(move.from[1])) * dir > 0;
  if (dodge && !advancing) strong.push(dodge);

  // Pressure on something it cannot simply take: with whom, or which defender is now tied to it.
  const hit = attacked(after, mover, move.to)
    .filter((target) => !before.attackers(target.square, mover).includes(move.from))
    .map((target) => ({ ...target, partner: best(after.attackers(target.square, mover).filter((sq) => sq !== move.to).map((square) => ({ square, type: type(after, square) }))) }))
    .sort((x, y) => Number(Boolean(y.partner)) - Number(Boolean(x.partner)) || VALUES[y.type] - VALUES[x.type])[0];
  if (hit) {
    const what = `${hit.square} ${object(NAMES[hit.type])}`;
    const guards = after.attackers(hit.square, enemy);
    const guard = guards.length === 1 ? type(after, guards[0]) : null;
    if ("brq".includes(move.piece) && pinnedTo(after, mover, move.to, hit) === "k") strong.push(`${what} 킹 앞에 묶어요.`);
    else if (hit.partner) strong.push(`${what} ${together(NAMES[hit.partner.type])} 함께 겨냥해요.`);
    else if (guard === "n" || guard === "b") strong.push(`${what} 겨냥해 지키는 ${guards[0]} ${object(NAMES[guard])} 묶어 둬요.`);
    else (hit.type === "p" ? weak : strong).push(`${what} 겨냥해요.`);
  }

  // A bishop, rook or queen that looked at the square this piece left now sees past it.
  const joined: string[] = [];
  for (const slider of pieces(before, mover)) {
    if (!"brq".includes(slider.type) || slider.square === move.from || !before.attackers(move.from, mover).includes(slider.square) || between(slider.square, move.from).includes(move.to)) continue;
    const df = Math.sign(move.from.charCodeAt(0) - slider.square.charCodeAt(0));
    const dr = Math.sign(Number(move.from[1]) - Number(slider.square[1]));
    let seen = 0;
    let end: Target | null = null;
    for (let f = move.from.charCodeAt(0) + df, r = Number(move.from[1]) + dr; f >= 97 && f <= 104 && r >= 1 && r <= 8 && !end; f += df, r += dr, seen += 1) {
      const square = `${String.fromCharCode(f)}${r}` as Square;
      if (after.get(square)) end = { square, type: type(after, square) };
    }
    if (end?.square === move.to || (!end && seen === 0)) continue;
    const who = `${slider.square} ${subject(NAMES[slider.type])}`;
    const mine = end && after.get(end.square)!.color === mover;
    if (end && !mine && end.type !== "k") strong.push(`${who} ${end.square} ${object(NAMES[end.type])} 겨냥하게 길을 열어요.`);
    else if (end && mine && after.attackers(end.square, enemy).length) strong.push(`${who} 공격받는 ${end.square} ${object(NAMES[end.type])} 지키게 길을 열어요.`);
    else if (end && mine && "rq".includes(end.type) && "rq".includes(slider.type)) {
      if (!joined.includes(slider.square)) strong.push(`${slider.square} ${together(NAMES[slider.type])} ${end.square} ${object(NAMES[end.type])} 이어 줘요.`);
      joined.push(end.square);
    }
    else if (end && mine && end.type === "p") weak.push(`${who} ${end.square} 폰을 받치게 길을 열어요.`);
    else weak.push(`${slider.square} ${NAMES[slider.type]}의 길을 열어요.`);
  }

  if (move.piece === "n" || move.piece === "b") {
    // Only a pawn that has already crossed into this side's half is worth stopping.
    const ahead = after.get(`${file}${rank + dir}` as Square);
    if (ahead?.type === "p" && ahead.color === enemy && (mover === "w" ? rank + dir <= 5 : rank + dir >= 4)) strong.push(`${file}${rank + dir} 폰이 전진하지 못하게 앞을 막아요.`);
  }
  const outpost = move.piece === "n" && (mover === "w" ? rank >= 5 : rank <= 4) && !pieces(after, enemy).some((pawn) => pawn.type === "p" && Math.abs(pawn.square.charCodeAt(0) - file.charCodeAt(0)) === 1 && (Number(pawn.square[1]) - rank) * dir > 0);
  if (outpost) strong.push(`상대 폰이 쫓아낼 수 없는 ${move.to}에 나이트를 세워요.`);
  else if ((CENTER as readonly string[]).includes(move.to)) strong.push(`${move.to} 중앙 칸에 ${object(name)} 세워요.`);

  const column = after.board().flat().flatMap((cell) => (cell && cell.square[0] === file && cell.square !== move.to ? [cell] : []));
  const ownPawns = column.filter((cell) => cell.type === "p" && cell.color === mover);
  if (move.piece === "r" && move.from[0] !== file) {
    if (column.some((cell) => cell.type === "q" && cell.color === enemy)) strong.push(`상대 퀸과 같은 ${file}열에 룩을 둬요.`);
    const front = after.get(`${file}${rank + dir}` as Square);
    const tense = ownPawns.some((pawn) => after.attackers(pawn.square, enemy).some((sq) => type(after, sq) === "p") || pieces(after, enemy).some((foe) => foe.type === "p" && after.attackers(foe.square, mover).includes(pawn.square)));
    if (front?.type === "p" && front.color === mover && !after.get(`${file}${rank + 2 * dir}` as Square)) strong.push(`${file}폰 뒤에 룩을 둬 전진을 받쳐요.`);
    else if (tense) strong.push(`폰 교환으로 열릴 수 있는 ${file}열에 룩을 미리 둬요.`);
  }
  if (move.piece === "q" && move.from[0] !== file && ownPawns.length === 0) strong.unshift(`${column.some((cell) => cell.type === "p") ? "반쯤 열린" : "열린"} ${file}열에 퀸을 둬요.`);
  const sideways = move.piece === "r" && move.from[1] === back && move.to[1] !== back ? (passed(after)?.moves({ square: move.to, verbose: true }) ?? []).filter((m) => m.to[1] === move.to[1]).length : 0;
  if (sideways >= 2) strong.push(`룩을 ${rank}번째 줄로 옮겨 가로로 움직일 수 있게 해요.`);

  // A pawn still at home behind the square it left; a piece that jumps into the enemy half is not making room.
  const behind = after.get(`${move.from[0]}${mover === "w" ? 2 : 7}` as Square);
  const inside = mover === "w" ? rank >= 5 : rank <= 4;
  if (Number(move.from[1]) === (mover === "w" ? 3 : 6) && behind?.type === "p" && behind.color === mover && !inside) strong.push(`${move.from[0]}폰이 전진할 길을 열어요.`);
  if (dodge && advancing) strong.push(dodge);
  if (strong.length) return strong;

  const centre = CENTER.filter((sq) => sq !== move.to && after.attackers(sq, mover).includes(move.to) && !before.attackers(sq, mover).includes(move.from));
  if (centre.length) weak.unshift(`${centre.join("·")} 중앙 칸을 통제해요.`);
  // A square deep in the enemy camp that another piece can go to and this one now backs.
  const entry = (passed(after)?.moves({ verbose: true }) ?? []).find((m) => m.from !== move.to && !m.captured && (mover === "w" ? Number(m.to[1]) >= 6 : Number(m.to[1]) <= 3) && after.attackers(m.to, mover).includes(move.to) && !before.attackers(m.to, mover).includes(move.from));
  if (entry) weak.push(`${subject(NAMES[entry.piece])} ${toward(entry.to)} 들어갈 수 있게 받쳐요.`);
  // A piece still on its home rank has not entered the game: guarding it explains nothing.
  const kept = best(pieces(after, mover).filter((own) => own.square !== move.to && own.square[1] !== back && after.attackers(own.square, mover).includes(move.to) && !before.attackers(own.square, mover).includes(move.from)));
  if (kept) weak.push("rq".includes(kept.type) && "rq".includes(move.piece) && kept.square[0] === file ? `${file}열에 ${together(NAMES[kept.type])} ${object(name)} 나란히 세워요.` : `${kept.square} ${object(NAMES[kept.type])} 지켜요.`);
  // Last of all: a square further up the board that it can now reach in one move without being attacked there.
  const reach = (passed(after)?.moves({ square: move.to, verbose: true }) ?? [])
    .filter((m) => !m.captured && (Number(m.to[1]) - rank) * dir >= 2 && after.attackers(m.to, enemy).length === 0)
    .sort((x, y) => (Number(y.to[1]) - Number(x.to[1])) * dir)[0];
  if (reach) weak.push(`다음에 ${toward(reach.to)} 나갈 수 있어요.`);
  return weak.slice(0, 1);
}

/** The facts about a move, or for a quiet one what it is for. */
function reasons(before: Chess, after: Chess, move: Move): string[] {
  const parts = facts(before, after, move);
  return parts.length ? parts : quiet(before, after, move);
}

function sentences(parts: string[], after: Chess, limit: number): string | null {
  const kept = parts.slice(0, limit);
  if (after.isCheckmate()) kept.push("체크메이트로 끝나요.");
  else if (after.inCheck()) kept.push("체크를 걸어요.");
  return kept.join(" ") || null;
}

function play(position: Chess, uci: string): Move {
  return position.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] });
}

/** A concrete reason (Korean) why a move is played, built from facts about the position; null when nothing concrete stands out. */
export function whyMove(fen: string, uci: string): string | null {
  try {
    const before = new Chess(fen);
    const after = new Chess(fen);
    return sentences(reasons(before, after, play(after, uci)), after, 2); // headline + one reason: two sentences at most
  } catch {
    return null;
  }
}

/** The plan as one sentence, for places that show plain text. */
export const planText = (plan: MovePlan): string => `${plan.label}${plan.purpose ? `: ${plan.purpose}` : "."}`;

export const PLAN_PLIES = 6; // look at the mover's next three moves

/**
 * What a move does now and the next move it prepares. `future` holds the moves that follow it (the opponent's reply first);
 * the plan is the mover's first later move that this one made possible, so it is never a guess.
 */
export function explainMove(fen: string, uci: string, future: string[] = []): { reason: string | null; plan: MovePlan | null } {
  try {
    const before = new Chess(fen);
    const position = new Chess(fen);
    const move = play(position, uci);
    const mover = move.color;
    const parts = facts(before, position, move);
    const afterFen = position.fen();
    const moved = new Chess(afterFen);
    let plan: MovePlan | null = null;
    let room: string | null = null;

    try {
      for (let ply = 0; ply < Math.min(future.length, PLAN_PLIES) && !plan; ply += 1) {
        const from = future[ply].slice(0, 2) as Square;
        const to = future[ply].slice(2, 4) as Square;
        if (ply % 2 === 0) {
          play(position, future[ply]);
          if (to === move.to) break; // the piece that moved was taken: no plan to show
          continue;
        }
        const prior = new Chess(position.fen());
        // Support counts for a pawn stepping forward next to this pawn (a6 then b5) or for a move into the centre (Nf3 then d4).
        const forward = move.piece === "p" ? (mover === "w" ? Number(to[1]) >= 4 : Number(to[1]) <= 5) : ([...CENTER, ...WIDE_CENTER] as string[]).includes(to);
        const backs = forward && !before.attackers(to, mover).includes(move.from) && position.attackers(to, mover).includes(move.to);
        const next = play(position, future[ply]);
        const castles = next.isKingsideCastle() || next.isQueensideCastle();
        const lane = castles ? (next.isKingsideCastle() ? ["f", "g"] : ["b", "c", "d"]).map((file) => `${file}${HOME[mover].back}`) : [to, ...between(from, to)];
        const vacated = lane.includes(move.from);
        if (from !== move.to && !vacated && !backs) continue;
        const aims = reasons(prior, position, next);
        // What the move gets done where it lands says more about a plan than the attack it steps away from.
        plan = { label: `${ply === 1 ? "다음에" : "나중에"} ${next.san}`, purpose: castles ? "킹을 지켜요." : aims.find((aim) => !aim.endsWith("옮겨요.")) ?? aims[0] ?? null, from, to };
        if (vacated) room = castles ? "캐슬링할 자리를 비워요." : to === move.from ? `${squareObject(move.from)} 비워요.` : `${NAMES[next.piece]}의 길을 열어요.`;
      }
    } catch {
      // A future move that does not fit the position (a stale engine line): keep whatever was found before it.
    }

    // A queen that leaves the back rank frees its square for a rook, whatever happens next.
    if (!plan && move.piece === "q" && move.from[1] === HOME[mover].back) {
      const turn = passed(moved);
      const rook = turn && pieces(turn, mover).find((piece) => piece.type === "r" && turn.moves({ square: piece.square, verbose: true }).some((m) => m.to === move.from));
      if (rook) plan = { label: `${move.from}에 룩이 올 자리를 만들어요`, purpose: null, from: rook.square, to: move.from };
    }

    return { reason: sentences(parts.length ? parts : room ? [room] : quiet(before, moved, move), moved, plan ? 1 : 2), plan };
  } catch {
    return { reason: null, plan: null };
  }
}
