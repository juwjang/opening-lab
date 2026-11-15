export const difficulties = [
  { id: "intro", label: "입문", elo: undefined, skill: 0, multiPV: 4, weights: [0.25, 0.25, 0.25, 0.25] },
  { id: "beginner", label: "초급", elo: undefined, skill: 0, multiPV: 4, weights: [0.50, 0.25, 0.15, 0.10] },
  ...[1320, 1700, 2100, 2600, 3190].map((elo, index) => ({ id: String(elo), label: `엔진 ${elo}`, elo, skill: [0, 5, 10, 15, 20][index], multiPV: 1, weights: [] as number[] })),
];

export function chooseCandidate(moves: string[], weights: number[]): string | undefined {
  if (!moves.length) return undefined;
  const usable = weights.slice(0, moves.length);
  const total = usable.reduce((sum, value) => sum + value, 0);
  let pick = Math.random() * total;
  for (let i = 0; i < usable.length; i += 1) { pick -= usable[i]; if (pick <= 0) return moves[i]; }
  return moves[0];
}
