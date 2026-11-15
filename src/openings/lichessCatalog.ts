import type { Opening, OpeningLine, OpeningStage } from "./catalog";

interface LichessOpening { id: string; eco: string; name: string; moves: string[] }
let cached: Opening[] | undefined;
const stages: OpeningStage[] = ["기초", "초급", "중급", "고급", "전문"];

function stageFor(plies: number): OpeningStage {
  if (plies <= 4) return stages[0];
  if (plies <= 8) return stages[1];
  if (plies <= 12) return stages[2];
  if (plies <= 17) return stages[3];
  return stages[4];
}

export function buildLichessCatalog(rows: LichessOpening[]): Opening[] {
  return rows.map((item) => {
    const line: OpeningLine = { lineId: `${item.id}-main`, title: "대표 수순", moves: item.moves };
    return { openingId: item.id, name: item.name, eco: item.eco, stage: stageFor(item.moves.length), lines: [line] };
  });
}

export async function loadLichessCatalog(): Promise<Opening[]> {
  if (cached) return cached;
  const modules = await Promise.all([
    import("./data/a-openings.json"), import("./data/b-openings.json"), import("./data/c-openings.json"),
    import("./data/d-openings.json"), import("./data/e-openings.json"),
  ]);
  cached = buildLichessCatalog(modules.flatMap((module) => module.default));
  return cached;
}

export function mergeOpeningCatalog(curated: Opening[], full: Opening[]): Opening[] {
  const curatedNames = new Set(curated.map((item) => `${item.eco}\u0000${item.name}`));
  return [...curated, ...full.filter((item) => !curatedNames.has(`${item.eco}\u0000${item.name}`))];
}
