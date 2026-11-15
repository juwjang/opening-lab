import type { Opening, OpeningStage } from "./catalog";

export type OpeningSort = "recommended" | "popularity" | "eco";

export const stageOrder: Record<OpeningStage, number> = { 기초: 0, 초급: 1, 중급: 2, 고급: 3, 전문: 4 };

// Offline recommendation scores: these are editorial prominence tiers, not live game counts.
const curatedScores: Record<string, number> = {
  "sicilian-defense": 100, "ruy-lopez": 98, "italian-game": 96, "queens-gambit": 95,
  "french-defense": 91, "caro-kann": 90, "london-system": 88, "scotch-game": 85,
  "kings-indian": 84, "scandinavian": 82, "english-opening": 80, "nimzo-indian": 79,
  "four-knights": 77, "vienna-game": 76, "sicilian-najdorf": 92, "semi-slav": 73,
  "grunfeld-defense": 72, "catalan-opening": 70, "queens-indian": 68, "benoni-defense": 66,
  "kings-gambit": 64,
};

const familyScores: Array<[RegExp, number]> = [
  [/^(?:sicilian|시실리안|시실리)/, 100], [/^(?:ruy\s*lopez|루이로페즈|스페인오프닝)/, 98],
  [/^(?:italian\s*game|이탈리안)/, 96], [/^(?:queen.?s\s*gambit|queensgambit|퀸즈갬빗|여왕의갬빗)/, 95],
  [/^(?:french\s*defense|프렌치)/, 91], [/^(?:caro.?kann|카로칸)/, 90], [/^(?:london\s*system|런던)/, 88],
  [/^(?:scotch\s*game|스카치)/, 85], [/^(?:king.?s\s*indian|킹즈인디언|킹스인디언)/, 84],
  [/^(?:scandinavian|스칸디나비안)/, 82], [/^(?:english\s*opening|잉글리시|영국오프닝)/, 80],
  [/^(?:nimzo.?indian|님조인디언)/, 79], [/^(?:four\s*knights|네나이트)/, 77], [/^(?:vienna\s*game|비엔나)/, 76],
  [/^(?:slav\s*defense|슬라브)/, 74], [/^(?:grunfeld|그륀펠드|그룬펠트)/, 72], [/^(?:catalan|카탈란)/, 70],
  [/^(?:queen.?s\s*indian|queensindian|퀸즈인디언|여왕의인디언)/, 68], [/^(?:benoni|베노니)/, 66],
  [/^(?:king.?s\s*gambit|킹즈갬빗)/, 64], [/^(?:pirc|피르츠|피어츠)/, 62], [/^(?:dutch\s*defense|더치)/, 60],
  [/^(?:alekhine|알레힌)/, 58], [/^(?:reti\s*opening|레티)/, 57], [/^(?:trompowsky|트롬포프스키)/, 55],
  [/^(?:bird\s*opening|버드오프닝)/, 52],
];

export function normalizeSearchText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function openingPopularityScore(opening: Opening): number {
  const exact = curatedScores[opening.openingId];
  if (exact !== undefined) return exact;
  const name = `${opening.name} ${opening.openingId}`.toLocaleLowerCase("ko");
  const familyScore = familyScores.find(([family]) => family.test(name))?.[1];
  if (familyScore === undefined) return 0;
  const variationPenalty = /[:,;]/.test(opening.name) ? 22 : /\b(?:variation|gambit|attack|line)\b/i.test(opening.name) ? 5 : 0;
  return Math.max(35, familyScore - variationPenalty);
}

export function openingPopularityLabel(score: number): string {
  if (score >= 90) return "우선 추천";
  if (score >= 75) return "대표 오프닝";
  if (score >= 55) return "확장 학습";
  return "추가 오프닝";
}

export function sortOpenings(openings: Opening[], order: OpeningSort): Opening[] {
  return [...openings].sort((a, b) => {
    if (order === "eco") return a.eco.localeCompare(b.eco) || a.name.localeCompare(b.name);
    const popularity = openingPopularityScore(b) - openingPopularityScore(a);
    const stage = stageOrder[a.stage] - stageOrder[b.stage];
    if (order === "recommended") return stage || popularity || a.eco.localeCompare(b.eco) || a.name.localeCompare(b.name);
    const variant = Number(/[:,;]/.test(a.name)) - Number(/[:,;]/.test(b.name));
    return variant || popularity || stage || a.eco.localeCompare(b.eco) || a.name.localeCompare(b.name);
  });
}

export function expandKoreanOpeningQuery(query: string): string {
  let result = query.toLocaleLowerCase("ko").replace(/[\s\-_]/gu, "");
  const aliases: Array<[string, string]> = [
    ["퀸즈갬빗", "queensgambit"], ["퀸스갬빗", "queensgambit"], ["여왕의갬빗", "queensgambit"],
    ["시실리안", "siciliandefense"], ["시실리", "sicilian"],
    ["킹즈인디언", "kingsindiandefense"], ["킹스인디언", "kingsindiandefense"],
    ["킹즈인디안", "kingsindiandefense"], ["킹스인디안", "kingsindiandefense"],
    ["퀸즈인디언", "queensindiandefense"], ["여왕의인디언", "queensindiandefense"],
    ["카로칸디펜스", "carokann"], ["카로칸", "carokann"], ["프렌치디펜스", "frenchdefense"],
    ["프렌치", "french"], ["루이로페즈", "ruylopez"], ["스페인오프닝", "ruylopez"],
    ["이탈리안게임", "italiangame"], ["이탈리안", "italian"], ["스칸디나비안", "scandinavian"],
    ["런던시스템", "londonsystem"], ["런던", "london"], ["잉글리시오프닝", "englishopening"],
    ["잉글리시", "english"], ["영국오프닝", "englishopening"], ["킹즈갬빗", "kingsgambit"],
    ["나이도프", "najdorf"], ["드래곤변형", "dragonvariation"], ["드래곤", "dragon"],
    ["그륀펠트", "grunfeld"], ["그룬펠트", "grunfeld"], ["님조인디언", "nimzoindian"],
    ["네나이트", "fourknights"], ["비엔나", "vienna"], ["세미슬라브", "semislav"],
    ["슬라브", "slav"], ["피르츠", "pirc"], ["피어츠", "pirc"], ["더치", "dutch"],
    ["베노니", "benoni"], ["카탈란", "catalan"], ["레티", "reti"],
    ["갬빗", "gambit"], ["디펜스", "defense"], ["게임", "game"], ["오프닝", "opening"],
    ["변형", "variation"], ["거절형", "declined"], ["수락형", "accepted"], ["어드밴스", "advance"],
  ];
  for (const [korean, english] of aliases) result = result.replaceAll(korean, english);
  return normalizeSearchText(result);
}

export function matchesOpeningQuery(opening: Opening, query: string): boolean {
  const normalizedName = normalizeSearchText(`${opening.name} ${opening.eco}`);
  return !query || normalizedName.includes(normalizeSearchText(query)) || normalizedName.includes(expandKoreanOpeningQuery(query));
}
