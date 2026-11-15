import type { Opening, OpeningLine } from "../openings/catalog";
import { parsePgn, type PgnNode } from "./import";

function collectLines(nodes: PgnNode[], prefix: string[], out: string[][]): void {
  for (const node of nodes) {
    const path = [...prefix, node.uci];
    if (out.length > 500 || path.length > 300) throw new Error("PGN 변형이 너무 많거나 길어서 가져올 수 없습니다.");
    if (node.children.length) collectLines(node.children, path, out);
    else out.push(path);
  }
}

export function openingFromPgn(text: string, openingId: string): Opening {
  if (!openingId || openingId.length > 160) throw new Error("오프닝 ID가 올바르지 않습니다.");
  const parsed = parsePgn(text);
  // Practice always starts from the initial position, so a custom start position cannot be drilled.
  if (parsed.headers.FEN) throw new Error("시작 국면(FEN)이 지정된 PGN은 오프닝 연습에 쓸 수 없습니다.");
  const sequences: string[][] = [];
  collectLines(parsed.moves, [], sequences);
  if (!sequences.length) throw new Error("연습할 수순이 없습니다.");
  const lines: OpeningLine[] = sequences.map((moves, index) => ({
    lineId: `pgn-${moves.join("-")}`,
    title: index === 0 ? "주요 수순" : `변형 ${index}`,
    moves,
  }));
  return {
    openingId,
    name: parsed.headers.Event?.trim() || parsed.headers.Opening?.trim() || "가져온 오프닝",
    eco: parsed.headers.ECO?.trim() || "사용자",
    stage: "초급",
    lines,
  };
}
