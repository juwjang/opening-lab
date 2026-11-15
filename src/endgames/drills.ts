import type { DrillGoal } from "./judge";

export interface Drill {
  id: string;
  title: string;
  group: "checkmate" | "pawn";
  fen: string;
  side: "w" | "b";
  goal: DrillGoal;
  maxMoves?: number;
  idea: string;
}

export const DRILL_GROUPS: Record<Drill["group"], string> = {
  checkmate: "기본 체크메이트",
  pawn: "폰 엔딩",
};

export const DEFAULT_MAX_MOVES = 50;

// 모든 국면은 Stockfish 깊이 22로 검증했다 (스펙 §3 "검증한 국면").
export const DRILLS: readonly Drill[] = [
  { id: "kq-vs-k", title: "퀸으로 체크메이트", group: "checkmate", fen: "8/8/8/4k3/8/8/8/3QK3 w - - 0 1", side: "w", goal: "win", maxMoves: 20,
    idea: "퀸으로 상대 킹의 공간을 한 칸씩 좁히고, 스테일메이트가 되지 않게 킹을 가까이 데려오세요." },
  { id: "kr-vs-k", title: "룩으로 체크메이트", group: "checkmate", fen: "8/8/8/4k3/8/8/8/R3K3 w - - 0 1", side: "w", goal: "win", maxMoves: 35,
    idea: "룩으로 경계선을 만들고 킹으로 오포지션을 잡아 상대 킹을 가장자리로 몰아내세요." },
  { id: "kbb-vs-k", title: "비숍 2개로 체크메이트", group: "checkmate", fen: "7k/8/8/8/8/8/8/2B1KB2 w - - 0 1", side: "w", goal: "win", maxMoves: 45,
    idea: "두 비숍을 나란히 붙여 벽을 만들고 킹과 함께 상대 킹을 모서리로 밀어붙이세요." },
  { id: "stalemate-trap", title: "스테일메이트를 피하는 퀸 마무리", group: "checkmate", fen: "7k/2Q5/6K1/8/8/8/8/8 w - - 0 1", side: "w", goal: "win", maxMoves: 2,
    idea: "상대 킹이 움직일 수 없게 만들면 무승부예요. 체크를 걸어 메이트로 끝내는 수를 찾으세요." },
  { id: "rook-finish", title: "룩 마무리 체크메이트", group: "checkmate", fen: "k7/8/8/1K6/8/8/8/7R w - - 0 1", side: "w", goal: "win", maxMoves: 4,
    idea: "킹으로 b6에서 a7·b7을 막고, 상대 킹이 b8로 가면 룩으로 8번째 줄에서 메이트하세요." },
  { id: "opposition-promote", title: "오포지션을 잡고 폰 승급", group: "pawn", fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1", side: "w", goal: "win", maxMoves: 30,
    idea: "킹이 폰 앞 6랭크에 있으면 차례와 상관없이 이겨요. 옆으로 돌아 승급 칸을 장악하세요." },
  { id: "key-squares", title: "핵심 칸을 차지해 승급", group: "pawn", fen: "8/4k3/8/3K4/4P3/8/8/8 w - - 0 1", side: "w", goal: "win", maxMoves: 30,
    idea: "폰 앞쪽의 핵심 칸에 킹이 먼저 도착하면 상대 킹이 막을 수 없어요." },
  { id: "square-rule", title: "사각형 규칙: 폰이 달려서 승급", group: "pawn", fen: "8/8/6P1/8/8/k7/8/7K w - - 0 1", side: "w", goal: "win", maxMoves: 20,
    idea: "상대 킹이 폰의 사각형 밖에 있으면 폰이 그냥 달려서 승급할 수 있어요." },
  { id: "defend-draw-king", title: "킹을 앞에 세워 무승부", group: "pawn", fen: "8/4k3/8/4P3/4K3/8/8/8 b - - 0 1", side: "b", goal: "draw",
    idea: "폰 바로 앞에서 상대 킹과 오포지션을 지키면 상대는 앞으로 나아갈 수 없어요." },
  { id: "rook-pawn-draw", title: "룩 폰과 모서리 방어 무승부", group: "pawn", fen: "2k5/8/1K6/P7/8/8/8/8 b - - 0 1", side: "b", goal: "draw",
    idea: "룩 폰(a폰)은 모서리 쪽 킹을 몰아낼 수 없으니 승급 칸 근처 모서리에서 버티세요." },
];

export function drillById(id: string): Drill | undefined {
  return DRILLS.find((d) => d.id === id);
}

export function effectiveMaxMoves(drill: Drill): number | undefined {
  return drill.goal === "win" ? (drill.maxMoves ?? DEFAULT_MAX_MOVES) : undefined;
}
