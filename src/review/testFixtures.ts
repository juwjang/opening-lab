import type { GameReview } from "./types";

export const sampleReview = (plyCount: number): GameReview => ({
  version: 1, depth: 9, plyCount, analyzedAt: "2026-11-12T00:00:00.000Z",
  moves: Array.from({ length: plyCount }, (_, i) => ({
    ply: i, san: i % 2 ? "e5" : "e4", uci: i % 2 ? "e7e5" : "e2e4", color: i % 2 ? "b" as const : "w" as const,
    primary: "Best" as const, forced: false, loss: 0, bestUci: "e2e4", bestSan: "e4", accuracy: 100,
  })),
  accuracy: { w: 100, b: 100 },
});
