export type TrainingSide = "w" | "b";
export type OpeningStage = "기초" | "초급" | "중급" | "고급" | "전문";
export interface OpeningLine {
  lineId: string;
  title: string;
  moves: string[];
}
export interface Opening {
  openingId: string;
  name: string;
  eco: string;
  stage: OpeningStage;
  lines: OpeningLine[];
}

function line(lineId: string, title: string, moves: string): OpeningLine {
  return { lineId, title, moves: moves.split(" ") };
}
function opening(openingId: string, name: string, eco: string, stage: OpeningStage, ...lines: OpeningLine[]): Opening {
  return { openingId, name, eco, stage, lines };
}

export const catalog: { schemaVersion: 1; openings: Opening[] } = {
  schemaVersion: 1,
  openings: [
    opening("italian-game", "이탈리안 게임", "C50", "초급",
      line("italian-giuoco-piano", "기본 전개", "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3"),
      line("italian-two-knights", "투 나이츠 디펜스", "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5")),
    opening("scotch-game", "스카치 게임", "C45", "초급",
      line("scotch-main-line", "중앙 폰 교환", "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3")),
    opening("queens-gambit", "퀸즈 갬빗", "D30", "초급",
      line("queens-gambit-declined", "거절형 기본 전개", "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3"),
      line("queens-gambit-accepted", "수락형", "d2d4 d7d5 c2c4 d5c4 e2e3 g8f6 f1c4 e7e6")),
    opening("four-knights", "네 나이트 오프닝", "C46", "초급",
      line("four-knights-main", "양쪽 나이트 전개", "e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1b5")),
    opening("vienna-game", "비엔나 게임", "C25", "초급",
      line("vienna-main", "중앙 확장", "e2e4 e7e5 b1c3 g8f6 f2f4 d7d5 f4e5 f6e4")),
    opening("ruy-lopez", "루이 로페즈", "C60", "초급",
      line("ruy-lopez-main", "오픈 루이 로페즈", "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7")),
    opening("london-system", "런던 시스템", "D02", "초급",
      line("london-main", "기본 전개", "d2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 c7c5")),
    opening("scandinavian", "스칸디나비안 디펜스", "B01", "초급",
      line("scandinavian-queen", "퀸 기본 전개", "e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4")),
    opening("french-defense", "프렌치 디펜스", "C00", "중급",
      line("french-advance", "어드밴스 변형", "e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6")),
    opening("caro-kann", "카로-칸 디펜스", "B10", "중급",
      line("caro-classical", "클래시컬 변형", "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4")),
    opening("sicilian-defense", "시실리안 디펜스", "B20", "중급",
      line("sicilian-open", "오픈 시실리안", "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3")),
    opening("kings-indian", "킹즈 인디언 디펜스", "E60", "중급",
      line("kings-indian-classical", "클래시컬 전개", "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3")),
    opening("english-opening", "잉글리시 오프닝", "A10", "중급",
      line("english-reversed-sicilian", "리버스 시실리안", "c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5")),
    opening("nimzo-indian", "님조-인디언 디펜스", "E20", "중급",
      line("nimzo-classical", "클래시컬 변형", "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8")),
    opening("queens-indian", "퀸즈 인디언 디펜스", "E12", "중급",
      line("queens-indian-fianchetto", "피앙케토 전개", "d2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7 f1g2")),
    opening("kings-gambit", "킹즈 갬빗", "C30", "고급",
      line("kings-gambit-accepted", "수락형", "e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 f1c4")),
    opening("grunfeld-defense", "그륀펠드 디펜스", "D70", "고급",
      line("grunfeld-exchange", "교환 변형", "d2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4")),
    opening("sicilian-najdorf", "시실리안 나이도프", "B90", "고급",
      line("najdorf-main", "주요 전개", "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6")),
    opening("semi-slav", "세미-슬라브 디펜스", "D43", "고급",
      line("semi-slav-main", "기본 전개", "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 g1f3 c7c6")),
    opening("catalan-opening", "카탈란 오프닝", "E00", "고급",
      line("catalan-main", "닫힌 카탈란", "d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 f8e7 g1f3")),
    opening("benoni-defense", "모던 베노니", "A60", "전문",
      line("benoni-main", "주요 전개", "d2d4 g8f6 c2c4 c7c5 d4d5 e7e6 b1c3 e6d5 c4d5 d7d6")),
  ],
};
