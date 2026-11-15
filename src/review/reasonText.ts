import type { PrimaryClass } from "../analysis/classifyMove";
import { playLine } from "./bestLine";

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const NAME: Record<string, string> = { p: "폰", n: "나이트", b: "비숍", r: "룩", q: "퀸" };
const obj = (t: string) => `${NAME[t]}${t === "n" ? "를" : "을"}`;
const FALLBACK = "더 좋은 수가 있었어요.";
type Step = { color: string; captured?: string; promotion?: string };

/** Material won by `color` along a line (promotions count) and the most valuable captured piece worth no more than the net. */
function won(moves: Step[], color: string) {
  let net = 0;
  const taken: string[] = [];
  for (const m of moves) {
    const sign = m.color === color ? 1 : -1;
    if (m.captured) { net += sign * VALUE[m.captured]; if (sign > 0) taken.push(m.captured); }
    if (m.promotion) net += sign * (VALUE[m.promotion] - 1);
  }
  const top = taken.filter((t) => VALUE[t] <= net).sort((a, b) => VALUE[b] - VALUE[a])[0];
  return { net, top };
}

/** One Korean sentence about a bad move, using only facts visible in the engine lines. */
export function reasonText(fen: string, uci: string, primary: PrimaryClass, bestPv: readonly string[] = [], playedPv: readonly string[] = [], evalWhite?: { type: "cp" | "mate"; value: number }): string {
  if (!["Inaccuracy", "Mistake", "Miss", "Blunder"].includes(primary)) return "";
  const mover = fen.split(" ")[1] === "b" ? "b" : "w";
  const opp = mover === "w" ? "흑이" : "백이";
  // the played move, then the opponent's reply line; whole move pairs only so a half-finished exchange is not judged
  const played = playLine(fen, [uci, ...playedPv]);
  if (played.length === 0) return FALLBACK;
  if (played.some((m) => m.color !== mover && m.san.endsWith("#"))) return "체크메이트를 당해요.";
  if (evalWhite?.type === "mate" && (mover === "w" ? evalWhite.value < 0 : evalWhite.value > 0)) return "체크메이트를 당할 수 있어요.";
  const whole = played.slice(0, played.length - (played.length % 2 ? 0 : 1));
  const loss = won(whole, mover);
  const lost = won(whole, mover === "w" ? "b" : "w");
  if (lost.net > 0) {
    if (lost.top) return `${opp} ${obj(lost.top)} 잡아요.`;
    if (lost.net >= 3) return "기물을 잃어요.";
  }
  const best = playLine(fen, bestPv);
  if (best.some((m) => m.color === mover && m.san.endsWith("#"))) return "최선 수는 체크메이트로 이어졌어요.";
  const gain = won(best.slice(0, best.length - (best.length % 2)), mover);
  if (gain.net > loss.net) {
    if (gain.top) return `최선 수는 ${obj(gain.top)} 잡는 수였어요.`;
    if (gain.net >= 3) return "최선 수는 기물을 얻는 수였어요.";
  }
  return FALLBACK;
}
