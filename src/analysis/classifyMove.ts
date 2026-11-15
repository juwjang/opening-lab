import { Chess, type PieceSymbol, type Square } from "chess.js";

export type Score = { type: "cp" | "mate"; value: number };
export type PrimaryClass = "Brilliant" | "Great" | "Best" | "Excellent" | "Good" | "Inaccuracy" | "Mistake" | "Miss" | "Blunder";
export interface CandidateScore { move: string; score: Score }
export interface ClassificationInput {
  fen: string;
  move: string;
  bestMove: string;
  bestScore: Score;
  playedScore: Score;
  previousScore?: Score;
  /** UCI of the opponent move that led to `fen`; lets Great skip plain recaptures. */
  previousMove?: string;
  playedPv: string[];
  candidates?: CandidateScore[];
  book?: boolean;
}
export interface Classification { primary: PrimaryClass; forced: boolean; book: boolean; loss: number; secondary?: "Mistake" | "Blunder" }

export function expectedPoints(score: Score): number {
  if (score.type === "mate") return score.value > 0 ? 1 : 0;
  return 1 / (1 + 10 ** (-score.value / 400));
}

// Stockfish prints no multipv line for a finished game, so score it here from the mover's view.
export function terminalScore(fenAfterMove: string): Score | undefined {
  const chess = new Chess(fenAfterMove);
  if (chess.isCheckmate()) return { type: "mate", value: 1 };
  if (chess.isGameOver()) return { type: "cp", value: 0 };
  return undefined;
}

function applyUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, ...(uci[4] ? { promotion: uci[4] } : {}) });
}

const values: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function material(chess: Chess, side: "w" | "b"): number {
  return chess.board().flat().reduce((sum, piece) => sum + (piece ? values[piece.type] * (piece.color === side ? 1 : -1) : 0), 0);
}

function isSacrifice(input: ClassificationInput, minLoss: number): boolean {
  if (!input.playedPv.length) return false;
  try {
    const chess = new Chess(input.fen);
    const side = chess.turn();
    const before = material(chess, side);
    applyUci(chess, input.move);
    const reply = applyUci(chess, input.playedPv[0]);
    if (!reply.captured || values[reply.captured] < 3) return false;
    // Judged right after the reply: a tactic that wins the material back later is still a sacrifice (soundness comes from the engine loss check).
    return material(chess, side) - before <= -minLoss;
  } catch { return false; }
}

// Rule table (mirrors chess.com's published Expected Points Lost bands; loss = best EP - played EP, EP = 1/(1+10^(-cp/400)), mate = 0/1):
//   Best 0 (engine move / within 1cp) | Excellent <0.02 | Good <0.05 | Inaccuracy <0.10 | Mistake <0.20 | Blunder >=0.20
//   Great: near-best move that is the only one within 0.05 while the next is >=0.10 worse, or that turns a <=40% position into >=60%,
//          or a best move that is not a plain recapture and either follows an opponent loss of >=0.10 EP (alternatives not Excellent, >=0.02 worse)
//          or is the only move that avoids a Blunder (every listed alternative >=0.20 worse).
//   Brilliant: loss <1% (engine-equal), a real sacrifice (>=3 points, >=4 when the position is already decided at >=95%), not in check, not forced, from a >=40% position (winning positions allowed, as on chess.com), alternatives >=0.05 worse when all are known.
//   Miss: opponent just erred (our EP rose >=0.10) and this move gives >=0.10 back; keeps the Mistake/Blunder as secondary.
//   Forced: only legal move, or best move while every alternative loses >=0.20. Book: caller-supplied flag (review sets it from the opening catalog).
// Known gap vs chess.com: its Mistakes in already-lost positions (EP ~0) cannot be reproduced from a saturated cp curve.
export function classifyMove(input: ClassificationInput): Classification {
  const chess = new Chess(input.fen);
  const legal = chess.moves({ verbose: true }).map((move) => `${move.from}${move.to}${move.promotion ?? ""}`);
  const best = expectedPoints(input.bestScore);
  const played = expectedPoints(input.playedScore);
  const loss = Math.max(0, best - played);
  const tied = input.move === input.bestMove || (input.bestScore.type === "cp" && input.playedScore.type === "cp" && Math.abs(input.bestScore.value - input.playedScore.value) <= 1);
  const base: PrimaryClass = tied ? "Best" : loss < 0.02 ? "Excellent" : loss < 0.05 ? "Good" : loss < 0.10 ? "Inaccuracy" : loss < 0.20 ? "Mistake" : "Blunder";
  const candidateMap = new Map(input.candidates?.map((candidate) => [candidate.move, candidate.score]) ?? []);
  const complete = candidateMap.size === legal.length && legal.every((move) => candidateMap.has(move));
  const losses = complete ? legal.map((move) => ({ move, loss: Math.max(0, best - expectedPoints(candidateMap.get(move)!)) })).sort((a, b) => a.loss - b.loss) : [];
  const forced = legal.length === 1 || (complete && input.move === input.bestMove && losses.slice(1).every((item) => item.loss >= 0.20));
  const punishes = Boolean(input.previousScore) && best - expectedPoints(input.previousScore!) >= 0.10;
  const target = input.move.slice(2, 4);
  const recapture = Boolean(input.previousMove) && input.previousMove!.slice(2, 4) === target && chess.get(target as Square) !== undefined;
  const others = (input.candidates ?? []).filter((candidate) => candidate.move !== input.move);
  const alternativeGap = others.length ? Math.min(...others.map((candidate) => best - expectedPoints(candidate.score))) : 0;
  const result: Classification = { primary: base, forced, book: input.book ?? false, loss };
  // Brilliant is rare: a move as good as the engine's best (loss < 1%), a real sacrifice, not an answer to check, from a position that is not hopeless.
  const brilliant = loss < 0.01 && legal.length > 1 && !forced && best >= 0.40
    && !chess.inCheck() && (!complete || (losses[1]?.loss ?? 1) >= 0.05) && isSacrifice(input, best >= 0.95 ? 4 : 3);
  if (brilliant) result.primary = "Brilliant";
  else if (loss < 0.02 && (!recapture && (punishes && alternativeGap >= 0.02 || alternativeGap >= 0.20) || (complete && losses.filter((item) => item.loss < 0.05).length === 1 && losses[0]?.move === input.move && (losses[1]?.loss ?? 0) >= 0.10) || (input.previousScore && expectedPoints(input.previousScore) <= 0.40 && best >= 0.60))) result.primary = "Great";
  else if (input.previousScore && best - expectedPoints(input.previousScore) >= 0.10 && loss >= 0.10) {
    result.primary = "Miss";
    if (base === "Mistake" || base === "Blunder") result.secondary = base;
  }
  return result;
}
