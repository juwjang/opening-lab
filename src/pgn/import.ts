import { Chess } from "chess.js";

export interface PgnNode { san: string; uci: string; fenBefore: string; fenAfter: string; children: PgnNode[] }
export interface ParsedPgn { headers: Record<string, string>; moves: PgnNode[]; result: string }

function stripComments(text: string): string {
  return text.replace(/\{(?:[^{}]|\{[^{}]*\})*\}/g, " ").replace(/;[^\r\n]*/g, " ");
}

export function parsePgn(source: string): ParsedPgn {
  if (typeof source !== "string" || !source.trim()) throw new Error("PGN 내용이 비어 있습니다.");
  const headers: Record<string, string> = {};
  const body = source.replace(/^\s*\[([^\s]+)\s+"((?:\\.|[^"])*)"\s*\]\s*$/gm, (_whole, key: string, value: string) => {
    headers[key] = value.replace(/\\([\\"])/g, "$1"); return " ";
  });
  const chess = new Chess(headers.FEN);
  const root: PgnNode[] = [];
  let cursor = root;
  let last: PgnNode | undefined;
  let result = "*";
  const stack: Array<{ fen: string; cursor: PgnNode[]; last?: PgnNode }> = [];
  const tokens = stripComments(body).match(/\(|\)|\$\d+|(?:\d+\.(?:\.\.)?)|1-0|0-1|1\/2-1\/2|\*|[^()\s]+/g) ?? [];
  for (const raw of tokens) {
    if (raw === "(") {
      if (!last) throw new Error("PGN 변형이 앞선 수 없이 시작되었습니다.");
      stack.push({ fen: chess.fen(), cursor, last });
      chess.load(last.fenBefore);
      cursor = last === cursor.at(-1) ? cursor : findParent(root, last) ?? root;
      last = undefined;
      continue;
    }
    if (raw === ")") {
      const saved = stack.pop();
      if (!saved) throw new Error("PGN 괄호가 맞지 않습니다.");
      chess.load(saved.fen); cursor = saved.cursor; last = saved.last;
      continue;
    }
    if (/^\d+\.(\.\.)?$/.test(raw) || /^\$\d+$/.test(raw)) continue;
    if (["1-0", "0-1", "1/2-1/2", "*"].includes(raw)) { result = raw; continue; }
    const san = raw.replace(/[!?]+$/g, "").replace(/^0-0-0$/, "O-O-O").replace(/^0-0$/, "O-O");
    const before = chess.fen();
    let move;
    try { move = chess.move(san); } catch { move = null; }
    if (!move) throw new Error(`PGN 수를 읽을 수 없습니다: ${raw}`);
    const node: PgnNode = { san: move.san, uci: `${move.from}${move.to}${move.promotion ?? ""}`, fenBefore: before, fenAfter: chess.fen(), children: [] };
    cursor.push(node); cursor = node.children; last = node;
  }
  if (stack.length) throw new Error("PGN 괄호가 닫히지 않았습니다.");
  if (!root.length) throw new Error("PGN에 읽을 수 있는 수가 없습니다.");
  return { headers, moves: root, result };
}

function findParent(nodes: PgnNode[], target: PgnNode): PgnNode[] | undefined {
  if (nodes.includes(target)) return nodes;
  for (const node of nodes) { const found = findParent(node.children, target); if (found) return found; }
  return undefined;
}

export function exportPgn(game: ParsedPgn): string {
  const headers = Object.entries(game.headers).map(([key, value]) => `[${key} "${value.replace(/([\\"])/g, "\\$1")}"]`);
  const render = (nodes: PgnNode[]): string => {
    if (!nodes.length) return "";
    const main = nodes[0];
    const position = new Chess(main.fenBefore);
    const number = position.moveNumber();
    const prefix = position.turn() === "w" ? `${number}.` : `${number}...`;
    const continuation = render(main.children);
    const alternatives = nodes.slice(1).map((node) => `(${render([node])})`);
    return [prefix, main.san, ...alternatives, continuation].filter(Boolean).join(" ");
  };
  const body = render(game.moves);
  return [...headers, "", `${body}${body ? " " : ""}${game.result || "*"}`].join("\n");
}
