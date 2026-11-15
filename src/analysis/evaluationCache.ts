import type { SearchOptions, SearchResult } from "../engine/EngineClient";

const cache = new Map<string, SearchResult>();

export function evaluationKey(fen: string, options: SearchOptions, engineVersion = "stockfish-19-lite-single"): string {
  return JSON.stringify([engineVersion, fen, options.depth ?? null, options.movetime ?? null, options.multiPV ?? 1,
    options.elo ?? null, options.skill ?? null]);
}

export function getCachedEvaluation(fen: string, options: SearchOptions, engineVersion?: string): SearchResult | undefined {
  return cache.get(evaluationKey(fen, options, engineVersion));
}

export function cacheEvaluation(fen: string, options: SearchOptions, value: SearchResult, engineVersion?: string): void {
  cache.set(evaluationKey(fen, options, engineVersion), value);
}

export function clearEvaluationCache(): void { cache.clear(); }
