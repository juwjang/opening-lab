import type { Move, Piece, Square } from "chess.js";
import { ChessGame, type PromotionPiece } from "../chess/game";
import { pieceImage, PromotionPicker } from "./PromotionPicker";
import { catalog, type Opening, type OpeningLine, type TrainingSide } from "../openings/catalog";
import { isStepProgress, progressKey, recordPractice, recordStepResult, statusAt, type LineProgress } from "../progress/progress";
import { getAllGames, getAllOpenings, getAllProgress, getAppData, getProgress, requestPersistentStorage, saveGame, saveGameReview, saveOpening, saveProgress, saveSetting, type SavedGame } from "../storage/db";
import { enhanceSegmented, enhanceSelect } from "../ui/themedSelect";
import { iconButton, ICONS } from "../ui/icons";
import { attachListPanel, type ListPanel, type PanelItem } from "../ui/listPanel";
import { REPO_URL } from "../config";
import { EngineClient } from "../engine/EngineClient";
import { chooseCandidate, difficulties } from "../engine/difficulty";
import { exportBackup, importBackup, isUserOpening, restoreLatestSnapshot } from "../backup/backup";
import { classifyMove, terminalScore, type Score } from "../analysis/classifyMove";
import { moveBadge } from "../review/evaluationBadges";
import { BOOK_INFO, CLASS_INFO, evaluationInfos } from "../review/reviewLabels";
import { cacheEvaluation, getCachedEvaluation } from "../analysis/evaluationCache";
import type { EngineLine, SearchOptions, SearchResult } from "../engine/EngineClient";
import { openingFromPgn } from "../pgn/openingFromPgn";
import { prepareImportedGame } from "../pgn/gameImport";
import { buildReviewQueue } from "../progress/ReviewQueue";
import { reviewContextText, reviewReason } from "../progress/reviewContext";
import { matchesOpeningQuery, sortOpenings, type OpeningSort } from "../openings/ranking";
import { findNextOpeningLine, type OpeningContinuation } from "../openings/continuation";
import { rewindTraining } from "../training/rewind";
import { buildTree, familyKeyOf, familyLines, groupFamilies, nodeAt, type Catalogs, type TreeNode } from "../lessons/tree";
import { explainMove, PLAN_PLIES, planText, whyMove, type MovePlan } from "../lessons/whyMove";
import { buildCourse, findStep, judgeLessonMove, keepReviewRecord, lessonReviewCounts, lessonVerdictCopy, type Course } from "../lessons/course";
import { analyzeGame, ReviewCancelled } from "../review/analyzeGame";
import { buildBookSet } from "../openings/bookMoves";
import { usableReview } from "../review/validate";
import { replayPgn } from "../review/replay";
import { ReviewView } from "../review/reviewView";
import { markColor, toggleMark, type UserMark } from "./userMarks";
import { DRILLS, DRILL_GROUPS, drillById, effectiveMaxMoves } from "../endgames/drills";
import { endgameDrillId, endgameLast, endgameOpeningId, isEndgameProgress, keepEndgameRecord } from "../endgames/progress";
import { judgeDrill, userMovesPlayed } from "../endgames/judge";
import { renderDrillList, type DrillListItem } from "../endgames/endgameView";
import { derivePuzzles, type Puzzle } from "../puzzles/derive";
import { isPuzzleProgress, keepPuzzleRecord, puzzleIdOf, puzzleLast, puzzleOpeningId } from "../puzzles/progress";
import { judgePuzzleMove } from "../puzzles/judge";
import { renderPuzzleList, type PuzzleListItem } from "../puzzles/puzzleView";
import { BAND_LABELS, filterPack, loadPack, nextUnsolved, packSolvedIds, sanOf, THEME_LABELS, type PackPuzzle } from "../puzzles/pack";
import { PACK_THEMES, type PackBand, type PackTheme } from "../puzzles/packBuild";
import { expectedAt, isLastStep, judgePackMove, opponentReplyAfter } from "../puzzles/packSolve";
import { capturedPieces } from "./captured";
import { checkmateInfo } from "./checkmate";
import { illegalReason } from "./illegalReason";
import { markCheckmate } from "./mateMarks";
import "./board.css";

const MATE_PILL_MS = 2000;

const files = "abcdefgh".split("");
const ranks = [8, 7, 6, 5, 4, 3, 2, 1];

interface PieceMotion {
  to: Square;
  sourceRect: DOMRect | null;
  rookMove: { from: Square; to: Square } | null;
  rookSourceRect: DOMRect | null;
}

interface OpponentPlayback {
  motions: PieceMotion[];
}

type BoardCue = { kind: "wrong" | "correct" | "hint" | "refutation" | "alternative" | "good" | "plan" | "pin"; from: Square; to: Square };
type CoachState = "info" | "wrong" | "correct" | "hint" | "alternative" | "good";
interface LessonState { familyKey: string; course: Course; root: TreeNode; lessonIndex: number; stepIndex: number; mistake: boolean; review: boolean }

/** White counter-clockwise arrow; drawn on a grey circle for the good-move ("try again") cue. */
const RETRY_ICON = '<svg viewBox="0 0 24 24" focusable="false"><path d="M6.5 12a5.5 5.5 0 1 0 1.8-4.1" /><path d="M7.9 4.6 8.3 7.9 11.6 7.5" /></svg>';
const BOOK_ICON = '<svg viewBox="0 0 24 24" focusable="false"><path d="M4 6.5c2.7-1.2 5.3-1.2 8 .8 2.7-2 5.3-2 8-.8v11c-2.7-1.2-5.3-1.2-8 .8-2.7-2-5.3-2-8-.8Z" /><path d="M12 7.3v11" /></svg>';
const CHECKING_TITLE = "수를 확인하고 있어요…";
const LESSON_BOOKMARK = "opening-lab:lesson";
const WHAT_IF_COPY = "양쪽 말을 마음대로 둬 보세요.\n버튼을 다시 누르면 돌아가요.";
type CoachSnapshot = { hidden: boolean; state: string; html: string };
const MARKER_ICONS: Partial<Record<BoardCue["kind"], string>> = {
  wrong: '<svg viewBox="0 0 24 24" focusable="false"><path d="M7 7 17 17M17 7 7 17" /></svg>',
  correct: '<svg viewBox="0 0 24 24" focusable="false"><path d="m5.5 12.5 4.2 4.2L18.5 7.8" /></svg>',
  alternative: BOOK_ICON,
  good: RETRY_ICON,
};

function pieceName(piece: Piece | null): string {
  if (!piece) return "빈 칸";
  const colors = piece.color === "w" ? "백" : "흑";
  const names: Record<Piece["type"], string> = {
    p: "폰",
    n: "나이트",
    b: "비숍",
    r: "룩",
    q: "퀸",
    k: "킹",
  };
  return `${colors} ${names[piece.type]}`;
}

function openingLesson(opening: Opening, side: TrainingSide): string {
  const name = `${opening.name} ${opening.openingId}`.toLocaleLowerCase("ko");
  if (/sicilian|시실리안|시실리/.test(name)) {
    return side === "w"
      ? "백은 e4로 중앙을 잡고 흑의 c5 반격에 대응합니다. 이 라인에서는 중앙 전개와 d4 교환 뒤 기물 배치를 익혀요."
      : "흑은 c5로 d4 중앙 칸을 비대칭적으로 압박합니다. 백의 중앙이 커지기 전에 기물을 전개하고 반격하는 것이 핵심이에요.";
  }
  if (/italian|이탈리안/.test(name)) return "빠르게 나이트와 비숍을 전개하고, 비숍을 c4에 두어 f7 약점을 압박하는 오프닝이에요.";
  if (/ruy.?lopez|루이로페즈/.test(name)) return "백은 비숍으로 c6 나이트를 압박해 e5 중앙 폰을 간접적으로 공격합니다. 중앙과 킹 안전을 함께 준비해요.";
  if (/queen.?s gambit|queensgambit|퀸즈 갬빗|퀸즈갬빗/.test(name)) return "백은 c4 폰으로 d5 중앙 폰을 압박합니다. 폰을 지키는 것과 기물 전개 중 무엇이 더 중요한지 익혀요.";
  if (/london|런던/.test(name)) return "폰을 d4와 e3에 두고 비숍을 f4로 전개하는 안정적인 시스템이에요. 나이트 전개와 캐슬링을 차례로 준비합니다.";
  if (/french|프렌치/.test(name)) return "흑은 e6와 d5로 중앙에 도전합니다. 폰 사슬이 닫힌 뒤 어느 쪽에서 반격할지 살펴봐요.";
  if (/caro.?kann|카로.?칸/.test(name)) return "흑은 c6로 d5를 준비하고 단단한 폰 구조를 만듭니다. 중앙을 지키면서 비숍을 능동적으로 전개하는 것이 핵심이에요.";
  if (/scandinavian|스칸디나비안/.test(name)) return "흑은 d5로 백의 e4 폰을 바로 공격합니다. 초반 퀸 교환 가능성과 빠른 기물 전개를 익혀요.";
  if (/king.?s indian|킹즈 인디언|킹즈인디언/.test(name)) return "흑은 킹사이드 피앙케토를 준비한 뒤 중앙을 반격합니다. 백의 넓은 중앙에 어떻게 대응하는지 배워요.";
  if (/scotch|스카치/.test(name)) return "백은 d4로 중앙을 열어 빠른 기물 전개를 노립니다. 교환 뒤 열린 파일과 전술 기회를 살펴봐요.";
  if (/english|잉글리시/.test(name)) return "백은 c4로 중앙을 간접 통제하며 유연하게 전개합니다. 상대의 중앙 폰 배치에 따라 계획을 바꾸는 연습이에요.";
  if (/nimzo|님조/.test(name)) return "흑은 비숍으로 c3 나이트를 압박해 백의 중앙 폰 구조를 바꾸려 합니다. 핀과 중앙 통제를 함께 살펴봐요.";
  return "중앙을 통제하고 나이트와 비숍을 전개한 뒤 킹을 안전하게 두는 것이 기본 목표예요. 매 수마다 상대의 위협과 내 기물의 다음 자리를 확인해요.";
}

/** `future` holds the moves that follow `uci`; `reason` is the whole explanation as text, `lead` the part before the plan. */
function explainOpeningMove(opening: Opening, fen: string, uci: string, future: string[] = []): { move: string; reason: string; san: string; lead: string; plan: MovePlan | null } {
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const position = new ChessGame(fen);
  const played = position.move(from, to, uci[4] as PromotionPiece | undefined);
  const move = played ? `${played.san} (${from} → ${to})` : `${from} → ${to}`;
  const name = `${opening.name} ${opening.openingId}`.toLocaleLowerCase("ko");
  // Opening-specific theme sentences; when one exists it is the reason (it replaces the concrete whyMove facts).
  let named: string | null = null;
  if (/sicilian|시실리안|시실리/.test(name) && uci === "c7c5") named = "시실리안 특유의 비대칭 반격을 시작해요.";
  else if (/sicilian|시실리안|시실리/.test(name) && uci === "e2e4") named = "흑에게 c5 반격을 허용하는 시실리안의 출발점이에요.";
  else if (/queen.?s gambit|queensgambit|퀸즈 갬빗|퀸즈갬빗/.test(name) && uci === "c2c4") named = "퀸즈 갬빗의 시작이에요.";
  else if (/london|런던/.test(name) && uci === "c1f4") named = "비숍을 폰 사슬 밖으로 꺼내는 런던 시스템의 핵심이에요.";
  else if (/ruy.?lopez|루이로페즈/.test(name) && uci === "f1b5") named = "e5 폰의 수비를 흔드는 루이로페즈의 핵심이에요.";
  const { reason: why, plan } = explainMove(fen, uci, future);
  const lead = named ?? why ?? ""; // the opening theme beats the move facts; nothing concrete means no sentence at all
  const reason = [lead, plan ? planText(plan) : ""].filter(Boolean).join(" ");
  return { move, reason, san: played?.san ?? move, lead, plan };
}

export class Board {
  private availableOpenings = [...catalog.openings];
  private game = new ChessGame();
  private boardOrientation: TrainingSide = "w";
  private picker = new PromotionPicker();
  private selected: Square | null = null;
  private legalTargets = new Set<Square>();
  private boardCue: BoardCue[] = [];
  /** Square whose piece is being carried: its image is hidden while the copy follows the pointer. */
  private dragging: Square | null = null;
  /** True while a drag-and-drop move is applied: the user already carried the piece, so no slide animation. */
  private droppedByDrag = false;
  private userMarks: UserMark[] = [];
  private userMarksFen = "";
  private markStart: Square | null = null;
  private boardElement!: HTMLDivElement;
  private statusElement!: HTMLDivElement;
  private movesElement!: HTMLOListElement;
  private pendingPromotion: { from: Square; to: Square; color: "w" | "b" } | null = null;
  private training: { openingId: string; line: OpeningLine; side: TrainingSide; index: number; floor?: number; offLine: boolean; offLineFen?: string; offLineReplyPlayed?: boolean; usedHint: boolean; lesson?: LessonState } | null = null;
  private opponentMoveTimer: number | null = null;
  private mateShownFen: string | null = null;
  /** Per-square markup of the last full/patched render; renderPosition only touches squares whose markup changed. */
  private cellHtml: string[] = [];
  private cellKey = "";
  private movesHtml = "";
  private capturedKey = "";
  private reasonsKey = "";
  /** Engine continuation per line end (key: the known moves), for the plans of a line's last moves. */
  private planLines = new Map<string, string[]>();
  private planPending = new Set<string>();
  private mateUntil = 0;
  private mateTimer: number | null = null;
  private opponentMoveGeneration = 0;
  private persistenceRequested = false;
  private aiHint: { fen: string; uci: string } | null = null;
  private ai: { side: TrainingSide; difficulty: string; thinking: boolean; openingId: string; lineId: string; startPly: number; gameId: string; drill?: { id: string; usedHelp: boolean; finished: boolean } } | null = null;
  /** The latest unfinished AI game, offered as "이어 두기" in the AI dialog. */
  private resumable: SavedGame | null = null;
  private puzzle: { puzzle: Puzzle; attempts: number; usedHelp: boolean; finished: boolean; pendingWrong: boolean; replyPlayed?: boolean; evaluating: boolean; pack?: { puzzle: PackPuzzle; step: number; wrong: number } } | null = null;
  private packList: PackPuzzle[] = [];
  private packSelection: { theme?: PackTheme; band?: PackBand } = {};
  private puzzleList: Puzzle[] = [];
  private puzzleOwners: ReadonlyMap<string, "w" | "b"> = new Map();
  private botEngine: EngineClient | null = null;
  private analysisEngine: EngineClient | null = null;
  private reviewView: ReviewView | null = null;
  private reviewRun = 0;
  private gameGeneration = 0;
  private analysisGeneration = 0;
  private warmedFen = "";
  /** The engine's verdict on my last move, drawn in the corner of the square it landed on. */
  private moveVerdict: { square: Square; color: "w" | "b"; html: string; label: string; bad: boolean; generation: number } | null = null;
  private pendingAnalysis: { beforeFen: string; move: string; previousFen?: string; book: boolean } | null = null;
  private completedTraining: NonNullable<Board["training"]> | null = null;
  private nextOpeningLine: OpeningContinuation | null = null;
  private catalogs: Catalogs = { curated: catalog.openings, lichess: [], saved: [] };
  private courses = new Map<string, { familyKey: string; root: TreeNode; course: Course }>();
  private families = groupFamilies(this.availableOpenings, this.catalogs);
  private reviewSession: { total: number; done: number } | null = null;
  /** Bumped when a review starts or is abandoned, so a pending beginNextReview read drops its result. */
  private reviewGeneration = 0;
  private practiceMode: "lesson" | "line" = "line";
  private lessonPanel: ListPanel | null = null;
  private lessonEntries: { familyKey: string; index: number; item: PanelItem }[] = [];
  /** The training whose move is being judged; input is locked only while it is still the current training. */
  private judging: NonNullable<Board["training"]> | null = null;
  /** "만약에": free play for both sides from the current position. Leaving undoes back to `ply` and hands the board back to `training`. */
  private whatIf: { ply: number; training: Board["training"]; cue: BoardCue[]; coach: CoachSnapshot; verdict: Board["moveVerdict"]; loss: string; line: string[]; timer: number | null } | null = null;
  /** The coach message an illegal-move explanation covered; it comes back with the next board click. */
  private coachBeforeIllegal: CoachSnapshot | null = null;

  constructor(private readonly root: HTMLElement) {
    this.renderFrame();
    this.renderPosition();
  }

  private renderFrame(): void {
    this.root.innerHTML = `
      <main class="app-shell">
        <header class="app-header">
          <a class="brand-lockup" href="./" title="새로고침"><span class="brand-mark">♞</span><div><p class="eyebrow">OPENING LAB</p><h1>오프닝 연습</h1></div></a>
        </header>
        <section class="practice-layout" aria-label="체스 연습판">
          <nav class="left-menu" aria-label="보조 메뉴">
            <button type="button" class="menu-entry" data-dialog="review-dialog" aria-label="오늘 복습"><span class="menu-icon">${ICONS.calendar}</span><span class="menu-label">오늘 복습</span></button>
            <button type="button" class="menu-entry" data-dialog="analysis-dialog" aria-label="분석"><span class="menu-icon">${ICONS.chart}</span><span class="menu-label">분석</span></button>
            <button type="button" class="menu-entry" data-dialog="endgame-dialog" aria-label="엔드게임"><span class="menu-icon">${ICONS.king}</span><span class="menu-label">엔드게임</span></button>
            <button type="button" class="menu-entry" data-dialog="puzzle-dialog" aria-label="퍼즐"><span class="menu-icon">${ICONS.puzzle}</span><span class="menu-label">퍼즐</span></button>
            <button type="button" class="menu-entry" data-dialog="ai-dialog" aria-label="AI와 대국"><span class="menu-icon">${ICONS.robot}</span><span class="menu-label">AI와 대국</span></button>
            <button type="button" class="menu-entry" data-dialog="backup-dialog" aria-label="전체 데이터 백업"><span class="menu-icon">${ICONS.save}</span><span class="menu-label">전체 데이터 백업</span></button>
            <button type="button" class="menu-entry" data-dialog="about-dialog" aria-label="정보 · 라이선스"><span class="menu-icon">${ICONS.info}</span><span class="menu-label">정보 · 라이선스</span></button>
          </nav>
          <div class="training-column">
            <section class="panel-card review-context" role="status" hidden><p class="review-context-head"></p><p class="review-context-title"></p><p class="review-context-meta"></p><p class="review-context-reason"></p></section>
            <section class="panel-card training-card opening-practice-card">
              <div class="opening-practice-header"><h2>오프닝 수순 연습</h2><p class="progress-summary">진도를 불러오는 중…</p></div>
              <div class="practice-toggles"><div class="mode-toggle" role="group" aria-label="연습 방식"><button type="button" data-mode="lesson" aria-pressed="false">레슨</button><button type="button" data-mode="line" aria-pressed="true">수순 연습</button></div><select id="side-select" aria-label="연습할 색"><option value="w">백</option><option value="b">흑</option></select></div>
              <div class="opening-practice-controls">
                <div class="practice-field"><span class="field-label" id="opening-field-label">오프닝</span><button type="button" class="themed-select-button opening-picker" aria-haspopup="dialog" aria-labelledby="opening-field-label opening-picker-text"><span class="opening-picker-text" id="opening-picker-text"><strong class="opening-picker-name"></strong><span class="opening-picker-meta"></span></span><span class="themed-select-caret" aria-hidden="true"></span></button><select id="opening-select" class="themed-select-native" data-themed tabindex="-1" aria-hidden="true"></select></div>
                <div class="practice-field line-field"><label for="line-select">연습 라인</label><select id="line-select"></select></div>
                <div class="practice-field lesson-field" hidden><span class="field-label" id="lesson-field-label">레슨</span><button type="button" class="themed-select-button lesson-picker" id="lesson-picker" aria-labelledby="lesson-field-label lesson-picker" hidden><span class="lesson-picker-name">레슨 목록</span> <span class="lesson-picker-summary"></span><span class="themed-select-caret" aria-hidden="true"></span></button><p class="lesson-empty" hidden>이 오프닝에는 연습할 레슨 단계가 없습니다.</p></div>
              </div>
              <div class="opening-practice-actions"><p class="storage-message" role="status"></p><button type="button" class="primary-button start-training">수순 연습 시작</button><div class="training-actions" hidden>${iconButton("secondary-button retry-line", "retry", "내 차례로 되돌리기")}<button type="button" class="text-button restart-lesson" hidden>레슨 처음부터 다시</button></div><div class="completion-actions" hidden><p class="completion-status" role="status"></p><div class="lesson-completion" hidden><progress class="lesson-progress" max="1" value="0"></progress><button type="button" class="secondary-button next-lesson-step"></button><button type="button" class="text-button restart-lesson">레슨 처음부터 다시</button></div><button type="button" class="secondary-button next-opening-line" hidden></button><button type="button" class="text-button repeat-completed-line">완료한 수순 다시 연습</button></div></div>
            </section>
            <section class="panel-card opening-lesson-panel"><p class="eyebrow">이번 오프닝의 핵심</p><p class="opening-lesson">오프닝을 고르면 핵심 아이디어를 알려드려요.</p></section>
          </div>
          <div class="board-column">
            <div class="board-frame"><div class="captured captured-top" role="img"></div><div class="rank-labels" aria-hidden="true"></div><div class="chess-board" role="grid" aria-label="체스판"></div><div class="file-labels" aria-hidden="true"></div>
              <div class="board-footer"><div class="captured captured-bottom" role="img"></div><span class="eval-loss"></span><div class="turn-indicator"><span class="turn-dot"></span><span class="turn-label">백 차례</span></div></div></div>
          </div>
          <aside class="side-panel">
            <section class="panel-card moves-card"><div class="panel-title"><h2>수순</h2><span class="move-count">0수</span></div><ol class="move-list" aria-label="둔 수"></ol><div class="move-actions">${iconButton("secondary-button undo-button", "undo", "한 수 무르기")}${iconButton("secondary-button reset-button", "restart", "처음부터")}${iconButton("secondary-button hint-button", "bulb", "보드 힌트 보기", "disabled")}${iconButton("secondary-button whatif-button", "question", "만약에: 다른 수 둬 보기", 'aria-pressed="false"')}${iconButton("secondary-button whatif-play", "play", "이어지는 수 보기", "hidden")}${iconButton("secondary-button resign-button", "flag", "기권", "hidden")}</div></section>
            <section class="panel-card feedback-card"><div class="feedback-head"><h2>수 평가</h2><div class="feedback-actions"><div class="drill-actions" hidden>${iconButton("secondary-button drill-retry", "retry", "다시 시도")}${iconButton("secondary-button drill-next", "next", "다음 연습")}</div><div class="puzzle-actions" hidden>${iconButton("secondary-button puzzle-reveal", "eye", "정답 보기")}${iconButton("secondary-button puzzle-retry", "retry", "다시 풀기")}${iconButton("secondary-button puzzle-next", "next", "다음 퍼즐")}</div></div></div><div class="coach-feedback review-coach" data-state="info" role="status" aria-live="polite" hidden><span class="coach-icon" aria-hidden="true">♟\uFE0E</span><div class="coach-copy-wrap"><strong class="coach-title">오프닝 연습</strong><p class="coach-copy"></p></div></div><ol class="move-reasons" aria-label="수의 이유" hidden></ol></section>
          </aside>
          <dialog class="feature-dialog review-dialog" aria-label="오늘 복습"><button type="button" class="dialog-close" aria-label="창 닫기">×</button></dialog>
          <dialog class="feature-dialog analysis-dialog" aria-label="분석"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card"><h2>분석</h2><div class="analysis-hub">
            <button type="button" class="secondary-button analysis-choice" data-target="game-review-dialog"><strong>대국 복기</strong><span>저장된 대국과 가져온 PGN을 복기해요</span></button>
            <button type="button" class="secondary-button analysis-choice" data-target="pgn-analysis-dialog"><strong>PGN 대국 분석</strong><span>가져온 PGN을 엔진으로 분석해요</span></button>
            <button type="button" class="secondary-button analysis-choice" data-target="pgn-dialog"><strong>PGN 오프닝 추가</strong><span>PGN을 오프닝 연습 라인으로 저장해요</span></button>
          </div></section></dialog>
          <dialog class="feature-dialog pgn-analysis-dialog" aria-label="PGN 대국 분석"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card"><h2>PGN 대국 분석</h2><button type="button" class="secondary-button pga-pick">PGN 파일 불러오기</button><input type="file" class="pga-file" accept=".pgn,text/plain" hidden /><label for="pga-text">PGN 붙여넣기</label><textarea id="pga-text" class="pga-text" rows="8" spellcheck="false"></textarea><label for="pga-side">내가 둔 색</label><select id="pga-side"><option value="w">백</option><option value="b">흑</option><option value="">선택 안 함</option></select><button type="button" class="primary-button pga-start">분석 시작</button><p class="pga-message" role="status"></p></section></dialog>
          <dialog class="feature-dialog game-review-dialog" aria-label="대국 복기"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card game-review-card"></section></dialog>
          <dialog class="feature-dialog analysis-screen" aria-label="게임 리뷰"></dialog>
          <dialog class="feature-dialog opening-dialog" aria-label="오프닝 선택"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card opening-card"><h2>오프닝 선택</h2><input type="search" id="opening-search" aria-label="오프닝 검색" placeholder="이름 또는 ECO 코드" /><select id="stage-select" aria-label="학습 단계"><option value="all">전체</option><option value="기초">기초</option><option value="초급">초급</option><option value="중급">중급</option><option value="고급">고급</option><option value="전문">전문</option></select><select id="opening-sort" aria-label="정렬 기준"><option value="popularity">대표 오프닝부터</option><option value="recommended">쉬운 단계부터</option><option value="eco">ECO 코드순</option></select><div class="opening-list"></div><p class="opening-results" role="status"></p></section></dialog>
          <dialog class="feature-dialog endgame-dialog" aria-label="엔드게임 연습"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card endgame-card"></section></dialog>
          <dialog class="feature-dialog puzzle-dialog" aria-label="퍼즐"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card puzzle-card"></section></dialog>
          <dialog class="feature-dialog ai-dialog" aria-label="AI와 대국"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card ai-card"><h2>AI와 대국</h2><label for="difficulty-select">난이도</label><select id="difficulty-select">${difficulties.map((level) => `<option value="${level.id}">${level.label}</option>`).join("")}</select><label>내 색</label><select id="ai-side-select" aria-label="내 색"><option value="w">백</option><option value="b">흑</option></select><button type="button" class="primary-button start-ai">AI와 대국 시작</button><button type="button" class="secondary-button resume-ai" hidden></button><p class="ai-message">처음부터 AI와 대국해요. 입문·초급은 추정 난이도예요.</p></section></dialog>
          <dialog class="feature-dialog pgn-dialog" aria-label="PGN 오프닝 추가"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card"><h2>PGN 오프닝 추가</h2><p class="pgn-message">PGN의 메인라인과 변형을 연습 라인으로 저장합니다.</p><button type="button" class="secondary-button import-pgn">PGN 파일 불러오기</button><input type="file" class="pgn-file" accept=".pgn,text/plain" hidden /></section></dialog>
          <dialog class="feature-dialog backup-dialog" aria-label="전체 데이터 백업"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card"><h2>전체 데이터 백업</h2><p class="backup-message">설정, 오프닝, 진도, 대국 기록을 JSON 파일로 보관합니다.</p><div class="backup-actions"><button type="button" class="secondary-button export-backup">내보내기</button><button type="button" class="secondary-button import-backup">가져오기</button><button type="button" class="text-button undo-restore">복원 전으로 되돌리기</button><button type="button" class="text-button export-pgn">현재 기보 PGN 저장</button><input type="file" class="backup-file" accept="application/json,.json" hidden /></div></section></dialog>
          <dialog class="feature-dialog about-dialog" aria-label="정보 · 라이선스"><button type="button" class="dialog-close" aria-label="창 닫기">×</button><section class="panel-card"><h2>정보 · 라이선스</h2><p class="backup-message">Opening Lab은 GPL-3.0 라이선스로 공개된 오픈소스예요. 모든 데이터는 이 브라우저 안에만 저장돼요.</p><p class="backup-message">체스 엔진은 Stockfish(GPL-3.0), 오프닝·퍼즐 데이터는 Lichess(CC0), 규칙 처리는 chess.js(BSD-2-Clause), 글꼴은 Google Fonts의 Gowun Batang(SIL OFL)이에요.</p>${REPO_URL ? `<p class="backup-message"><a class="about-link" href="${REPO_URL}/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noopener noreferrer">전체 고지 사항 보기</a></p>` : ""}</section></dialog>
        </section>
        <div class="board-status" role="status" aria-live="polite"></div>
      </main>`;
    const kingFace = (option: HTMLOptionElement) => `<img class="side-king" src="${pieceImage(option.value as TrainingSide, "k")}" alt="" />`;
    enhanceSegmented(this.root.querySelector<HTMLSelectElement>("#side-select")!, kingFace);
    enhanceSegmented(this.root.querySelector<HTMLSelectElement>("#ai-side-select")!, kingFace);
    enhanceSegmented(this.root.querySelector<HTMLSelectElement>("#stage-select")!);
    this.root.querySelectorAll<HTMLSelectElement>("select").forEach(enhanceSelect);
    this.wireOpeningPicker();
    this.lessonPanel = attachListPanel(this.root.querySelector<HTMLButtonElement>(".lesson-picker")!, () => { const lesson = (this.training ?? this.completedTraining)?.lesson; return this.lessonEntries.map(({ familyKey, index, item }) => ({ ...item, selected: lesson?.familyKey === familyKey && lesson.lessonIndex === index })); }, { maxHeight: 360 });
    this.boardElement = this.root.querySelector<HTMLDivElement>(".chess-board")!;
    this.statusElement = this.root.querySelector<HTMLDivElement>(".board-status")!;
    this.wireUserMarks();
    this.wireBoardInput();
    this.movesElement = this.root.querySelector<HTMLOListElement>(".move-list")!;
    const reviewCard = document.createElement("section");
    reviewCard.className = "panel-card review-card";
    reviewCard.innerHTML = '<h2>오늘 복습</h2><p class="review-summary">복습 대상을 불러오는 중…</p><button type="button" class="secondary-button review-next">다음 복습 시작</button>';
    this.root.querySelector<HTMLDialogElement>(".review-dialog")!.append(reviewCard);
    reviewCard.querySelector<HTMLButtonElement>(".review-next")!.addEventListener("click", () => { void this.beginNextReview(); this.closeFeatureDialogs(); });
    this.root.querySelectorAll<HTMLButtonElement>(".menu-entry").forEach((button) => button.addEventListener("click", () => this.openFeatureDialog(button.dataset.dialog)));
    this.root.querySelectorAll<HTMLButtonElement>(".dialog-close").forEach((button) => button.addEventListener("click", () => button.closest("dialog")?.close()));
    this.root.querySelectorAll<HTMLDialogElement>(".feature-dialog").forEach((dialog) => dialog.addEventListener("click", (event) => { if (event.target === dialog && !dialog.classList.contains("analysis-screen")) dialog.close(); }));
    this.root.querySelector<HTMLDialogElement>(".game-review-dialog")!.addEventListener("close", () => this.stopGameReview());
    this.root.querySelector<HTMLDialogElement>(".analysis-screen")!.addEventListener("close", () => this.closeAnalysisScreen());
    this.root.querySelectorAll<HTMLButtonElement>(".analysis-choice").forEach((button) => button.addEventListener("click", () => { this.closeFeatureDialogs(); this.openFeatureDialog(button.dataset.target); this.focusAnalysisOnClose(`dialog.${button.dataset.target}`); }));
    this.wirePgnAnalysis();
    this.root.querySelector<HTMLSelectElement>("#opening-select")!.addEventListener("change", () => { this.stopLessonStep(); this.refreshLines(); this.updateOpeningLesson(); void this.refreshProgress(); void saveSetting("openingId", this.selectedOpening()?.openingId); });
    this.root.querySelector<HTMLSelectElement>("#stage-select")!.addEventListener("change", () => this.refreshOpeningOptions());
    this.root.querySelector<HTMLSelectElement>("#opening-sort")!.addEventListener("change", () => this.refreshOpeningOptions());
    this.root.querySelector<HTMLInputElement>("#opening-search")!.addEventListener("input", () => this.refreshOpeningOptions());
    this.root.querySelector<HTMLSelectElement>("#line-select")!.addEventListener("change", () => { this.updateOpeningLesson(); void this.refreshProgress(); void saveSetting("lineId", this.root.querySelector<HTMLSelectElement>("#line-select")!.value); });
    this.root.querySelector<HTMLSelectElement>("#side-select")!.addEventListener("change", () => {
      const side = this.root.querySelector<HTMLSelectElement>("#side-select")!.value as TrainingSide;
      this.stopLessonStep();
      this.refreshOpeningOptions(); // lesson counts in the opening list are per colour; this also refreshes the lesson list
      if (!this.training && !this.ai && !this.puzzle) { this.boardOrientation = side; this.renderPosition(); }
      this.updateOpeningLesson(); void this.refreshProgress(); void saveSetting("side", side);
    });
    this.root.querySelector<HTMLSelectElement>("#difficulty-select")!.addEventListener("change", (event) => void saveSetting("difficulty", (event.currentTarget as HTMLSelectElement).value));
    void this.refreshProgress();
    void this.loadSettings().then(() => this.resumeLesson());
    // pagehide covers reload and close; visibilitychange covers a phone killing the tab in the background.
    window.addEventListener("pagehide", () => this.saveLessonBookmark());
    document.addEventListener("visibilitychange", () => this.saveLessonBookmark());
    this.root.querySelector<HTMLButtonElement>(".start-training")!.addEventListener("click", () => this.startTraining());
    this.root.querySelectorAll<HTMLButtonElement>(".mode-toggle button[data-mode]").forEach((button) => button.addEventListener("click", () => {
      const mode = button.dataset.mode === "lesson" ? "lesson" : "line";
      if (mode === this.practiceMode) return;
      this.stopLessonStep();
      this.applyPracticeMode(mode);
      void saveSetting("practiceMode", mode);
    }));
    this.root.querySelector<HTMLButtonElement>(".next-lesson-step")!.addEventListener("click", () => this.continueLesson());
    this.root.querySelectorAll<HTMLButtonElement>(".restart-lesson").forEach((button) => button.addEventListener("click", () => this.restartLesson()));
    this.root.querySelector<HTMLButtonElement>(".next-opening-line")!.addEventListener("click", () => this.continueToNextOpeningLine());
    this.root.querySelector<HTMLButtonElement>(".repeat-completed-line")!.addEventListener("click", () => this.repeatCompletedTraining());
    this.root.querySelector<HTMLButtonElement>(".start-ai")!.addEventListener("click", () => { this.startAI(); this.closeFeatureDialogs(); });
    this.root.querySelector<HTMLButtonElement>(".resume-ai")!.addEventListener("click", () => { if (this.resumable) this.startAI(this.resumable); this.closeFeatureDialogs(); });
    this.root.querySelector<HTMLButtonElement>(".resign-button")!.addEventListener("click", () => this.resignAI());
    this.root.querySelector<HTMLButtonElement>(".export-pgn")!.addEventListener("click", () => this.downloadCurrentPgn());
    const backupMessage = this.root.querySelector<HTMLElement>(".backup-message")!;
    const backupFile = this.root.querySelector<HTMLInputElement>(".backup-file")!;
    const pgnFile = this.root.querySelector<HTMLInputElement>(".pgn-file")!;
    this.root.querySelector<HTMLButtonElement>(".export-backup")!.addEventListener("click", () => {
      void exportBackup().then(() => { backupMessage.textContent = "전체 데이터 백업 파일을 내보냈습니다."; }).catch(() => { backupMessage.textContent = "백업 파일을 만들지 못했습니다."; });
    });
    this.root.querySelector<HTMLButtonElement>(".import-backup")!.addEventListener("click", () => backupFile.click());
    backupFile.addEventListener("change", () => {
      const file = backupFile.files?.[0];
      if (!file) return;
      void file.text().then(importBackup).then(async (count) => { backupMessage.textContent = `${count}개 진도 기록을 병합했습니다. 오프닝·설정·대국도 병합했고 복원 전 스냅샷을 저장했습니다.`; await this.loadSettings(); }).catch((error: unknown) => { backupMessage.textContent = error instanceof Error ? error.message : "백업을 가져오지 못했습니다."; }).finally(() => { backupFile.value = ""; });
    });
    this.root.querySelector<HTMLButtonElement>(".import-pgn")!.addEventListener("click", () => pgnFile.click());
    pgnFile.addEventListener("change", () => {
      const file = pgnFile.files?.[0];
      if (!file) return;
      const message = this.root.querySelector<HTMLElement>(".pgn-message")!;
      void file.text().then(async (text) => {
        const opening = openingFromPgn(text, crypto.randomUUID());
        await saveOpening(opening);
        this.root.querySelector<HTMLSelectElement>("#stage-select")!.value = "all";
        this.root.querySelector<HTMLInputElement>("#opening-search")!.value = "";
        await this.loadOpenings(opening.openingId);
        message.textContent = `${opening.name}: ${opening.lines.length}개 수순을 연습 목록에 추가했습니다.`;
      }).catch((error: unknown) => { message.textContent = error instanceof Error ? error.message : "PGN을 가져오지 못했습니다."; }).finally(() => { pgnFile.value = ""; });
    });
    this.root.querySelector<HTMLButtonElement>(".undo-restore")!.addEventListener("click", () => {
      void restoreLatestSnapshot().then(async (restored) => { backupMessage.textContent = restored ? "복원 전 데이터로 돌아갔습니다." : "되돌릴 스냅샷이 없습니다."; await this.loadSettings(); }).catch(() => { backupMessage.textContent = "스냅샷을 복원하지 못했습니다."; });
    });
    this.root.querySelector<HTMLButtonElement>(".drill-retry")!.addEventListener("click", () => {
      const id = this.ai?.drill?.id;
      if (!id) return;
      const restore = this.keepReviewContext(endgameOpeningId(id));
      this.startDrill(id);
      if (this.ai?.drill?.id === id) restore();
    });
    this.root.querySelector<HTMLButtonElement>(".drill-next")!.addEventListener("click", () => {
      const index = DRILLS.findIndex((item) => item.id === this.ai?.drill?.id);
      if (index >= 0 && DRILLS[index + 1]) this.startDrill(DRILLS[index + 1].id);
    });
    this.root.querySelector<HTMLButtonElement>(".puzzle-reveal")!.addEventListener("click", () => this.revealPuzzle());
    this.root.querySelector<HTMLButtonElement>(".puzzle-retry")!.addEventListener("click", () => {
      if (!this.puzzle) return;
      const id = this.puzzle.puzzle.id;
      const restore = this.keepReviewContext(puzzleOpeningId(id));
      if (this.puzzle.pack) {
        const started = this.startPack(id);
        const after = this.reviewGeneration; // same abandon check as the review path
        void started.then(() => { if (after === this.reviewGeneration && this.puzzle?.pack?.puzzle.id === id) restore(); });
      } else {
        this.startPuzzle(id);
        if (this.puzzle?.puzzle.id === id && !this.puzzle.pack) restore();
      }
    });
    this.root.querySelector<HTMLButtonElement>(".puzzle-next")!.addEventListener("click", () => {
      if (this.puzzle?.pack) { void this.startNextPack(this.puzzle); return; }
      const index = this.puzzleList.findIndex((item) => item.id === this.puzzle?.puzzle.id);
      if (index >= 0 && this.puzzleList[index + 1]) this.startPuzzle(this.puzzleList[index + 1].id);
    });
    this.root.querySelector<HTMLButtonElement>(".hint-button")!.addEventListener("click", () => {
      if (this.puzzle) { this.showPuzzleHint(); return; }
      if (this.ai) { void this.showAIHint(); return; }
      if (!this.training || this.inputLocked || this.whatIf) return;
      this.training.usedHint = true;
      if (this.training.offLine) this.rollbackTrainingMistake();
      const training = this.training;
      if (!training) return;
      const move = training.line.moves[training.index];
      if (move) this.showHint(move);
    });
    this.root.querySelector<HTMLButtonElement>(".retry-line")!.addEventListener("click", () => {
      this.rollbackTrainingMistake();
    });
    this.root.querySelector<HTMLButtonElement>(".undo-button")!.addEventListener("click", () => {
      if (this.puzzle) { this.rollbackPuzzleMove(); return; }
      if (this.inputLocked) return;
      if (this.ai) { this.undoAI(); return; }
      this.stopWhatIfLine();
      this.cancelScheduledOpponentMove(true);
      this.analysisGeneration += 1;
      this.pendingAnalysis = null;
      this.analysisEngine?.stop();
      if (this.whatIf) { this.whatIf.line = []; this.boardCue = []; this.game.undo(); this.showCoachFeedback("info", "만약에", WHAT_IF_COPY); }
      else if (!this.training) this.game.undo();
      else {
        rewindTraining(this.game, this.training);
        if (this.game.turn !== this.training.side) this.scheduleOpeningOpponentResponse();
        this.showTrainingActions(false);
        this.boardCue = [];
        this.trainingMessage("내 차례부터 다시 두세요.");
      }
      this.clearSelection();
      this.renderPosition();
      this.announce("한 수를 무르고 보드를 되돌렸어요.");
    });
    this.root.querySelector<HTMLButtonElement>(".whatif-button")!.addEventListener("click", () => { if (this.whatIf) this.leaveWhatIf(); else this.enterWhatIf(); });
    this.root.querySelector<HTMLButtonElement>(".whatif-play")!.addEventListener("click", () => this.playWhatIfLine(3));
    this.root.querySelector<HTMLButtonElement>(".reset-button")!.addEventListener("click", () => {
      this.endReviewSession();
      this.analysisGeneration += 1;
      this.pendingAnalysis = null;
      this.cancelAI();
      this.training = null;
      this.completedTraining = null;
      this.nextOpeningLine = null;
      this.showCompletionActions(false);
      this.boardCue = [];
      this.showTrainingActions(false);
      this.game.reset(); this.userMarks = [];
      this.clearSelection();
      this.renderPosition();
      this.announce("처음 배치로 돌아왔어요.");
    });
  }

  private wireOpeningPicker(): void {
    const select = this.root.querySelector<HTMLSelectElement>("#opening-select")!;
    const search = this.root.querySelector<HTMLInputElement>("#opening-search")!;
    const list = this.root.querySelector<HTMLElement>(".opening-list")!;
    const pick = (row: HTMLElement | null | undefined) => {
      const id = row?.dataset.id;
      if (!id) return;
      this.closeFeatureDialogs();
      if (row.getAttribute("aria-pressed") === "true") return; // already chosen: this opening, or in lesson mode its family
      select.value = id;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    };
    this.root.querySelector<HTMLButtonElement>(".opening-picker")!.addEventListener("click", () => {
      this.openFeatureDialog("opening-dialog");
      list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "center" });
      if (matchMedia("(hover:hover)").matches) search.focus(); // a phone would cover the list with its keyboard
    });
    list.addEventListener("click", (event) => pick((event.target as Element).closest<HTMLElement>(".opening-option")));
    search.addEventListener("keydown", (event) => { if (event.key === "Enter") pick(list.querySelector<HTMLElement>(".opening-option")); });
    // ↑↓ walks from the search box through the list and back.
    this.root.querySelector<HTMLElement>(".opening-card")!.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const options = [...list.querySelectorAll<HTMLElement>(".opening-option")];
      const at = options.indexOf(event.target as HTMLElement);
      if (at < 0 && event.target !== search) return;
      event.preventDefault();
      (options[at + (event.key === "ArrowDown" ? 1 : -1)] ?? (event.key === "ArrowUp" ? search : null))?.focus();
    });
  }

  private openFeatureDialog(dialogClass: string | undefined): void {
    if (!dialogClass) return;
    const dialog = this.root.querySelector<HTMLDialogElement>(`dialog.${dialogClass}`);
    if (dialog && !dialog.open) dialog.showModal();
    if (dialogClass === "pgn-analysis-dialog") this.resetPgnAnalysis();
    if (dialogClass === "game-review-dialog") void this.openGameReview();
    if (dialogClass === "endgame-dialog") void this.openEndgames();
    if (dialogClass === "puzzle-dialog") void this.openPuzzles();
    if (dialogClass === "ai-dialog") void this.refreshResumable();
  }

  private async refreshResumable(): Promise<void> {
    const button = this.root.querySelector<HTMLButtonElement>(".resume-ai")!;
    button.hidden = true;
    // Only AI games record a difficulty; the game on the board is already being played.
    const game = (await getAllGames().catch(() => [])).find((g) => g.result === "*" && g.side && g.difficulty && g.id !== this.ai?.gameId);
    const plies = game && replayPgn(game.pgn)?.moves.length;
    this.resumable = plies ? game : null;
    if (!game || !plies) return;
    const level = difficulties.find((item) => item.id === game.difficulty)?.label ?? "";
    button.textContent = `이어 두기 · ${new Date(game.playedAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })} · ${level ? `${level} · ` : ""}${plies}반수`;
    button.hidden = false;
  }

  private async openPuzzles(): Promise<void> {
    const card = this.root.querySelector<HTMLElement>(".puzzle-card")!;
    const title = document.createElement("h2");
    title.textContent = "퍼즐";
    const list = document.createElement("div");
    list.className = "puzzle-list";
    try {
      this.puzzleList = derivePuzzles(await getAllGames());
      const records = new Map((await this.allProgress()).map((item) => [item.key, item]));
      const items: PuzzleListItem[] = this.puzzleList.map((puzzle) => ({ puzzle, status: statusAt(records.get(progressKey(puzzleOpeningId(puzzle.id), "puzzle", puzzle.side))) }));
      renderPuzzleList(list, items, (id) => { this.closeFeatureDialogs(); this.startPuzzle(id); });
    } catch {
      const message = document.createElement("p");
      message.textContent = "퍼즐을 불러오지 못했습니다.";
      list.replaceChildren(message);
    }
    const mine = document.createElement("h3");
    mine.textContent = "내 대국에서";
    card.replaceChildren(title, this.buildPackSection(), mine, list);
  }

  private buildPackSection(): HTMLElement {
    const section = document.createElement("div");
    section.className = "puzzle-pack";
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = "퍼즐을 불러오는 중…";
    section.append(status);
    void this.fillPackSection(section, status);
    return section;
  }

  private async fillPackSection(section: HTMLElement, status: HTMLElement): Promise<void> {
    let pack: PackPuzzle[];
    try { pack = await loadPack(); } catch { status.textContent = "퍼즐 모음을 불러오지 못했습니다."; return; }
    const solved = packSolvedIds(await this.allProgress());
    const themes = document.createElement("div");
    themes.className = "puzzle-themes";
    const bands = document.createElement("div");
    bands.className = "mode-toggle";
    bands.setAttribute("role", "group");
    bands.setAttribute("aria-label", "난이도");
    const start = document.createElement("button");
    start.type = "button";
    start.className = "primary-button";
    start.textContent = "시작";
    let list: PackPuzzle[] = [];
    const counts: (() => void)[] = [];
    const update = () => {
      list = filterPack(pack, this.packSelection);
      start.disabled = list.length === 0;
      status.textContent = "";
      counts.forEach((run) => run());
    };
    const choice = (parent: HTMLElement, key: "theme" | "band", value: PackTheme | PackBand | undefined, text: string) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.addEventListener("click", () => { this.packSelection = { ...this.packSelection, [key]: value }; update(); });
      counts.push(() => button.setAttribute("aria-pressed", String(this.packSelection[key] === value)));
      parent.append(button);
      return button;
    };
    for (const id of [undefined, ...PACK_THEMES]) {
      const button = choice(themes, "theme", id, id ? THEME_LABELS[id] : "전체");
      button.className = "secondary-button puzzle-theme";
      const count = document.createElement("span");
      count.className = "puzzle-theme-count";
      button.append(count);
      counts.push(() => {
        const inTheme = filterPack(pack, { theme: id, band: this.packSelection.band });
        count.textContent = `${inTheme.filter((p) => solved.has(p.id)).length}/${inTheme.length}`;
      });
    }
    for (const id of [undefined, ...(Object.keys(BAND_LABELS) as PackBand[])]) choice(bands, "band", id, id ? BAND_LABELS[id] : "전체");
    start.addEventListener("click", () => {
      const next = nextUnsolved(list, solved);
      if (!next) { status.textContent = "이 조건의 퍼즐을 모두 풀었어요."; return; }
      this.packList = list;
      this.closeFeatureDialogs();
      void this.startPack(next.id);
    });
    update();
    section.replaceChildren(themes, bands, status, start);
  }

  private packView(pack: PackPuzzle, step: number, fen: string): Puzzle {
    const bestUci = expectedAt(pack.moves, step) ?? "";
    return { id: pack.id, gameId: "lichess", ply: step, fen, side: pack.side, bestUci, bestSan: sanOf(fen, bestUci), playedUci: "", playedSan: "", primary: "Best", loss: 0, playedAt: "" };
  }

  private async startPack(puzzleId: string): Promise<void> {
    this.resetForAIGame();
    const generation = this.gameGeneration;
    let pack = this.packList.find((item) => item.id === puzzleId);
    if (!pack) {
      try { pack = (await loadPack()).find((item) => item.id === puzzleId); } catch { pack = undefined; }
      if (generation !== this.gameGeneration) return;
    }
    if (!pack) { this.showCoachFeedback("wrong", "퍼즐", "퍼즐 데이터에 문제가 있어요."); return; }
    if (!this.game.load(pack.fen)) {
      this.userMarks = [];
      this.renderPosition();
      this.showCoachFeedback("wrong", "퍼즐", "퍼즐 데이터에 문제가 있어요.");
      return;
    }
    this.userMarks = [];
    this.clearSelection();
    this.boardOrientation = pack.side;
    const state = { puzzle: this.packView(pack, 1, pack.fen), attempts: 0, usedHelp: false, finished: false, pendingWrong: false, evaluating: true, pack: { puzzle: pack, step: 1, wrong: 0 } };
    this.puzzle = state;
    this.clearEvaluation();
    this.root.querySelector<HTMLElement>(".opening-lesson")!.textContent = "정답 수순을 찾아보세요.";
    this.renderPosition();
    this.showCoachFeedback("info", "퍼즐", `${THEME_LABELS[pack.theme]} · 레이팅 ${pack.rating}\n상대가 먼저 둬요. 정답 수순을 찾아보세요.`);
    this.showPuzzleActions({ reveal: false, next: false, retry: false });
    this.schedulePackReply(state, 500, () => {
      const played = this.playPackOpponent(state, state.pack.puzzle.moves[0], () => {
        state.puzzle = this.packView(state.pack.puzzle, 1, this.game.fen);
        state.evaluating = false;
      });
      if (played) this.showPuzzleActions({ reveal: true, next: false, retry: false });
    });
  }

  // 팩 상대 수 예약: 세대·상태·끝남 가드를 한곳에서 건다.
  private schedulePackReply(state: NonNullable<Board["puzzle"]>, delayMs: number, action: () => void): void {
    this.cancelScheduledOpponentMove();
    const generation = this.opponentMoveGeneration;
    this.opponentMoveTimer = window.setTimeout(() => {
      this.opponentMoveTimer = null;
      if (generation !== this.opponentMoveGeneration || this.puzzle !== state || state.finished) return;
      action();
    }, delayMs);
  }

  // 팩 퍼즐 데이터의 상대 수를 둔다. beforeRender는 수를 둔 직후, 그리기 전에 상태를 갱신한다. 둘 수 없으면 막고 false.
  private playPackOpponent(state: NonNullable<Board["puzzle"]>, uci: string | undefined, beforeRender: () => void): boolean {
    const from = uci?.slice(0, 2) as Square;
    const to = uci?.slice(2, 4) as Square;
    const promotion = (uci?.slice(4, 5) || undefined) as PromotionPiece | undefined;
    const legal = !!uci && this.game.legalMovesFrom(from).some((move) => move.to === to && (move.promotion ?? "") === (promotion ?? ""));
    const sourceRect = legal ? this.capturePieceRect(from) : null;
    const rookMove = legal ? this.game.castlingRookMove(from, to) : null;
    const rookSourceRect = rookMove ? this.capturePieceRect(rookMove.from) : null;
    if (!legal || !this.game.move(from, to, promotion)) {
      state.finished = true;
      state.evaluating = false;
      this.showCoachFeedback("wrong", "퍼즐", "퍼즐 데이터에 문제가 있어요.");
      this.showPuzzleActions({ reveal: false, next: false, retry: true });
      this.renderPosition();
      return false;
    }
    beforeRender();
    this.renderPosition();
    this.animatePieceMove(to, sourceRect);
    if (rookMove) this.animatePieceMove(rookMove.to, rookSourceRect);
    return true;
  }

  private playPackMove(state: NonNullable<Board["puzzle"]>, from: Square, to: Square, promotion?: PromotionPiece): void {
    const pack = state.pack!;
    const uci = `${from}${to}${promotion ?? ""}`;
    state.attempts += 1;
    if (!this.game.move(from, to, promotion)) { state.attempts -= 1; return; }
    this.boardCue = [];
    this.clearSelection();
    const givesMate = this.game.isGameOver && this.game.outcome.includes("승리");
    const verdict = judgePackMove(expectedAt(pack.puzzle.moves, pack.step) ?? "", uci, givesMate);
    if (verdict === "mate" || (verdict === "correct" && isLastStep(pack.puzzle.moves, pack.step))) { this.finishPack(state, uci); return; }
    if (verdict === "correct") { this.advancePack(state); return; }
    pack.wrong += 1;
    state.pendingWrong = true;
    this.boardCue = [{ kind: "wrong", from, to }];
    this.showCoachFeedback("wrong", "더 좋은 수가 있어요", "보드를 누르면 되돌려요.");
    this.renderPosition();
    this.schedulePuzzleReply(state, this.game.history.at(-1) ?? "");
  }

  // 내 수가 맞았고 마지막이 아니면: 입력을 잠그고 상대 응수를 둔 뒤 다음 단계로.
  private advancePack(state: NonNullable<Board["puzzle"]>): void {
    const pack = state.pack!;
    state.evaluating = true;
    this.renderPosition();
    this.schedulePackReply(state, 400, () => {
      const played = this.playPackOpponent(state, opponentReplyAfter(pack.puzzle.moves, pack.step), () => {
        pack.step += 2;
        state.puzzle = this.packView(pack.puzzle, pack.step, this.game.fen);
        state.evaluating = false;
      });
      if (played) this.showCoachFeedback("correct", "좋아요!", "다음 수를 찾아보세요.");
    });
  }

  private finishPack(state: NonNullable<Board["puzzle"]>, uci: string): void {
    const pack = state.pack!;
    state.finished = true;
    state.evaluating = false;
    const clean = pack.wrong === 0 && !state.usedHelp;
    this.boardCue = [{ kind: "correct", from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square }];
    this.showCoachFeedback("correct", "정답!", `${THEME_LABELS[pack.puzzle.theme]} · 레이팅 ${pack.puzzle.rating}` + (clean ? "" : "\n도움을 받았어요."));
    this.announce("정답!");
    this.showPuzzleActions({ reveal: false, next: false, retry: true });
    this.renderPosition();
    void this.savePuzzleResult(state, clean).then(() => this.showPackNext(state));
  }

  // 저장이 끝난 뒤 푼 집합(읽기 실패 시 빈 집합)으로 다음 퍼즐 버튼을 켠다.
  private async showPackNext(state: NonNullable<Board["puzzle"]>): Promise<void> {
    const next = await this.nextPackPuzzle(state);
    if (this.puzzle === state && next) this.showPuzzleActions({ reveal: false, next: true, retry: true });
  }

  private async nextPackPuzzle(state: NonNullable<Board["puzzle"]>): Promise<PackPuzzle | undefined> {
    let solved = new Set<string>();
    try { solved = packSolvedIds(await this.allProgress()); } catch { /* 읽지 못하면 빈 집합 */ }
    solved.add(state.puzzle.id);
    return nextUnsolved(this.packList, solved, state.puzzle.id);
  }

  private async startNextPack(state: NonNullable<Board["puzzle"]>): Promise<void> {
    const next = await this.nextPackPuzzle(state);
    if (this.puzzle === state && next) void this.startPack(next.id);
  }

  private startPuzzle(puzzleId: string): void {
    const puzzle = this.puzzleList.find((item) => item.id === puzzleId);
    if (!puzzle) return;
    this.resetForAIGame();
    if (!this.game.load(puzzle.fen)) {
      this.userMarks = [];
      this.renderPosition();
      this.showCoachFeedback("wrong", "퍼즐", "퍼즐 국면을 불러오지 못했어요.");
      return;
    }
    this.userMarks = [];
    this.clearSelection();
    this.boardOrientation = puzzle.side;
    this.puzzle = { puzzle, attempts: 0, usedHelp: false, finished: false, pendingWrong: false, evaluating: false };
    this.clearEvaluation();
    this.root.querySelector<HTMLElement>(".opening-lesson")!.textContent = "더 나은 수를 찾아보세요.";
    this.renderPosition();
    this.showCoachFeedback("info", "퍼즐", `더 나은 수를 찾아보세요.\n실제 대국에서는 ${puzzle.playedSan}(${puzzle.primary})를 뒀어요.`);
    this.showPuzzleActions({ reveal: true, next: false, retry: false });
  }

  private async openEndgames(): Promise<void> {
    const card = this.root.querySelector<HTMLElement>(".endgame-card")!;
    const records = new Map((await this.allProgress()).map((item) => [item.key, item]));
    const items: DrillListItem[] = DRILLS.map((drill) => ({ drill, status: statusAt(records.get(progressKey(endgameOpeningId(drill.id), "drill", drill.side))) }));
    const title = document.createElement("h2");
    title.textContent = "엔드게임 연습";
    const list = document.createElement("div");
    list.className = "endgame-list";
    renderDrillList(list, items, (id) => { this.closeFeatureDialogs(); this.startDrill(id); });
    card.replaceChildren(title, list);
  }

  private startDrill(drillId: string): void {
    const drill = drillById(drillId);
    if (!drill) return;
    this.resetForAIGame();
    if (!this.game.load(drill.fen)) {
      this.userMarks = [];
      this.renderPosition();
      this.showCoachFeedback("wrong", "엔드게임 연습", "연습 국면을 불러오지 못했어요.");
      return;
    }
    this.userMarks = [];
    this.clearSelection();
    this.boardOrientation = drill.side;
    this.ai = { side: drill.side, difficulty: "3190", thinking: false, openingId: endgameOpeningId(drill.id), lineId: "drill", startPly: 0, gameId: "", drill: { id: drill.id, usedHelp: false, finished: false } };
    this.botEngine ??= new EngineClient();
    this.analysisEngine ??= new EngineClient();
    this.clearEvaluation();
    this.root.querySelector<HTMLElement>(".opening-lesson")!.textContent = drill.idea;
    this.renderPosition();
    const max = effectiveMaxMoves(drill);
    const lines = [`${DRILL_GROUPS[drill.group]} · 목표: ${drill.goal === "win" ? "승리" : "무승부"}`, drill.idea];
    if (drill.goal === "win" && max !== undefined) lines.push(`내 수 ${max}번 안에 체크메이트하세요.`);
    this.showCoachFeedback("info", "엔드게임 연습", lines.join("\n"));
    if (this.game.turn !== drill.side) void this.playAI();
  }

  private resetPgnAnalysis(): void {
    const q = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
    q<HTMLTextAreaElement>(".pga-text").value = "";
    q<HTMLSelectElement>("#pga-side").value = "w";
    q(".pga-message").textContent = "";
    q<HTMLButtonElement>(".pga-start").disabled = false;
  }

  private wirePgnAnalysis(): void {
    const q = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
    const text = q<HTMLTextAreaElement>(".pga-text");
    const message = q(".pga-message");
    const start = q<HTMLButtonElement>(".pga-start");
    const file = q<HTMLInputElement>(".pga-file");
    const dialog = q<HTMLDialogElement>(".pgn-analysis-dialog");
    dialog.addEventListener("close", () => this.resetPgnAnalysis());
    q(".pga-pick").addEventListener("click", () => file.click());
    file.addEventListener("change", () => {
      const picked = file.files?.[0];
      file.value = "";
      if (!picked) return;
      if (picked.size > 1_000_000) { message.textContent = "파일이 너무 커요. 1MB 이하의 PGN만 불러올 수 있어요."; return; }
      picked.text().then((content) => { text.value = content; message.textContent = ""; }).catch(() => { message.textContent = "파일을 읽지 못했어요."; });
    });
    start.addEventListener("click", () => {
      if (start.disabled) return;
      const side = q<HTMLSelectElement>("#pga-side").value as "w" | "b" | "";
      if (this.ai && !this.game.isGameOver) { message.textContent = "진행 중인 대국을 끝낸 뒤 분석할 수 있어요."; return; }
      const prepared = prepareImportedGame(text.value, side || undefined);
      if (!prepared.ok) { message.textContent = prepared.error.length > 200 ? `${prepared.error.slice(0, 200)}…` : prepared.error; return; } // the parser echoes bad input
      const { game } = prepared;
      start.disabled = true;
      message.textContent = "";
      const id = crypto.randomUUID();
      void saveGame({ id, playedAt: new Date().toISOString(), pgn: game.pgn, result: game.result, side: game.side, startPly: 0 }).then(async () => {
        if (!dialog.open) return; // closed during the save: the game stays in the list, unanalysed
        dialog.close();
        const review = this.root.querySelector<HTMLDialogElement>(".game-review-dialog")!;
        review.showModal();
        this.focusAnalysisOnClose(".game-review-dialog");
        try {
          await this.openGameReview();
          if (!review.open) return; // closing bumps reviewRun; don't start analysis
          await this.openReviewGame(id, game.firstOnly ? "첫 번째 대국만 분석해요." : undefined);
        } catch {
          this.reviewView?.showNotice("대국을 불러오지 못했어요. 닫았다가 다시 열어 주세요.");
        }
      }, () => { message.textContent = "대국을 저장하지 못했어요."; start.disabled = false; });
    });
  }

  private async openGameReview(): Promise<void> {
    this.reviewRun += 1;
    this.reviewView?.dispose();
    const view = new ReviewView(this.root.querySelector<HTMLElement>(".game-review-card")!, this.root.querySelector<HTMLElement>(".analysis-screen")!, {
      onOpen: (id) => void this.openReviewGame(id),
      onCancel: () => { this.stopGameReview(); void this.showReviewList(view); },
      onRetry: (id) => void this.openReviewGame(id),
      onBack: () => void this.showReviewList(view),
      onScreen: (open) => {
        const screen = this.root.querySelector<HTMLDialogElement>(".analysis-screen")!;
        if (!open) { screen.close(); return; }
        this.closeFeatureDialogs();
        if (!screen.open) screen.showModal();
      }
    });
    this.reviewView = view;
    await this.showReviewList(view);
  }

  // Back button and Esc both end up here: reset the view, then show the review list again.
  private closeAnalysisScreen(): void {
    const view = this.reviewView;
    if (!view) return;
    view.closeScreen();
    const dialog = this.root.querySelector<HTMLDialogElement>(".game-review-dialog")!;
    view.showNotice(""); // repaint the list before it shows, so no stale "분석 중" flashes
    if (!dialog.open) { this.focusAnalysisOnClose(".game-review-dialog"); dialog.showModal(); }
    void this.showReviewList(view);
  }

  private async showReviewList(view: ReviewView): Promise<void> {
    const games = await getAllGames();
    if (view === this.reviewView) view.showList(games);
  }

  private focusAnalysisOnClose(selector: string): void {
    this.root.querySelector<HTMLDialogElement>(selector)?.addEventListener("close", () => this.root.querySelector<HTMLButtonElement>('.menu-entry[data-dialog="analysis-dialog"]')?.focus(), { once: true });
  }

  private async openReviewGame(gameId: string, importNote?: string): Promise<void> {
    const view = this.reviewView;
    if (!view) return;
    const run = this.reviewRun; // closing the dialog during the await bumps this
    const game = (await getAllGames()).find((g) => g.id === gameId);
    if (view !== this.reviewView || run !== this.reviewRun || !game) return;
    const stored = usableReview(game);
    if (stored) { view.showReview(game, stored, importNote); return; }
    if (this.ai && !this.game.isGameOver) { view.showNotice("대국을 끝낸 뒤 분석할 수 있습니다."); return; }
    this.reviewRun += 1;
    const analysisRun = this.reviewRun;
    view.showAnalyzing(game, 0, 0);
    try {
      const engine = (this.analysisEngine ??= new EngineClient());
      const book = await this.loadBookSet();
      const review = await analyzeGame(game.pgn, {
        book,
        startPly: game.startPly ?? 0,
        search: (fen, options) => engine.search(fen, options),
        onProgress: (done, total) => { if (analysisRun === this.reviewRun) view.showAnalyzing(game, done, total); },
        isCancelled: () => analysisRun !== this.reviewRun
      });
      if (analysisRun !== this.reviewRun) return;
      const saved = await saveGameReview(game.id, review).catch(() => false);
      if (analysisRun !== this.reviewRun) return;
      view.showReview(game, review, [importNote, saved ? "" : "분석 결과를 저장하지 못했습니다."].filter(Boolean).join(" ") || undefined);
    } catch (error) {
      if (error instanceof ReviewCancelled || analysisRun !== this.reviewRun) return;
      view.showError(game, [importNote, error instanceof Error ? error.message : "분석에 실패했습니다."].filter(Boolean).join(" "));
    }
  }

  private async loadBookSet(): Promise<Set<string> | undefined> {
    try {
      const { loadLichessCatalog, mergeOpeningCatalog } = await import("../openings/lichessCatalog");
      return buildBookSet(mergeOpeningCatalog(catalog.openings, await loadLichessCatalog()));
    } catch { return undefined; }
  }

  // Bumping the counter is the cancel signal; the engine itself is never stopped here.
  private stopGameReview(): void {
    this.reviewRun += 1;
  }

  private closeFeatureDialogs(): void {
    this.root.querySelectorAll<HTMLDialogElement>(".feature-dialog[open]").forEach((dialog) => dialog.close());
  }

  /** Red/green king squares + corner badges for the displayed checkmate; pills show once per FEN for ~2s. */
  private renderCheckmateEffect(shownFiles: readonly string[], shownRanks: readonly (string | number)[]): void {
    const fen = this.game.fen;
    const info = checkmateInfo(fen);
    if (!info) {
      this.mateShownFen = null;
      if (this.mateTimer !== null) { window.clearTimeout(this.mateTimer); this.mateTimer = null; }
      return;
    }
    const fresh = this.mateShownFen !== fen;
    if (fresh) {
      this.mateShownFen = fen;
      this.mateUntil = Date.now() + MATE_PILL_MS;
      if (this.mateTimer !== null) window.clearTimeout(this.mateTimer);
      this.mateTimer = window.setTimeout(() => {
        this.mateTimer = null;
        if (this.mateShownFen === fen) this.boardElement.querySelectorAll(".mate-pill-anchor").forEach((el) => el.remove());
      }, MATE_PILL_MS);
    }
    const showPills = Date.now() < this.mateUntil;
    markCheckmate(this.boardElement, info, shownFiles, shownRanks, fresh, showPills);
  }

  private renderPosition(): void {
    const activeElement = document.activeElement;
    const focusedSquare = activeElement instanceof HTMLButtonElement && this.boardElement.contains(activeElement)
      ? activeElement.dataset.square as Square | undefined
      : undefined;
    const rankLabels = this.root.querySelector<HTMLDivElement>(".rank-labels")!;
    const fileLabels = this.root.querySelector<HTMLDivElement>(".file-labels")!;
    const flipped = (this.training?.side ?? this.ai?.side ?? this.boardOrientation) === "b";
    const shownRanks = flipped ? [...ranks].reverse() : ranks;
    const shownFiles = flipped ? [...files].reverse() : files;
    rankLabels.innerHTML = shownRanks.map((rank) => `<span>${rank}</span>`).join("");
    fileLabels.innerHTML = shownFiles.map((file) => `<span>${file}</span>`).join("");
    // chess.js recomputes board()/history() on every call: read them once per render, not once per square.
    const board = this.game.board, last = this.game.lastMove, turn = this.game.turn;
    // Every new mode replaces the training or resets the board: the what-if it interrupted ends with it, nothing to restore.
    if (this.whatIf && (this.whatIf.training !== this.training || this.ai || this.puzzle || this.game.history.length < this.whatIf.ply)) { this.stopWhatIfLine(); this.whatIf = null; }
    // An evaluation belongs to one move: undo, reset and every new mode bump analysisGeneration, which retires it.
    if (this.moveVerdict && this.moveVerdict.generation !== this.analysisGeneration) this.clearEvaluation();
    const cells: string[] = [];
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const square = `${shownFiles[col]}${shownRanks[row]}` as Square;
        const piece = board[8 - Number(square[1])][square.charCodeAt(0) - 97];
        const occupied = piece
          ? `<img class="piece-image" draggable="false" src="${pieceImage(piece.color, piece.type)}" alt="${pieceName(piece)}"/>`
          : "";
        const selected = `${square === this.selected ? " is-selected" : ""}${square === this.dragging ? " is-drag-source" : ""}`;
        const target = this.legalTargets.has(square) ? " is-legal-target" : "";
        const lastMove = last && (last.from === square || last.to === square) ? " is-last-move" : "";
        const cuesHere = this.boardCue.filter((cue) => cue.from === square || cue.to === square);
        // A first-press hint has to === from: it marks the source square only, never a target.
        const cueClasses = cuesHere.map((cue) => ` is-cue-${cue.kind}${cue.from === square ? " is-cue-source" : ""}${cue.to === square && cue.to !== cue.from ? " is-cue-target" : ""}`).join("");
        const corner = this.cornerIcon(square, piece);
        cells.push(`<button type="button" class="board-square ${(row + col) % 2 ? "dark-square" : "light-square"}${selected}${target}${lastMove}${cueClasses}" role="gridcell" data-square="${square}" aria-label="${square}, ${pieceName(piece)}${corner.label}" data-grab="${Boolean(piece && piece.color === turn)}">${occupied}${corner.html}</button>`);
      }
    }
    // Any position change (move, undo, reset, lesson/training start) drops the user's marks.
    if (this.userMarksFen !== this.game.fen) { this.userMarks = []; this.userMarksFen = this.game.fen; }
    const overlays = `${this.boardCueSvg(shownFiles, shownRanks)}${this.userMarksSvg(shownFiles, shownRanks)}`;
    const key = `${shownFiles.join("")}${shownRanks.join("")}`;
    const squares = this.boardElement.querySelectorAll<HTMLElement>(".board-square");
    // Checkmate marks and drag highlights edit squares in place, so those states always rebuild everything.
    if (key === this.cellKey && squares.length === 64 && !this.game.isGameOver) {
      cells.forEach((html, i) => {
        if (html !== this.cellHtml[i]) squares[i].outerHTML = html;
      });
      this.boardElement.querySelectorAll(".board-annotation").forEach((el) => el.remove());
      this.boardElement.insertAdjacentHTML("beforeend", overlays);
    } else {
      this.boardElement.innerHTML = `${cells.join("")}${overlays}`;
    }
    this.cellHtml = cells;
    this.cellKey = this.game.isGameOver ? "" : key;
    this.renderCheckmateEffect(shownFiles, shownRanks);
    this.renderMoves();
    this.renderCaptured(board, flipped ? "b" : "w");
    this.renderReasons();
    this.warmVerdict();
    if (focusedSquare) {
      this.boardElement.querySelector<HTMLButtonElement>(`[data-square="${focusedSquare}"]`)?.focus({ preventScroll: true });
    }
    const turnText = this.game.turn === "w" ? "백 차례" : "흑 차례";
    this.root.querySelector<HTMLElement>(".turn-label")!.textContent = this.game.isGameOver ? this.game.outcome : turnText;
    // While the game runs the dot's colour is the whole indicator (CSS hides the label); the result is shown as text.
    const indicator = this.root.querySelector<HTMLElement>(".turn-indicator")!;
    indicator.toggleAttribute("data-turn", !this.game.isGameOver);
    if (!this.game.isGameOver) indicator.dataset.turn = this.game.turn;
    indicator.title = this.game.isGameOver ? "" : turnText;
    this.root.querySelector<HTMLElement>(".move-count")!.textContent = `${this.game.history.length}수`;
    this.root.querySelector<HTMLButtonElement>(".undo-button")!.disabled = this.inputLocked || this.game.history.length <= (this.whatIf?.ply ?? this.training?.floor ?? 0) || Boolean(this.ai?.drill?.finished) || Boolean(this.puzzle && !this.puzzle.pendingWrong);
    const resign = this.root.querySelector<HTMLButtonElement>(".resign-button")!;
    resign.hidden = !this.ai || Boolean(this.ai.drill);
    resign.disabled = this.game.isGameOver || !this.aiGameStarted;
    this.root.querySelector<HTMLButtonElement>(".hint-button")!.disabled = this.puzzle
      ? this.puzzle.finished || this.puzzle.evaluating
      : this.ai
      ? this.ai.thinking || this.game.isGameOver || this.game.turn !== this.ai.side
      : this.inputLocked || !this.training || Boolean(this.whatIf) || (this.game.turn !== this.training.side && !this.training.offLine);
    const whatIfButton = this.root.querySelector<HTMLButtonElement>(".whatif-button")!;
    whatIfButton.setAttribute("aria-pressed", String(Boolean(this.whatIf)));
    whatIfButton.disabled = !this.whatIf && (Boolean(this.ai || this.puzzle) || this.inputLocked);
    const play = this.root.querySelector<HTMLButtonElement>(".whatif-play")!;
    play.hidden = !this.whatIf;
    play.disabled = !this.whatIf?.line.length;
    this.root.querySelector<HTMLElement>(".board-frame")!.classList.toggle("is-what-if", Boolean(this.whatIf));
  }

  /** Chess.com-style trays: each player's captures beside their edge of the board, with the points lead on the side that is ahead. */
  private renderCaptured(board: ChessGame["board"], me: TrainingSide): void {
    // Puzzles and endgame drills start from set-up positions, where "missing from the starting set" is not a capture.
    const shown = !this.puzzle && !this.ai?.drill;
    const { lead, ...lost } = capturedPieces(board);
    const opponent = me === "w" ? "b" : "w";
    const tray = (taker: TrainingSide, who: string): { html: string; label: string } => {
      const victim = taker === "w" ? "b" : "w";
      const ahead = shown ? (taker === "w" ? lead : -lead) : 0;
      const pieces = shown ? lost[victim] : [];
      const groups = [...new Set(pieces)].map((type) => `<span class="captured-group">${pieces.filter((p) => p === type).map(() => `<i class="captured-piece is-${victim}" style="--piece:url(&quot;${pieceImage(victim, type)}&quot;)"></i>`).join("")}</span>`).join("");
      const names = pieces.map((type) => pieceName({ type, color: victim })).join(", ");
      return {
        html: `${groups}${ahead > 0 ? `<span class="captured-lead">+${ahead}</span>` : ""}`,
        label: `${who} 잡은 기물: ${names || "없음"}${ahead > 0 ? `, ${ahead}점 앞서요` : ""}`,
      };
    };
    const trays = [tray(opponent, "상대가"), tray(me, "내가")];
    const key = JSON.stringify(trays);
    if (key === this.capturedKey) return;
    this.capturedKey = key;
    this.root.querySelectorAll<HTMLElement>(".captured").forEach((element, i) => {
      element.innerHTML = trays[i].html;
      element.setAttribute("aria-label", trays[i].label);
    });
  }

  private get inputLocked(): boolean {
    return this.judging !== null && this.judging === this.training;
  }

  private handleSquareClick(square: Square): void {
    this.clearIllegalReason();
    this.stopWhatIfLine();
    if (this.inputLocked) return;
    if (this.puzzle?.pendingWrong) { this.rollbackPuzzleMove(); return; }
    if (this.puzzle?.finished || this.puzzle?.evaluating) return;
    const training = this.whatIf ? null : this.training; // a what-if board belongs to neither side
    if (training?.offLine) {
      this.rollbackTrainingMistake();
      return;
    }
    if (training && this.game.turn !== training.side) {
      this.announce("상대의 응수를 기다려 주세요.");
      return;
    }
    const piece = this.pieceAt(square);
    if (this.selected && (this.legalTargets.has(square) || square === this.selected)) {
      if (square !== this.selected) this.tryMove(this.selected, square);
      else { this.clearSelection(); this.renderPosition(); }
      return;
    }
    if (piece?.color === this.game.turn) {
      this.selectPiece(square);
      this.renderPosition();
      this.announce(`${square}의 합법적인 이동 칸을 표시했어요.`);
      return;
    }
    if (this.selected) {
      const from = this.selected;
      this.clearSelection();
      if (this.showIllegalReason(from, square)) return;
      this.renderPosition();
      this.announce("둘 수 없는 칸이에요. 초록 점이 표시된 칸을 골라 주세요.");
    }
  }

  private tryMove(from: Square, to: Square, promotion?: PromotionPiece): void {
    this.clearIllegalReason();
    this.stopWhatIfLine();
    if (this.puzzle?.pendingWrong) { this.rollbackPuzzleMove(); return; }
    if (this.game.isGameOver || this.inputLocked || this.ai?.drill?.finished || this.puzzle?.finished || this.puzzle?.evaluating) return;
    const training = this.whatIf ? null : this.training; // what-if moves are never judged against the line
    if (training?.offLine) {
      this.rollbackTrainingMistake();
      return;
    }
    if (training && this.game.turn !== training.side) return;
    if (this.ai && (this.ai.thinking || this.game.turn !== this.ai.side)) return;
    const candidates = this.game.legalMovesFrom(from).filter((move) => move.to === to);
    if (!candidates.length) {
      if (!this.showIllegalReason(from, to)) this.announce("그 이동은 둘 수 없어요.");
      return;
    }
    const requiresPromotion = candidates.some((move) => move.promotion);
    if (requiresPromotion && !promotion) {
      this.pendingPromotion = { from, to, color: this.game.turn };
      this.picker.open(this.game.turn, (piece) => {
        const pending = this.pendingPromotion;
        this.pendingPromotion = null;
        if (pending) this.tryMove(pending.from, pending.to, piece);
      });
      return;
    }
    if (this.puzzle) { void this.playPuzzleMove(from, to, promotion); return; }
    const beforeFen = this.game.fen;
    const sourcePieceRect = this.capturePieceRect(from);
    const rookMove = this.game.castlingRookMove(from, to);
    const rookSourceRect = rookMove ? this.capturePieceRect(rookMove.from) : null;
    const previousOpponentMove = this.game.movesVerbose.at(-1);
    const previousFen = previousOpponentMove?.before;
    const playedUci = `${from}${to}${promotion ?? ""}`;
    const book = Boolean(training && !training.offLine && playedUci === training.line.moves[training.index]);
    let correctTrainingMove = false;
    let failedTrainingMove = false;
    let expectedReply: { move: string; reason: string } | null = null;
    const move = this.game.move(from, to, promotion);
    if (!move) {
      this.announce("그 이동은 둘 수 없어요.");
      return;
    }
    if (this.ai || this.whatIf) this.boardCue = [];
    if (this.whatIf) this.whatIf.line = [];
    const expectedUci = training?.line.moves[training.index];
    const path = training?.line.moves.slice(0, training.index) ?? [];
    // Off-step lesson moves: another tree child is judged at once, anything else waits for the engine loss.
    const lessonJudgement = training?.lesson && playedUci !== expectedUci
      ? (judgeLessonMove(training.lesson.root, path, expectedUci ?? "", playedUci) === "alternative" ? "alternative" : "pending")
      : null;
    if (training && lessonJudgement) {
      // Mark the move off-line so rewindTraining undoes only the board move.
      training.offLine = true;
      training.offLineFen = beforeFen;
      training.offLineReplyPlayed = false;
      this.judging = training;
      this.boardCue = [];
      if (lessonJudgement === "pending") this.showCoachFeedback("info", CHECKING_TITLE, "");
    } else if (training && playedUci !== expectedUci) {
      expectedReply = this.markTrainingMistake(training, from, to, move.san, beforeFen);
      failedTrainingMove = true;
    } else if (training) {
      this.boardCue = [{ kind: "correct", from, to }];
      training.index += 1;
      correctTrainingMove = true;
      this.showCoachFeedback("correct", "좋아요!", ""); // the reason goes to the list below (renderReasons)
    }
    this.clearSelection();
    this.renderPosition();
    this.animatePieceMove(to, sourcePieceRect);
    if (rookMove) this.animatePieceMove(rookMove.to, rookSourceRect);
    if (failedTrainingMove) this.scheduleFailureReply(move.san, expectedReply);
    else if (correctTrainingMove) this.scheduleOpeningOpponentResponse();
    this.announce(this.game.isGameOver ? this.game.outcome : `${move.san} · ${this.game.turn === "w" ? "백" : "흑"} 차례`);
    this.pendingAnalysis = { beforeFen, move: playedUci, previousFen, book };
    const generation = this.opponentMoveGeneration;
    let analysis: Promise<number | undefined> | undefined;
    this.checkDrill();
    if (this.ai && !this.game.isGameOver && !this.ai.drill?.finished) void this.playAI();
    else analysis = this.analyzeMove(this.pendingAnalysis);
    if (training && lessonJudgement === "alternative") this.showLessonVerdict(training, "alternative", from, to, move.san, beforeFen, path, playedUci);
    else if (training && lessonJudgement === "pending") void this.judgeOutsideTree(training, generation, analysis, from, to, move.san, beforeFen, path, playedUci);
    if (this.ai) void this.saveAiGame();
  }

  private coachSnapshot(): CoachSnapshot {
    const panel = this.root.querySelector<HTMLElement>(".review-coach")!;
    return { hidden: panel.hidden, state: panel.dataset.state ?? "info", html: panel.innerHTML };
  }

  private restoreCoach(saved: CoachSnapshot): void {
    const panel = this.root.querySelector<HTMLElement>(".review-coach")!;
    panel.hidden = saved.hidden;
    panel.dataset.state = saved.state;
    panel.innerHTML = saved.html;
  }

  /** A move the rules forbid because of my own king: says why and draws the attack that forbids it. */
  private showIllegalReason(from: Square, to: Square): boolean {
    const reason = illegalReason(this.game.fen, from, to);
    if (!reason) return false;
    this.coachBeforeIllegal = this.coachSnapshot();
    this.boardCue = [...this.boardCue, { kind: "pin", from: reason.from, to: reason.to }];
    this.showCoachFeedback("wrong", "둘 수 없는 수예요", reason.text);
    this.renderPosition();
    this.announce(reason.text);
    return true;
  }

  private clearIllegalReason(): void {
    const coach = this.coachBeforeIllegal;
    this.coachBeforeIllegal = null;
    // No red line left means something newer took the board and the coach over.
    if (!coach || !this.boardCue.some((cue) => cue.kind === "pin")) return;
    this.boardCue = this.boardCue.filter((cue) => cue.kind !== "pin");
    this.restoreCoach(coach);
    this.renderPosition();
  }

  private enterWhatIf(): void {
    if (this.ai || this.puzzle || this.inputLocked) return;
    this.clearIllegalReason();
    this.cancelScheduledOpponentMove(true); // a pending opponent move is played after coming back
    this.whatIf = { ply: this.game.history.length, training: this.training, cue: this.boardCue, coach: this.coachSnapshot(), verdict: this.moveVerdict, loss: this.root.querySelector<HTMLElement>(".eval-loss")!.textContent ?? "", line: [], timer: null };
    this.boardCue = [];
    this.clearSelection();
    this.showCoachFeedback("info", "만약에", WHAT_IF_COPY);
    this.renderPosition();
    this.announce("만약에 모드예요. 양쪽 말을 마음대로 둘 수 있어요.");
  }

  /** Back to the position, marks and coach message the what-if started from; progress and review records were never touched. */
  private leaveWhatIf(): void {
    const whatIf = this.whatIf;
    if (!whatIf) return;
    this.stopWhatIfLine();
    this.whatIf = null;
    this.analysisGeneration += 1;
    this.pendingAnalysis = null;
    this.analysisEngine?.stop();
    for (let extra = this.game.history.length - whatIf.ply; extra > 0; extra -= 1) this.game.undo();
    this.boardCue = whatIf.cue;
    this.coachBeforeIllegal = null;
    this.restoreCoach(whatIf.coach);
    this.moveVerdict = whatIf.verdict && { ...whatIf.verdict, generation: this.analysisGeneration };
    this.clearSelection();
    this.renderPosition();
    this.root.querySelector<HTMLElement>(".eval-loss")!.textContent = whatIf.loss;
    const training = this.training;
    if (training && !training.offLine && this.game.turn !== training.side) this.scheduleOpeningOpponentResponse();
    this.announce("원래 자리로 돌아왔어요.");
  }

  /** Arrow and name for the next move of the engine's line (the answer to the move just tried); the play button plays it out. */
  private showWhatIfNext(): void {
    const next = this.whatIf?.line[0];
    const from = next?.slice(0, 2) as Square, to = next?.slice(2, 4) as Square;
    const san = next && new ChessGame(this.game.fen).move(from, to, next[4] as PromotionPiece | undefined)?.san;
    // An answer that arrives while an illegal-move reason is up goes under it: the reason stays until the next board click.
    const pin = this.boardCue.filter((cue) => cue.kind === "pin");
    const reason = pin.length && this.coachBeforeIllegal ? this.coachSnapshot() : null;
    this.boardCue = [...(san ? [{ kind: "refutation" as const, from, to }] : []), ...pin];
    this.showCoachFeedback("info", "만약에", san ? `최선의 응수: ${san}` : this.game.outcome || WHAT_IF_COPY);
    if (reason) { this.coachBeforeIllegal = this.coachSnapshot(); this.restoreCoach(reason); }
  }

  private stopWhatIfLine(): void {
    if (this.whatIf && this.whatIf.timer !== null) { window.clearTimeout(this.whatIf.timer); this.whatIf.timer = null; }
  }

  /** Plays the engine's line on the board, one move every 0.7s, so the punishment is seen instead of read. */
  private playWhatIfLine(left: number): void {
    const whatIf = this.whatIf;
    this.stopWhatIfLine();
    const uci = whatIf?.line.shift();
    if (!whatIf || !uci) return;
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const sourceRect = this.capturePieceRect(from);
    const rookMove = this.game.castlingRookMove(from, to);
    const rookSourceRect = rookMove ? this.capturePieceRect(rookMove.from) : null;
    if (!this.game.move(from, to, uci[4] as PromotionPiece | undefined)) whatIf.line = [];
    this.showWhatIfNext();
    this.clearSelection();
    this.renderPosition();
    this.animatePieceMove(to, sourceRect);
    if (rookMove) this.animatePieceMove(rookMove.to, rookSourceRect);
    if (left > 1 && whatIf.line.length) whatIf.timer = window.setTimeout(() => this.playWhatIfLine(left - 1), 700);
  }

  /** Existing wrong-move flow: keep the move, show the recommendation, then the engine's refutation. */
  private markTrainingMistake(training: NonNullable<Board["training"]>, from: Square, to: Square, san: string, beforeFen: string): { move: string; reason: string } | null {
    training.offLine = true;
    training.offLineFen = beforeFen;
    training.offLineReplyPlayed = false;
    this.showTrainingActions(true);
    if (training.lesson) training.lesson.mistake = true;
    const opening = this.openingFor(training);
    const expectedUci = training.line.moves[training.index];
    const expected = opening && expectedUci ? explainOpeningMove(opening, beforeFen, expectedUci, training.line.moves.slice(training.index + 1)) : null;
    this.boardCue = [{ kind: "wrong", from, to }];
    this.showCoachFeedback(
      "wrong",
      "더 좋은 수가 있어요",
      expected
        ? `${san}는 라인과 달라요. 보드를 누르면 되돌려요.\n추천: ${expected.move}\n${expected.reason}`.trimEnd()
        : `${san}는 라인과 달라요.\n보드를 누르면 되돌려요.`,
    );
    return expected;
  }

  /** A lesson move outside the tree: wait for the engine loss, then show the good-move cue or continue into the mistake flow. */
  private async judgeOutsideTree(training: NonNullable<Board["training"]>, generation: number, analysis: Promise<number | undefined> | undefined, from: Square, to: Square, san: string, beforeFen: string, path: string[], uci: string): Promise<void> {
    const loss = await analysis?.catch(() => undefined); // engine failure = no loss = mistake (spec §6)
    const stale = this.training !== training || generation !== this.opponentMoveGeneration;
    if (this.judging === training) this.judging = null;
    if (stale || !training.lesson) {
      // The step was torn down mid-evaluation; drop the "checking" text unless something newer replaced it.
      const panel = this.root.querySelector<HTMLElement>(".review-coach");
      if (panel && panel.querySelector(".coach-title")?.textContent === CHECKING_TITLE) panel.hidden = true;
      return;
    }
    if (judgeLessonMove(training.lesson.root, path, training.line.moves[training.index], uci, loss) === "good") {
      this.judging = training;
      this.showLessonVerdict(training, "good", from, to, san, beforeFen, path, uci);
      return;
    }
    const expected = this.markTrainingMistake(training, from, to, san, beforeFen);
    this.renderPosition();
    this.scheduleFailureReply(san, expected);
    this.announce(`${san}는 실수예요. 상대의 응수를 잠시 뒤 보여드릴게요.`);
  }

  /** Shows the alternative/good cue and leaves the move on the board; clicking the board takes it back, the same as a mistake. */
  private showLessonVerdict(training: NonNullable<Board["training"]>, kind: "alternative" | "good", from: Square, to: Square, san: string, beforeFen: string, path: string[], uci: string): void {
    const expectedUci = training.line.moves[training.index];
    const lessonSan = new ChessGame(beforeFen).move(expectedUci.slice(0, 2) as Square, expectedUci.slice(2, 4) as Square, expectedUci[4] as PromotionPiece | undefined)?.san ?? expectedUci;
    const name = training.lesson ? nodeAt(training.lesson.root, [...path, uci])?.name ?? "" : "";
    const copy = lessonVerdictCopy(kind, san, lessonSan, name);
    // Reuse the mistake flow's rollback: offLine makes any board click call rollbackTrainingMistake.
    training.offLine = true;
    training.offLineFen = beforeFen;
    training.offLineReplyPlayed = false;
    this.judging = null;
    this.boardCue = [{ kind, from, to }];
    this.renderPosition();
    this.showCoachFeedback(kind, copy.title, `${copy.body}\n보드를 누르면 되돌려요.`);
    this.announce(`${copy.title}. ${copy.body} 보드를 누르면 되돌려요.`);
  }

  /** The line's moves, then the lesson tree's main continuation, then (near the end) the engine's best line from there. */
  private planMoves(training: NonNullable<Board["training"]>): string[] {
    const moves = [...training.line.moves];
    let node = training.lesson ? nodeAt(training.lesson.root, moves) : undefined;
    while (node?.children.length) {
      node = node.children.find((child) => child.preferred) ?? node.children[0];
      moves.push(node.move!);
    }
    if (moves.length - training.index >= PLAN_PLIES) return moves; // every shown move already has its next three moves
    const key = moves.join(" ");
    const engineLine = this.planLines.get(key);
    if (engineLine) return [...moves, ...engineLine];
    if (!this.planPending.has(key)) {
      this.planPending.add(key);
      void this.fetchPlanLine(key, moves);
    }
    return moves;
  }

  private async fetchPlanLine(key: string, moves: string[]): Promise<void> {
    try {
      const end = new ChessGame();
      for (const uci of moves) end.move(uci.slice(0, 2) as Square, uci.slice(2, 4) as Square, uci[4] as PromotionPiece | undefined);
      if (end.isGameOver) return;
      const line = (await (this.analysisEngine ??= new EngineClient()).search(end.fen, { depth: 12 })).lines[0];
      // A stopped search returns a shallow line: drop it so a later render asks again.
      if (!line || line.depth < 12) { this.planPending.delete(key); return; }
      this.planLines.set(key, line.moves.slice(0, PLAN_PLIES));
      this.renderReasons(); // the longer move list changes the key
    } catch {
      this.planPending.delete(key); // no engine: the explanations simply stay without an engine-backed plan
    }
  }

  /** Why each move of the running step or line was played, mine and the opponent's; stays until the next one starts. */
  private renderReasons(): void {
    const list = this.root.querySelector<HTMLOListElement>(".move-reasons")!;
    const training = this.training ?? this.completedTraining;
    const opening = training ? this.openingFor(training) : undefined;
    const moves = training && opening ? this.planMoves(training) : [];
    // Derived from the line and the cursor, so take-backs and retries need no bookkeeping.
    const key = training && opening ? `${training.openingId}|${training.line.lineId}|${training.side}|${training.index}|${moves.length}` : "";
    if (key !== this.reasonsKey) this.buildReasons(list, training, opening, moves);
    this.reasonsKey = key;
    const shown = this.boardCue.find((cue) => cue.kind === "plan");
    list.querySelectorAll<HTMLElement>(".plan-link").forEach((link) => link.setAttribute("aria-pressed", String(link.dataset.plan === `${shown?.from}${shown?.to}`)));
  }

  private buildReasons(list: HTMLOListElement, training: Board["training"], opening: Opening | undefined, moves: string[]): void {
    list.replaceChildren();
    if (training && opening) {
      const replay = new ChessGame();
      const board = this.game.board.flat();
      training.line.moves.slice(0, training.index).forEach((uci, i) => {
        if (i >= (training.floor ?? 0)) {
          const { san, lead, plan } = explainOpeningMove(opening, replay.fen, uci, moves.slice(i + 1));
          const mover = replay.turn;
          const item = document.createElement("li");
          item.className = mover === training.side ? "is-mine" : "is-opponent";
          const who = document.createElement("span");
          who.textContent = mover === training.side ? "나" : "상대";
          const move = document.createElement("strong");
          move.textContent = san;
          item.append(who, move, lead ? ` ${lead}` : "");
          // The arrow is offered only while the piece still stands where the plan starts.
          if (plan && board.some((cell) => cell?.square === plan.from && cell.color === mover)) {
            const show = document.createElement("button");
            show.type = "button";
            show.className = "plan-link";
            show.textContent = plan.label;
            show.title = "보드에 화살표로 보기";
            show.dataset.plan = `${plan.from}${plan.to}`;
            show.addEventListener("click", () => {
              const on = this.boardCue.some((cue) => cue.kind === "plan" && cue.from === plan.from && cue.to === plan.to);
              this.boardCue = [...this.boardCue.filter((cue) => cue.kind !== "plan"), ...(on ? [] : [{ kind: "plan" as const, from: plan.from, to: plan.to }])];
              this.renderPosition();
            });
            item.append(" ", show, plan.purpose ? `: ${plan.purpose}` : ".");
          } else if (plan) item.append(` ${planText(plan)}`);
          list.append(item);
        }
        replay.move(uci.slice(0, 2) as Square, uci.slice(2, 4) as Square, uci[4] as PromotionPiece | undefined);
      });
    }
    list.hidden = !list.children.length;
    list.scrollTop = list.scrollHeight; // the newest reason stays in view
  }

  private renderMoves(): void {
    const history = this.game.history;
    const pairs: string[] = [];
    for (let index = 0; index < history.length; index += 2) {
      const white = history[index];
      const black = history[index + 1] ?? "…";
      pairs.push(`<li><span class="move-number">${index / 2 + 1}.</span><span>${white}</span><span>${black}</span></li>`);
    }
    const html = pairs.length ? pairs.join("") : `<li class="empty-moves">아직 둔 수가 없습니다.</li>`;
    if (html === this.movesHtml) return; // writing innerHTML and reading scrollHeight forces a layout of the whole page
    this.movesHtml = html;
    this.movesElement.innerHTML = html;
    this.movesElement.scrollTop = this.movesElement.scrollHeight;
  }

  private pieceAt(square: Square): Piece | null {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]);
    return this.game.board[8 - rank][file];
  }

  private clearSelection(): void {
    this.selected = null;
    this.legalTargets.clear();
  }

  private selectPiece(square: Square): void {
    this.selected = square;
    this.legalTargets = new Set(this.game.legalMovesFrom(square).map((move) => move.to));
  }

  private updateSelectionHighlights(): void {
    this.boardElement.querySelectorAll<HTMLButtonElement>(".board-square").forEach((cell) => {
      const square = cell.dataset.square as Square;
      cell.classList.toggle("is-selected", square === this.selected);
      cell.classList.toggle("is-legal-target", this.legalTargets.has(square));
      cell.classList.toggle("is-drag-source", square === this.dragging);
    });
    this.cellKey = ""; // classes now differ from cellHtml
  }

  private announce(message: string): void {
    this.statusElement.textContent = message;
  }

  private startTraining(): void {
    this.endReviewSession();
    this.cancelAI();
    this.analysisGeneration += 1;
    this.pendingAnalysis = null;
    const id = this.root.querySelector<HTMLSelectElement>("#opening-select")!.value;
    const side = this.root.querySelector<HTMLSelectElement>("#side-select")!.value as TrainingSide;
    const opening = this.availableOpenings.find((item) => item.openingId === id);
    if (!opening) return;
    const lineId = this.root.querySelector<HTMLSelectElement>("#line-select")!.value;
    const line = opening.lines.find((item) => item.lineId === lineId) ?? opening.lines[0];
    this.game.reset(); this.userMarks = [];
    this.boardOrientation = side;
    this.completedTraining = null;
    this.nextOpeningLine = null;
    this.showCompletionActions(false);
    this.training = { openingId: opening.openingId, line, side, index: 0, offLine: false, offLineReplyPlayed: false, usedHint: false };
    this.boardCue = [];
    this.requestPersistenceOnce();
    this.showTrainingActions(false);
    this.clearSelection();
    this.updateOpeningLesson();
    this.trainingMessage(`${opening.name} · ${line.title}\n${side === "w" ? "백" : "흑"}으로 연습해요.`);
    this.renderPosition();
    if (this.game.turn !== side) this.scheduleOpeningOpponentResponse();
  }

  /** The first line or lesson practice asks the browser to keep IndexedDB data (once per session). */
  private requestPersistenceOnce(): void {
    if (this.persistenceRequested) return;
    this.persistenceRequested = true;
    void requestPersistentStorage().then((granted) => {
      if (!granted) this.root.querySelector<HTMLElement>(".storage-message")!.textContent = "브라우저가 영구 저장을 보장하지 않습니다.";
    });
  }

  /** Lesson steps use a synthetic "family:" opening id, so explanations get a stand-in opening named after the step. */
  private openingFor(training: NonNullable<Board["training"]>): Opening | undefined {
    const lesson = training.lesson;
    if (!lesson) return this.availableOpenings.find((item) => item.openingId === training.openingId);
    const step = lesson.course.lessons[lesson.lessonIndex]?.steps[lesson.stepIndex];
    return { openingId: training.openingId, name: step?.openingName ?? "", eco: "", stage: "초급", lines: [] };
  }

  /** Builds by family key alone, since a stored step record's family may have no Opening object. */
  private courseFor(familyKey: string, side: TrainingSide): { familyKey: string; root: TreeNode; course: Course } {
    const key = `${familyKey}|${side}`;
    let entry = this.courses.get(key);
    if (!entry) {
      const root = buildTree(familyLines(familyKey, this.catalogs));
      entry = { familyKey, root, course: buildCourse(familyKey, side, root) };
      this.courses.set(key, entry);
    }
    return entry;
  }

  private selectedSide(): TrainingSide {
    return this.root.querySelector<HTMLSelectElement>("#side-select")!.value as TrainingSide;
  }

  private applyPracticeMode(mode: "lesson" | "line"): void {
    this.practiceMode = mode;
    const lesson = mode === "lesson";
    this.root.querySelectorAll<HTMLButtonElement>(".mode-toggle button[data-mode]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
    this.root.querySelector<HTMLElement>(".line-field")!.hidden = lesson;
    this.root.querySelector<HTMLElement>(".lesson-field")!.hidden = !lesson;
    this.lessonPanel?.close();
    this.root.querySelector<HTMLElement>(".start-training")!.hidden = lesson;
    // The opening list is per family in lesson mode. Before the catalog loads nothing is chosen, and listing then would start lessons from the built-in openings alone.
    if (this.selectedOpening()) this.refreshOpeningOptions();
  }

  /** Ends a running or just-finished lesson step so no scheduled opponent move lands in the next state. */
  private stopLessonStep(): void {
    this.endReviewSession();
    if (!this.training?.lesson && !this.completedTraining?.lesson) return;
    this.cancelScheduledOpponentMove(true);
    this.analysisGeneration += 1;
    this.pendingAnalysis = null;
    this.analysisEngine?.stop();
    this.training = null;
    this.completedTraining = null;
    this.boardCue = [];
    this.showTrainingActions(false);
    this.showCompletionActions(false);
    this.clearSelection();
    this.renderPosition();
  }

  /** Abandons a running review session so no "복습 k/N" text or chained review outlives it. */
  private endReviewSession(): void {
    this.reviewGeneration += 1;
    this.clearReviewContext();
    if (!this.reviewSession) return;
    this.reviewSession = null;
    this.trainingMessage("복습을 멈췄어요.");
  }

  private reviewQueue(records: LineProgress[]): LineProgress[] {
    return endgameLast(puzzleLast(buildReviewQueue(records, new Date(), (item) => isPuzzleProgress(item) ? keepPuzzleRecord(item, this.puzzleOwners) : isEndgameProgress(item) ? keepEndgameRecord(item) : keepReviewRecord(item, (key, side) => this.courseFor(key, side).course))));
  }

  // Games are read only when a puzzle record exists, the pack only when a pack record exists.
  // Each source fails on its own: a failed read just leaves its records out of the map, so they are dropped.
  private async loadPuzzleOwners(records: LineProgress[]): Promise<void> {
    if (!records.some(isPuzzleProgress)) return;
    const owners = new Map<string, "w" | "b">();
    try {
      this.puzzleList = derivePuzzles(await getAllGames());
      for (const puzzle of this.puzzleList) owners.set(puzzle.id, puzzle.side);
    } catch { /* my-mistakes puzzles are skipped; pack puzzles may still load */ }
    if (records.some((item) => puzzleIdOf(item)?.startsWith("lichess:"))) {
      try {
        for (const puzzle of await loadPack()) owners.set(puzzle.id, puzzle.side);
      } catch { /* pack records are filtered out of the queue */ }
    }
    this.puzzleOwners = owners;
  }

  private async allProgress(): Promise<LineProgress[]> {
    try { return await getAllProgress(); } catch { return []; }
  }

  private async doneStepKeys(): Promise<Set<string>> {
    return new Set((await this.allProgress()).map((item) => item.key));
  }

  private async refreshLessonList(): Promise<void> {
    const picker = this.root.querySelector<HTMLButtonElement>(".lesson-picker");
    const empty = this.root.querySelector<HTMLElement>(".lesson-empty");
    const opening = this.selectedOpening();
    if (!picker || !empty || !opening || this.practiceMode !== "lesson") return;
    const side = this.selectedSide();
    const { familyKey, course } = this.courseFor(familyKeyOf(opening, this.catalogs), side);
    picker.hidden = !course.lessons.length;
    empty.hidden = course.lessons.length > 0;
    if (!course.lessons.length) {
      this.lessonPanel?.close();
      this.lessonEntries = [];
      return;
    }
    const records = await this.allProgress();
    if (this.selectedOpening() !== opening || this.selectedSide() !== side) return;
    const done = new Set(records.map((item) => item.key));
    const dueCounts = lessonReviewCounts(course, this.reviewQueue(records));
    let doneSteps = 0;
    let totalSteps = 0;
    this.lessonEntries = course.lessons.map((lesson) => {
      const count = lesson.steps.filter((step) => done.has(progressKey(`family:${familyKey}`, step.id, side))).length;
      doneSteps += count;
      totalSteps += lesson.steps.length;
      const due = dueCounts[lesson.index] ? ` · 복습 ${dueCounts[lesson.index]}개` : "";
      return { familyKey, index: lesson.index, item: { label: lesson.title, detail: `${count}/${lesson.steps.length} 완료${due}`, onSelect: () => void this.openLesson(familyKey, lesson.index) } };
    });
    const dueTotal = course.lessons.reduce((sum, lesson) => sum + (dueCounts[lesson.index] ?? 0), 0);
    picker.querySelector<HTMLElement>(".lesson-picker-summary")!.textContent = `${course.lessons.length}개 · 완료 ${doneSteps}/${totalSteps}${dueTotal ? ` · 복습 ${dueTotal}` : ""}`;
    this.lessonPanel?.refresh();
  }

  /** Starts the first step without a progress record, or step 1 when the whole lesson is done. */
  private async openLesson(familyKey: string, lessonIndex: number): Promise<void> {
    const side = this.selectedSide();
    const lesson = this.courses.get(`${familyKey}|${side}`)?.course.lessons[lessonIndex];
    if (!lesson) return;
    const done = await this.doneStepKeys();
    // The opening, side or mode may have changed during the read; only start if the selection still means this family.
    const opening = this.selectedOpening();
    if (this.practiceMode !== "lesson" || this.selectedSide() !== side || !opening || familyKeyOf(opening, this.catalogs) !== familyKey) return;
    const next = lesson.steps.findIndex((step) => !done.has(progressKey(`family:${familyKey}`, step.id, side)));
    this.startLessonStep(familyKey, lessonIndex, Math.max(0, next), false);
  }

  private startLessonStep(familyKey: string, lessonIndex: number, stepIndex: number, review: boolean): void {
    if (!review) this.endReviewSession();
    const side = this.selectedSide();
    const entry = this.courses.get(`${familyKey}|${side}`);
    const course = entry?.course;
    const lesson = course?.lessons[lessonIndex];
    const step = lesson?.steps[stepIndex];
    if (!entry || !course || !lesson || !step) return;
    this.requestPersistenceOnce();
    this.cancelAI();
    this.analysisGeneration += 1;
    this.pendingAnalysis = null;
    this.training = null;
    this.completedTraining = null;
    this.nextOpeningLine = null;
    this.showCompletionActions(false);
    this.showTrainingActions(false);
    this.boardCue = [];
    this.clearSelection();
    this.game.reset(); this.userMarks = [];
    this.boardOrientation = side;
    const play = (uci: string) => this.game.move(uci.slice(0, 2) as Square, uci.slice(2, 4) as Square, uci[4] as PromotionPiece | undefined);
    const auto = step.moves.slice(0, step.start);
    if (!auto.slice(0, -1).every((uci) => play(uci))) { this.trainingMessage("수순을 불러오지 못했어요."); this.renderPosition(); return; }
    this.renderPosition();
    const last = auto.at(-1);
    let motion: PieceMotion | null = null;
    if (last) {
      const from = last.slice(0, 2) as Square;
      const to = last.slice(2, 4) as Square;
      const rookMove = this.game.castlingRookMove(from, to);
      motion = { to, sourceRect: this.capturePieceRect(from), rookMove, rookSourceRect: rookMove ? this.capturePieceRect(rookMove.from) : null };
      if (!play(last)) { this.trainingMessage("수순을 불러오지 못했어요."); this.renderPosition(); return; }
    }
    this.training = {
      openingId: `family:${familyKey}`,
      line: { lineId: step.id, title: lesson.title, moves: step.moves },
      side, index: step.start, floor: step.start, offLine: false, offLineReplyPlayed: false, usedHint: false,
      lesson: { familyKey, course, root: entry.root, lessonIndex, stepIndex, mistake: false, review },
    };
    this.saveLessonBookmark();
    const myTurn = this.game.turn === side;
    const reached = step.start ? `${this.game.history.join(" ")}까지 자동으로 뒀어요. ` : "";
    this.showCoachFeedback("info", "레슨", `레슨 ${lessonIndex + 1} · ${stepIndex + 1}/${lesson.steps.length}단계 · ${step.openingName}\n${reached}${myTurn ? "내 차례예요." : "상대가 먼저 둬요."}`);
    this.renderPosition();
    if (motion) {
      this.animatePieceMove(motion.to, motion.sourceRect);
      if (motion.rookMove) this.animatePieceMove(motion.rookMove.to, motion.rookSourceRect);
    }
    this.announce(`레슨 ${lessonIndex + 1} ${stepIndex + 1}단계를 시작해요.`);
    if (!myTurn) this.scheduleOpeningOpponentResponse();
  }

  private completeLessonStep(training: NonNullable<Board["training"]>): void {
    const state = training.lesson!;
    const lesson = state.course.lessons[state.lessonIndex];
    const step = lesson.steps[state.stepIndex];
    const done = state.stepIndex + 1;
    const total = lesson.steps.length;
    const lessonEnd = done === total;
    const hasNextLesson = Boolean(state.course.lessons[state.lessonIndex + 1]);
    this.completedTraining = training;
    this.training = null;
    this.saveLessonBookmark();
    this.showTrainingActions(false);
    this.showCompletionActions(true);
    this.root.querySelector<HTMLElement>(".next-opening-line")!.hidden = true;
    this.root.querySelector<HTMLElement>(".repeat-completed-line")!.hidden = true;
    this.root.querySelector<HTMLElement>(".lesson-completion")!.hidden = false;
    const bar = this.root.querySelector<HTMLProgressElement>(".lesson-progress")!;
    bar.max = total;
    bar.value = done;
    bar.setAttribute("aria-label", `${done}/${total}단계`);
    const button = this.root.querySelector<HTMLButtonElement>(".next-lesson-step")!;
    button.textContent = lessonEnd ? "다음 레슨" : "다음 단계";
    button.hidden = lessonEnd && !hasNextLesson;
    const head = `레슨 ${state.lessonIndex + 1} · ${done}/${total}단계 완료 · ${this.game.history.slice(step.start).join(" ")}`;
    this.root.querySelector<HTMLElement>(".completion-status")!.textContent = `${head}\n저장하는 중…`;
    const session = state.review ? this.reviewSession : null;
    if (session) session.done += 1;
    this.showCoachFeedback("correct", session ? `복습 ${session.done}/${session.total} 완료` : lessonEnd ? "레슨 완료" : "단계 완료", head);
    this.announce(lessonEnd ? "레슨의 마지막 단계를 마쳤어요." : "레슨 단계를 마쳤어요.");
    void this.saveLessonStep(training, head, lessonEnd);
  }

  private async saveLessonStep(training: NonNullable<Board["training"]>, head: string, lessonEnd: boolean): Promise<void> {
    const state = training.lesson!;
    const lesson = state.course.lessons[state.lessonIndex];
    const step = lesson.steps[state.stepIndex];
    const clean = !training.usedHint && !state.mistake;
    const status = this.root.querySelector<HTMLElement>(".completion-status")!;
    try {
      const key = progressKey(training.openingId, step.id, training.side);
      await saveProgress(recordStepResult(await getProgress(key), training.openingId, step.id, training.side, clean));
      let text = `${head}\n${clean ? "실수 없이 완료했어요." : "실수나 힌트가 있어 복습에 추가했어요."}`;
      if (lessonEnd) {
        const mastered = new Set((await getAllProgress()).filter((item) => item.status === "익힘").map((item) => item.key));
        const cleanSteps = lesson.steps.filter((item) => mastered.has(progressKey(training.openingId, item.id, training.side))).length;
        text += `\n실수 없이 푼 단계 ${cleanSteps}개`;
      }
      if (this.completedTraining === training) status.textContent = text;
      await this.refreshLessonList();
      await this.refreshReviewQueue();
      // A review step moves straight on; the identity check drops this if the user already started something else.
      const session = this.reviewSession;
      if (state.review && session && this.completedTraining === training) {
        // total counts only steps, so a due line record after the last step still gets its turn (and ends the session); endgame and puzzle records do not chain.
        const next = this.reviewQueue(await getAllProgress())[0];
        if (this.reviewSession !== session || this.completedTraining !== training) return;
        if (session.done < session.total || (next && !isStepProgress(next) && !isEndgameProgress(next) && !isPuzzleProgress(next))) await this.beginNextReview();
        else this.finishReviewSession();
      }
    } catch {
      if (this.completedTraining !== training) return;
      // No auto-chain after a failed save; a retry starts a fresh session, so done is never counted twice.
      if (state.review) this.endReviewSession();
      status.textContent = "진도를 저장하지 못했어요. 브라우저 저장소 설정을 확인해 주세요.";
    }
  }

  /** Remembers the lesson step on screen (this browser only, not part of backups); cleared when no lesson is open. */
  private saveLessonBookmark(): void {
    const training = this.training ?? this.completedTraining;
    const lesson = training?.lesson;
    try {
      if (!training || !lesson || lesson.review) localStorage.removeItem(LESSON_BOOKMARK);
      else localStorage.setItem(LESSON_BOOKMARK, JSON.stringify({ familyKey: lesson.familyKey, side: training.side, lessonIndex: lesson.lessonIndex, stepIndex: lesson.stepIndex, done: !this.training }));
    } catch { /* storage blocked: the lesson just does not resume */ }
  }

  /** After a reload: reopens the bookmarked step, or the one after it when that step was already finished. */
  private resumeLesson(): void {
    let mark: { familyKey?: unknown; side?: unknown; lessonIndex?: unknown; stepIndex?: unknown; done?: unknown } | null = null;
    try { mark = JSON.parse(localStorage.getItem(LESSON_BOOKMARK) ?? "null"); } catch { return; }
    const opening = this.selectedOpening();
    if (!mark || typeof mark.familyKey !== "string" || !Number.isInteger(mark.lessonIndex) || !Number.isInteger(mark.stepIndex)) return;
    if (this.training || this.ai || this.puzzle || this.practiceMode !== "lesson" || !opening || mark.side !== this.selectedSide() || familyKeyOf(opening, this.catalogs) !== mark.familyKey) return;
    const lessonIndex = mark.lessonIndex as number;
    const stepIndex = mark.stepIndex as number;
    const lesson = this.courseFor(mark.familyKey, mark.side as TrainingSide).course.lessons[lessonIndex];
    if (!lesson) return;
    if (!mark.done) this.startLessonStep(mark.familyKey, lessonIndex, stepIndex, false);
    else if (stepIndex + 1 < lesson.steps.length) this.startLessonStep(mark.familyKey, lessonIndex, stepIndex + 1, false);
    else void this.openLesson(mark.familyKey, lessonIndex + 1);
  }

  private restartLesson(): void {
    const state = (this.training ?? this.completedTraining)?.lesson;
    if (state) this.startLessonStep(state.familyKey, state.lessonIndex, 0, false);
  }

  private continueLesson(): void {
    const state = this.completedTraining?.lesson;
    if (!state) return;
    if (state.stepIndex + 1 < state.course.lessons[state.lessonIndex].steps.length) this.startLessonStep(state.familyKey, state.lessonIndex, state.stepIndex + 1, false);
    else if (state.course.lessons[state.lessonIndex + 1]) void this.openLesson(state.familyKey, state.lessonIndex + 1);
  }

  private playOpponent(): OpponentPlayback {
    const training = this.training;
    if (!training) return { motions: [] };
    const motions: PieceMotion[] = [];
    while (training.index < training.line.moves.length && this.game.turn !== training.side) {
      const uci = training.line.moves[training.index];
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const sourceRect = this.capturePieceRect(from);
      const rookMove = this.game.castlingRookMove(from, to);
      const rookSourceRect = rookMove ? this.capturePieceRect(rookMove.from) : null;
      const moved = this.game.move(from, to, uci[4] as PromotionPiece | undefined);
      if (!moved) { this.trainingMessage("수순을 불러오지 못했어요."); return { motions }; }
      motions.push({ to, sourceRect, rookMove, rookSourceRect });
      training.index += 1;
    }
    // The opponent's reasons join mine in the list (renderReasons); the coach only says whose turn it is.
    if (training.index >= training.line.moves.length) this.completeTraining(training);
    else if (motions.length) this.showCoachFeedback("info", "내 차례예요", "");
    return { motions };
  }

  private updateOpeningLesson(): void {
    const lesson = this.root.querySelector<HTMLElement>(".opening-lesson");
    const opening = this.selectedOpening();
    if (!lesson || !opening) return;
    const lineId = this.root.querySelector<HTMLSelectElement>("#line-select")?.value;
    const line = opening.lines.find((item) => item.lineId === lineId) ?? opening.lines[0];
    const side = this.root.querySelector<HTMLSelectElement>("#side-select")?.value as TrainingSide | undefined;
    lesson.textContent = `${opening.name} · ${line.title} · ${side === "b" ? "흑" : "백"}으로 연습\n${openingLesson(opening, side ?? "w")}`;
  }

  private cancelScheduledOpponentMove(stopEngine = false): void {
    this.opponentMoveGeneration += 1;
    if (this.opponentMoveTimer !== null) window.clearTimeout(this.opponentMoveTimer);
    this.opponentMoveTimer = null;
    if (stopEngine) this.botEngine?.stop();
  }

  private scheduleOpeningOpponentResponse(): void {
    this.cancelScheduledOpponentMove();
    const generation = this.opponentMoveGeneration;
    this.opponentMoveTimer = window.setTimeout(() => {
      this.opponentMoveTimer = null;
      if (generation !== this.opponentMoveGeneration || !this.training || this.training.offLine) return;
      const playback = this.playOpponent();
      this.renderPosition();
      playback.motions.forEach((motion) => {
        this.animatePieceMove(motion.to, motion.sourceRect);
        if (motion.rookMove) this.animatePieceMove(motion.rookMove.to, motion.rookSourceRect);
      });
    }, 380);
  }

  private scheduleFailureReply(wrongSan: string, expected: { move: string; reason: string } | null): void {
    this.cancelScheduledOpponentMove();
    const generation = this.opponentMoveGeneration;
    this.opponentMoveTimer = window.setTimeout(() => {
      this.opponentMoveTimer = null;
      void this.playFailureReply(generation, wrongSan, expected);
    }, 420);
  }

  private async playFailureReply(generation: number, wrongSan: string, expected: { move: string; reason: string } | null): Promise<void> {
    const training = this.training;
    if (generation !== this.opponentMoveGeneration || !training?.offLine) return;
    if (this.game.isGameOver) {
      this.showCoachFeedback("wrong", "이 수로 판이 끝났어요", `${wrongSan} 뒤 ${this.game.outcome}\n보드를 누르면 되돌려요.`);
      return;
    }
    const beforeFen = this.game.fen;
    try {
      const engine = this.botEngine ??= new EngineClient();
      const result = await engine.search(beforeFen, { movetime: 320 });
      if (generation !== this.opponentMoveGeneration || this.training !== training || !training.offLine || this.game.fen !== beforeFen) return;
      const uci = result.bestMove;
      if (!uci || uci === "(none)" || uci.startsWith("0000")) {
        this.showCoachFeedback("wrong", "상대 응수를 찾지 못했어요", "수 평가를 확인하세요.\n보드를 누르면 되돌려요.");
        return;
      }
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const promotion = uci[4] as PromotionPiece | undefined;
      const legal = this.game.legalMovesFrom(from).some((move) => move.to === to && (move.promotion ?? "") === (promotion ?? ""));
      if (!legal) return;
      const sourceRect = this.capturePieceRect(from);
      const rookMove = this.game.castlingRookMove(from, to);
      const rookSourceRect = rookMove ? this.capturePieceRect(rookMove.from) : null;
      const response = this.game.move(from, to, promotion);
      if (!response) return;
      training.offLineReplyPlayed = true;
      this.boardCue = [
        ...this.boardCue.filter((cue) => cue.kind === "wrong"),
        { kind: "refutation", from, to },
      ];
      this.renderPosition();
      this.animatePieceMove(to, sourceRect);
      if (rookMove) this.animatePieceMove(rookMove.to, rookSourceRect);
      const reason = this.refutationReason(response);
      const recommendation = expected ? `추천: ${expected.move.replace(/ \(.*\)$/, "")} · ` : ""; // squares were on the previous card; keeps this card to 3 lines
      this.showCoachFeedback("wrong", "상대의 강한 응수", `${wrongSan} 뒤 상대가 ${response.san}!\n${reason}\n${recommendation}보드를 누르면 되돌려요.`);
      this.announce(`상대 응수 ${response.san} · 보드를 누르면 실수 전으로 돌아가요.`);
    } catch {
      if (generation !== this.opponentMoveGeneration || this.training !== training || !training.offLine) return;
      const recommendation = expected ? `추천: ${expected.move}${expected.reason ? ` · ${expected.reason}` : ""}\n` : "";
      this.showCoachFeedback("wrong", "상대 응수를 불러오지 못했어요", `${recommendation}수 평가를 확인하세요.\n보드를 누르면 되돌려요.`);
    }
  }

  private refutationReason(move: Move): string {
    const names: Record<NonNullable<Move["captured"]>, string> = { p: "폰을", n: "나이트를", b: "비숍을", r: "룩을", q: "퀸을", k: "킹을" };
    if (move.san.includes("#")) return "체크메이트라 막을 수 없어요.";
    if (move.captured) return `${names[move.captured]} 잡아 이득을 챙겨요.`;
    if (move.san.includes("+")) return "체크로 킹을 몰아요.";
    if (move.flags.includes("k") || move.flags.includes("q")) return "캐슬링으로 킹을 지키며 대응해요.";
    return "가장 강한 응수예요.";
  }

  // Listeners live on the persistent board container because renderPosition() rebuilds its children.
  /** Square input is delegated: squares are replaced by renderPosition, so per-square listeners would be lost. */
  private wireBoardInput(): void {
    const squareOf = (event: Event) => (event.target as Element | null)?.closest<HTMLElement>(".board-square") ?? null;
    let suppressClick = false;
    this.boardElement.addEventListener("click", (event) => {
      if (suppressClick) return; // the click that ends a drag is not a second input
      const cell = squareOf(event);
      if (cell) this.handleSquareClick(cell.dataset.square as Square);
    });
    // The app draws the carried piece itself. The browser's native drag image stopped rendering on a long-open tab and a reload did not bring it back.
    // shortcut: mouse and pen only, touch keeps tap-tap so the page still scrolls; upgrade with touch-action:none on the board.
    let drag: { from: Square; id: number; x: number; y: number; ghost: HTMLImageElement | null } | null = null;
    const place = (ghost: HTMLImageElement, event: PointerEvent) => {
      ghost.style.transform = `translate(${event.clientX - ghost.width / 2}px, ${event.clientY - ghost.height / 2}px)`;
    };
    const finish = (event: PointerEvent, drop: boolean) => {
      if (!drag || event.pointerId !== drag.id) return;
      const { from, ghost } = drag;
      drag = null;
      if (!ghost) return; // never left the square: the click handler takes it
      ghost.remove();
      this.dragging = null;
      this.boardElement.classList.remove("is-dragging");
      suppressClick = true;
      window.setTimeout(() => { suppressClick = false; }, 0);
      const under = drop ? document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(".board-square") : null;
      const to = under && this.boardElement.contains(under) ? under.dataset.square as Square : from;
      if (to !== from) {
        this.droppedByDrag = true;
        try { this.tryMove(from, to); } finally { this.droppedByDrag = false; }
      }
      if (this.selected === from) {
        this.clearSelection();
        this.renderPosition();
      }
      this.boardElement.querySelector(".is-drag-source")?.classList.remove("is-drag-source");
    };
    this.boardElement.addEventListener("pointerdown", (event) => {
      if (drag || event.button !== 0 || !event.isPrimary || event.pointerType === "touch" || this.inputLocked) return;
      const cell = squareOf(event);
      if (cell?.dataset.grab === "true") drag = { from: cell.dataset.square as Square, id: event.pointerId, x: event.clientX, y: event.clientY, ghost: null };
    });
    this.boardElement.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (!drag.ghost) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return; // a shaky click is still a click
        const source = this.boardElement.querySelector<HTMLImageElement>(`.board-square[data-square="${drag.from}"] .piece-image`);
        if (!source) { drag = null; return; }
        const bounds = source.getBoundingClientRect();
        const ghost = source.cloneNode() as HTMLImageElement;
        ghost.className = "piece-ghost";
        ghost.alt = "";
        ghost.width = bounds.width;
        ghost.height = bounds.height;
        document.body.append(ghost);
        drag.ghost = ghost;
        this.dragging = drag.from;
        this.selectPiece(drag.from);
        this.updateSelectionHighlights();
        this.boardElement.classList.add("is-dragging");
        this.boardElement.setPointerCapture(event.pointerId); // keep following the pointer outside the board
      }
      place(drag.ghost, event);
    });
    this.boardElement.addEventListener("pointerup", (event) => finish(event, true));
    this.boardElement.addEventListener("pointercancel", (event) => finish(event, false));
    this.boardElement.addEventListener("lostpointercapture", (event) => finish(event, false));
  }

  private wireUserMarks(): void {
    const squareOf = (event: Event) => (event.target as Element | null)?.closest<HTMLElement>("[data-square]")?.dataset.square as Square | undefined;
    this.boardElement.addEventListener("contextmenu", (event) => { if (event.button === 2) event.preventDefault(); });
    this.boardElement.addEventListener("pointerdown", (event) => {
      if (event.button === 2) { this.markStart = squareOf(event) ?? null; return; }
      if (event.button === 0 && this.userMarks.length) {
        this.userMarks = [];
        this.boardElement.querySelector(".user-marks")?.remove(); // no re-render: it would swallow the click
      }
    });
    const cancelMark = () => { this.markStart = null; };
    this.boardElement.addEventListener("pointercancel", cancelMark);
    this.boardElement.addEventListener("pointerleave", cancelMark);
    this.boardElement.addEventListener("pointerup", (event) => {
      if (event.button !== 2) return;
      const from = this.markStart;
      this.markStart = null;
      const to = squareOf(event);
      if (!from || !to) return;
      const color = markColor(event);
      this.userMarks = toggleMark(this.userMarks, from === to ? { kind: "circle", square: to, color } : { kind: "arrow", from, to, color });
      this.boardElement.querySelector(".user-marks")?.remove();
      this.boardElement.insertAdjacentHTML("beforeend", this.userMarksSvg(this.shownFilesNow(), this.shownRanksNow()));
    });
  }

  private shownFilesNow(): string[] {
    return this.boardElement.querySelector<HTMLElement>(".board-square")?.dataset.square?.[0] === "h" ? [...files].reverse() : files;
  }

  private shownRanksNow(): number[] {
    return this.boardElement.querySelector<HTMLElement>(".board-square")?.dataset.square?.[1] === "1" ? [...ranks].reverse() : ranks;
  }

  private userMarksSvg(shownFiles: string[], shownRanks: number[]): string {
    if (!this.userMarks.length) return "";
    const center = (square: Square) => [shownFiles.indexOf(square[0]) + 0.5, shownRanks.indexOf(Number(square[1])) + 0.5] as const;
    const shapes = this.userMarks.map((mark) => {
      if (mark.kind === "circle") {
        const [cx, cy] = center(mark.square);
        return `<circle class="user-mark-circle mark-${mark.color}" cx="${cx}" cy="${cy}" r="0.44"/>`;
      }
      const [x1, y1] = center(mark.from);
      const [x2, y2] = center(mark.to);
      const length = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / length;
      const uy = (y2 - y1) / length;
      const tipX = x2 - ux * 0.12;
      const tipY = y2 - uy * 0.12;
      const baseX = tipX - ux * 0.3;
      const baseY = tipY - uy * 0.3;
      const wing = 0.17;
      const shaft = `M${(x1 + ux * 0.2).toFixed(3)} ${(y1 + uy * 0.2).toFixed(3)} L${baseX.toFixed(3)} ${baseY.toFixed(3)}`;
      const head = `M${tipX.toFixed(3)} ${tipY.toFixed(3)} L${(baseX - uy * wing).toFixed(3)} ${(baseY + ux * wing).toFixed(3)} L${(baseX + uy * wing).toFixed(3)} ${(baseY - ux * wing).toFixed(3)} Z`;
      return `<g class="user-mark-arrow mark-${mark.color}"><path class="user-mark-shaft" d="${shaft}"/><path class="user-mark-head" d="${head}"/></g>`;
    }).join("");
    return `<svg class="board-annotation user-marks" viewBox="0 0 8 8" aria-hidden="true">${shapes}</svg>`;
  }

  private boardCueSvg(shownFiles: string[], shownRanks: number[]): string {
    const arrowCues = this.boardCue.filter((cue) => cue.kind === "refutation" || cue.kind === "hint" || cue.kind === "plan" || cue.kind === "pin");
    if (!arrowCues.length) return "";
    const defs: string[] = [];
    const arrows = arrowCues.map((cue, index) => {
      const x1 = shownFiles.indexOf(cue.from[0]) + 0.5;
      const y1 = shownRanks.indexOf(Number(cue.from[1])) + 0.5;
      const x2 = shownFiles.indexOf(cue.to[0]) + 0.5;
      const y2 = shownRanks.indexOf(Number(cue.to[1])) + 0.5;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const length = Math.hypot(dx, dy);
      if (!length) return "";
      const unitX = dx / length;
      const unitY = dy / length;
      const normalX = -unitY;
      const normalY = unitX;
      const startX = x1 + unitX * 0.16;
      const startY = y1 + unitY * 0.16;
      const tipX = x2 - unitX * 0.43;
      const tipY = y2 - unitY * 0.43;
      const shaftEndX = tipX - unitX * 0.16;
      const shaftEndY = tipY - unitY * 0.16;
      const baseX = tipX - unitX * 0.18;
      const baseY = tipY - unitY * 0.18;
      const wing = 0.095;
      const leftX = baseX + normalX * wing;
      const leftY = baseY + normalY * wing;
      const rightX = baseX - normalX * wing;
      const rightY = baseY - normalY * wing;
      const gradientId = `coach-mint-gradient-${index}`;
      const path = `M${startX.toFixed(3)} ${startY.toFixed(3)} L${shaftEndX.toFixed(3)} ${shaftEndY.toFixed(3)}`;
      const [pale, deep] = cue.kind === "plan" ? ["#b9d8ff", "#3f8cf0"] : cue.kind === "pin" ? ["#ffc2bd", "#e5484d"] : ["#a2f2e4", "#25cbb2"]; // a plan is blue, a forbidding attack red, a hint mint
      defs.push(`<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${startX}" y1="${startY}" x2="${tipX}" y2="${tipY}"><stop offset="0%" stop-color="${pale}" stop-opacity="0.55"/><stop offset="100%" stop-color="${deep}" stop-opacity="0.98"/></linearGradient>`);
      return `<g class="coach-mint-arrow${cue.kind === "plan" || cue.kind === "pin" ? ` is-${cue.kind}` : ""}"><path class="coach-mint-arrow-glow" d="${path}"/><path class="coach-mint-arrow-shaft" d="${path}" stroke="url(#${gradientId})"/><path class="coach-mint-arrow-head" d="M${tipX.toFixed(3)} ${tipY.toFixed(3)} L${leftX.toFixed(3)} ${leftY.toFixed(3)} Q${baseX.toFixed(3)} ${baseY.toFixed(3)} ${rightX.toFixed(3)} ${rightY.toFixed(3)} Z" fill="url(#${gradientId})"/></g>`;
    }).join("");
    return `<svg class="board-annotation" viewBox="0 0 8 8" aria-hidden="true"><defs>${defs.join("")}</defs>${arrows}</svg>`;
  }

  private rollbackTrainingMistake(): void {
    const training = this.training;
    if (!training?.offLine) return;
    this.leaveWhatIf(); // "내 차례로 되돌리기" pressed mid what-if: first back to the lesson's own position
    this.cancelScheduledOpponentMove(true);
    this.analysisGeneration += 1;
    this.pendingAnalysis = null;
    this.analysisEngine?.stop();
    rewindTraining(this.game, training);
    this.boardCue = [];
    this.showTrainingActions(false);
    this.clearSelection();
    this.renderPosition();
    this.showCoachFeedback("info", "다시 두어 보세요", "수를 물렀어요. 추천 수를 두면 돼요.");
    this.announce("방금 둔 수를 물렀어요. 다시 둘 차례예요.");
  }

  private showCoachFeedback(state: CoachState, title: string, message: string): void {
    const panel = this.root.querySelector<HTMLElement>(".review-coach");
    if (!panel) return;
    panel.hidden = false;
    panel.dataset.state = state;
    const icon = panel.querySelector<HTMLElement>(".coach-icon")!;
    if (state === "good" || state === "alternative") icon.innerHTML = state === "good" ? RETRY_ICON : BOOK_ICON;
    else icon.textContent = state === "wrong" ? "×" : state === "correct" ? "✓" : state === "hint" ? "✦" : "♟\uFE0E";
    // Every coach message of a running review step carries the session position.
    const session = this.training?.lesson?.review ? this.reviewSession : null;
    panel.querySelector<HTMLElement>(".coach-title")!.textContent = session ? `복습 ${session.done + 1}/${session.total} · ${title}` : title;
    panel.querySelector<HTMLElement>(".coach-copy")!.textContent = message;
  }

  private trainingMessage(message: string): void { this.showCoachFeedback("info", "오프닝 연습", message); }
  private showTrainingActions(show: boolean): void {
    this.root.querySelector<HTMLElement>(".training-actions")!.hidden = !show;
    this.root.querySelector<HTMLElement>(".training-actions .restart-lesson")!.hidden = !this.training?.lesson;
  }

  private showCompletionActions(show: boolean): void {
    this.root.querySelector<HTMLElement>(".completion-actions")!.hidden = !show;
    // Line completion keeps its own buttons; completeLessonStep swaps in the lesson block afterwards.
    this.root.querySelector<HTMLElement>(".lesson-completion")!.hidden = true;
    this.root.querySelector<HTMLElement>(".repeat-completed-line")!.hidden = false;
  }

  private completeTraining(training: NonNullable<Board["training"]>): void {
    if (training.lesson) { this.completeLessonStep(training); return; }
    const opening = this.openingFor(training);
    this.completedTraining = training;
    this.nextOpeningLine = findNextOpeningLine(this.availableOpenings, training.openingId, training.line);
    this.training = null;
    this.showTrainingActions(false);
    this.showCompletionActions(true);

    const nextButton = this.root.querySelector<HTMLButtonElement>(".next-opening-line")!;
    if (this.nextOpeningLine) {
      const next = this.nextOpeningLine;
      nextButton.hidden = false;
      nextButton.textContent = `다음 전개 연습 · ${next.opening.eco} ${next.opening.name} · ${next.line.title}`;
      nextButton.title = `${next.opening.name} · ${next.line.title}`;
    } else {
      nextButton.hidden = true;
      nextButton.textContent = "";
    }
    const completionStatus = this.root.querySelector<HTMLElement>(".completion-status")!;
    completionStatus.textContent = this.nextOpeningLine
      ? `${opening?.name ?? "오프닝"} · ${training.line.title} 완료\n다음 전개: ${this.nextOpeningLine.opening.eco} ${this.nextOpeningLine.opening.name}`
      : `${opening?.name ?? "오프닝"} · ${training.line.title} 완료\n이어지는 라인이 없어요.`;
    this.showCoachFeedback("correct", "오프닝 수순 완료", `${opening?.name ?? "오프닝"} · ${training.line.title}\n${this.nextOpeningLine ? `다음 전개: ${this.nextOpeningLine.opening.eco} ${this.nextOpeningLine.opening.name} · ${this.nextOpeningLine.line.title}` : "끝까지 연습했어요."}`);
    this.announce("오프닝 수순 연습이 끝났어요.");
    void this.saveTrainingResult(training);
  }

  private continueToNextOpeningLine(): void {
    const completed = this.completedTraining;
    const next = this.nextOpeningLine;
    if (!completed || !next) return;
    this.clearReviewContext();

    this.cancelScheduledOpponentMove(true);
    this.analysisGeneration += 1;
    this.pendingAnalysis = null;
    this.analysisEngine?.stop();
    while (this.game.history.length > next.commonPrefixLength) {
      if (!this.game.undo()) break;
    }

    this.root.querySelector<HTMLSelectElement>("#stage-select")!.value = "all";
    this.root.querySelector<HTMLInputElement>("#opening-search")!.value = "";
    this.refreshOpeningOptions(next.opening.openingId);
    this.root.querySelector<HTMLSelectElement>("#line-select")!.value = next.line.lineId;
    this.root.querySelector<HTMLSelectElement>("#side-select")!.value = completed.side;
    this.boardOrientation = completed.side;
    this.completedTraining = null;
    this.nextOpeningLine = null;
    this.training = {
      openingId: next.opening.openingId,
      line: next.line,
      side: completed.side,
      index: next.commonPrefixLength,
      offLine: false,
      offLineReplyPlayed: false,
      usedHint: false,
    };
    this.boardCue = [];
    this.showTrainingActions(false);
    this.showCompletionActions(false);
    this.clearSelection();
    this.updateOpeningLesson();
    void saveSetting("openingId", next.opening.openingId);
    void saveSetting("lineId", next.line.lineId);
    void saveSetting("side", completed.side);
    this.trainingMessage(`${next.opening.eco} ${next.opening.name} · ${next.line.title}\n공통 수순에서 이어서 연습해요.`);
    this.renderPosition();
    if (this.game.turn !== completed.side) this.scheduleOpeningOpponentResponse();
  }

  private repeatCompletedTraining(): void {
    const completed = this.completedTraining;
    if (!completed) return;
    this.root.querySelector<HTMLSelectElement>("#stage-select")!.value = "all";
    this.root.querySelector<HTMLInputElement>("#opening-search")!.value = "";
    this.refreshOpeningOptions(completed.openingId);
    this.root.querySelector<HTMLSelectElement>("#line-select")!.value = completed.line.lineId;
    this.root.querySelector<HTMLSelectElement>("#side-select")!.value = completed.side;
    this.startTraining();
  }

  private async saveTrainingResult(training: NonNullable<Board["training"]>): Promise<void> {
    try {
      const key = progressKey(training.openingId, training.line.lineId, training.side);
      const previous = await getProgress(key);
      await saveProgress(recordPractice(previous, training.openingId, training.line.lineId, training.side, !training.usedHint));
      if (this.completedTraining === training) {
        const status = this.root.querySelector<HTMLElement>(".completion-status")!;
        status.textContent = training.usedHint
          ? "완료! 힌트 없이 다시 하면 익힘 진도가 쌓여요."
          : "완료! 힌트 없이 두 번 연속 완료하면 익힘이에요.";
      }
      await this.refreshProgress();
      await this.refreshReviewQueue();
    } catch {
      if (this.completedTraining === training) {
        this.root.querySelector<HTMLElement>(".completion-status")!.textContent = "진도를 저장하지 못했어요. 브라우저 저장소 설정을 확인해 주세요.";
      }
    }
  }

  private async refreshProgress(): Promise<void> {
    const openingId = this.root.querySelector<HTMLSelectElement>("#opening-select")!.value;
    const side = this.root.querySelector<HTMLSelectElement>("#side-select")!.value as TrainingSide;
    const opening = this.availableOpenings.find((item) => item.openingId === openingId);
    if (!opening) return;
    const summary = this.root.querySelector<HTMLElement>(".progress-summary")!;
    try {
      const lineId = this.root.querySelector<HTMLSelectElement>("#line-select")?.value || opening.lines[0].lineId;
      const progress = await getProgress(progressKey(openingId, lineId, side));
      if (this.root.querySelector<HTMLSelectElement>("#opening-select")!.value !== openingId || this.root.querySelector<HTMLSelectElement>("#side-select")!.value !== side) return;
      const due = progress?.nextReviewAt ? ` · 다음 복습 ${new Date(progress.nextReviewAt).toLocaleDateString("ko-KR")}` : "";
      summary.textContent = `${side === "w" ? "백" : "흑"} 진도: ${statusAt(progress)}${due}`;
    } catch { summary.textContent = "진도 저장소를 사용할 수 없습니다."; }
  }

  private selectedOpening(): Opening | undefined {
    const id = this.root.querySelector<HTMLSelectElement>("#opening-select")?.value;
    return this.availableOpenings.find((opening) => opening.openingId === id);
  }

  private refreshLines(preferredLineId?: string): void {
    const select = this.root.querySelector<HTMLSelectElement>("#line-select");
    const opening = this.selectedOpening();
    if (!select || !opening) return;
    const prior = preferredLineId ?? select.value;
    select.replaceChildren(...opening.lines.map((line) => {
      const option = document.createElement("option"); option.value = line.lineId; option.textContent = line.title; return option;
    }));
    select.value = opening.lines.some((line) => line.lineId === prior) ? prior : opening.lines[0].lineId;
    const shown = this.openingLabel(opening);
    this.root.querySelector<HTMLElement>(".opening-picker-name")!.textContent = shown.name;
    this.root.querySelector<HTMLElement>(".opening-picker-meta")!.textContent = shown.meta;
    this.root.querySelectorAll<HTMLElement>(".opening-option").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.key === shown.key)));
    this.updateOpeningLesson();
    void this.refreshLessonList();
  }

  /** In lesson mode an opening stands for its whole family: every variation of a family leads to the same lessons. */
  private openingLabel(opening: Opening): { name: string; meta: string; key: string } {
    const family = this.practiceMode === "lesson" ? this.families.get(familyKeyOf(opening, this.catalogs)) : undefined;
    if (!family) return { name: opening.name, meta: `${opening.eco} · ${opening.stage}`, key: opening.openingId };
    // The count is what this colour actually studies; the family's variation count is far larger and says little about it.
    return { name: family.label, meta: `${family.opening.stage} · 레슨 ${this.courseFor(family.key, this.selectedSide()).course.lessons.length}개`, key: family.key };
  }

  private refreshOpeningOptions(preferredOpeningId?: string): void {
    const select = this.root.querySelector<HTMLSelectElement>("#opening-select");
    if (!select) return;
    const current = preferredOpeningId ?? select.value;
    const stage = this.root.querySelector<HTMLSelectElement>("#stage-select")!.value;
    const query = this.root.querySelector<HTMLInputElement>("#opening-search")!.value.trim();
    const order = this.root.querySelector<HTMLSelectElement>("#opening-sort")!.value as OpeningSort;
    const inStage = (opening: Opening) => stage === "all" || opening.stage === stage;
    const hits = this.availableOpenings.filter((opening) => matchesOpeningQuery(opening, query));
    // Lesson mode lists one row per family; a search for any variation finds its family.
    const hitFamilies = this.practiceMode === "lesson" ? new Set(hits.map((opening) => familyKeyOf(opening, this.catalogs))) : null;
    const matches = sortOpenings(hitFamilies ? [...this.families.values()].filter((family) => !family.stub && hitFamilies.has(family.key)).map((family) => family.opening).filter(inStage) : hits.filter(inStage), order);
    const openings = matches.slice(0, 250);
    const kept = this.availableOpenings.find((opening) => opening.openingId === current) ?? openings[0] ?? this.availableOpenings[0];
    this.root.querySelector<HTMLElement>(".opening-results")!.textContent = !matches.length ? "맞는 오프닝이 없어요." : matches.length > 250 ? "250개까지만 보여요. 검색해서 좁혀 보세요." : "";
    // The hidden select always holds the chosen opening, so filtering the list never changes the selection.
    select.replaceChildren(...[...new Set(kept ? [kept, ...openings] : openings)].map((opening) => new Option(opening.name, opening.openingId)));
    select.value = kept?.openingId ?? "";
    this.root.querySelector<HTMLElement>(".opening-list")!.replaceChildren(...openings.map((opening) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "opening-option";
      const shown = this.openingLabel(opening);
      button.dataset.id = opening.openingId;
      button.dataset.key = shown.key;
      const name = document.createElement("span");
      name.className = "opening-option-name";
      name.textContent = shown.name;
      const meta = document.createElement("span");
      meta.className = "opening-option-meta";
      meta.textContent = shown.meta;
      button.append(name, meta);
      return button;
    }));
    this.refreshLines();
    void this.refreshProgress();
  }

  private async loadOpenings(preferredOpeningId?: string): Promise<void> {
    const select = this.root.querySelector<HTMLSelectElement>("#opening-select");
    if (!select) return;
    try {
      const { loadLichessCatalog, mergeOpeningCatalog } = await import("../openings/lichessCatalog");
      const lichess = await loadLichessCatalog();
      const saved = (await getAllOpenings()).filter(isUserOpening);
      const merged = new Map([...mergeOpeningCatalog(catalog.openings, lichess), ...saved].map((opening) => [opening.openingId, opening]));
      this.availableOpenings = [...merged.values()];
      this.catalogs = { curated: catalog.openings, lichess, saved };
      this.families = groupFamilies(sortOpenings(this.availableOpenings, "popularity"), this.catalogs);
      this.courses.clear();
      this.refreshOpeningOptions(preferredOpeningId);
    } catch {
      this.availableOpenings = [...catalog.openings];
      this.catalogs = { curated: catalog.openings, lichess: [], saved: [] };
      this.families = groupFamilies(this.availableOpenings, this.catalogs);
      this.courses.clear();
      this.refreshOpeningOptions();
    }
  }

  private async loadSettings(): Promise<void> {
    await this.loadOpenings();
    try {
      const { settings } = await getAppData();
      const values = new Map(settings.map((item) => [item.key, item.value]));
      const opening = values.get("openingId");
      const side = values.get("side");
      const difficulty = values.get("difficulty");
      const mode = values.get("practiceMode");
      if (mode === "lesson" || mode === "line") this.applyPracticeMode(mode);
      if (typeof opening === "string" && this.availableOpenings.some((item) => item.openingId === opening)) this.root.querySelector<HTMLSelectElement>("#opening-select")!.value = opening;
      this.root.querySelector<HTMLSelectElement>("#stage-select")!.value = "all";
      this.refreshOpeningOptions(typeof opening === "string" ? opening : undefined);
      this.refreshLines(typeof values.get("lineId") === "string" ? values.get("lineId") as string : undefined);
      if (side === "w" || side === "b") {
        this.root.querySelector<HTMLSelectElement>("#side-select")!.value = side;
        // Assigning .value fires no change event, so turn the idle board here or it stays on white under a pressed 흑 button.
        if (!this.training && !this.ai && !this.puzzle) { this.boardOrientation = side; this.renderPosition(); }
      }
      // Earlier list refreshes ran with the default side and bail out once it changes, so rebuild for the restored side.
      this.refreshOpeningOptions();
      if (typeof difficulty === "string" && difficulties.some((item) => item.id === difficulty)) this.root.querySelector<HTMLSelectElement>("#difficulty-select")!.value = difficulty;
      this.updateOpeningLesson();
      await this.refreshProgress();
      await this.refreshReviewQueue();
    } catch { /* Local defaults remain usable if settings cannot be read. */ }
  }

  private async refreshReviewQueue(): Promise<void> {
    try {
      const records = await getAllProgress();
      await this.loadPuzzleOwners(records);
      const queue = this.reviewQueue(records);
      this.root.querySelector<HTMLElement>(".review-summary")!.textContent = queue.length ? `오늘 복습할 항목 ${queue.length}개` : "오늘 예정된 복습이 없습니다.";
      this.root.querySelector<HTMLButtonElement>(".review-next")!.disabled = queue.length === 0;
    } catch {
      this.root.querySelector<HTMLElement>(".review-summary")!.textContent = "복습 목록을 불러오지 못했습니다.";
      this.root.querySelector<HTMLButtonElement>(".review-next")!.disabled = true;
    }
  }

  private async beginNextReview(): Promise<void> {
    const generation = ++this.reviewGeneration;
    try {
      const records = await getAllProgress();
      await this.loadPuzzleOwners(records);
      const queue = this.reviewQueue(records);
      if (generation !== this.reviewGeneration) return;
      const next = queue[0];
      if (!next) { this.finishReviewSession(); await this.refreshReviewQueue(); return; }
      if (isPuzzleProgress(next)) {
        const id = puzzleIdOf(next);
        if (id?.startsWith("lichess:")) {
          if (!this.puzzleOwners.has(id)) return;
          const started = this.startPack(id);
          const after = this.reviewGeneration; // startPack bumps it synchronously; a later bump means the review was abandoned
          void started.then(() => {
            const pack = this.puzzle?.pack?.puzzle;
            if (after === this.reviewGeneration && pack?.id === id) this.showReviewContext(next, queue.length, `${THEME_LABELS[pack.theme]} 퍼즐`, `레이팅 ${pack.rating}`, pack.side);
          });
          return;
        }
        const found = id ? this.puzzleList.find((item) => item.id === id) : undefined;
        if (found) {
          this.startPuzzle(found.id);
          if (this.puzzle?.puzzle.id === found.id && !this.puzzle.pack) this.showReviewContext(next, queue.length, "내 실수 퍼즐", `${found.primary} · ${new Date(found.playedAt).toLocaleDateString("ko-KR")}`, found.side);
        }
        return;
      }
      if (isEndgameProgress(next)) {
        const id = endgameDrillId(next);
        const drill = id ? drillById(id) : undefined;
        if (id && drill) {
          this.startDrill(id);
          if (this.ai?.drill?.id === id) this.showReviewContext(next, queue.length, drill.title, DRILL_GROUPS[drill.group], drill.side);
          return;
        }
      }
      if (isStepProgress(next)) { this.beginStepReview(next, queue.filter(isStepProgress).length, queue.length); return; }
      // A line record ends the session and runs the unchanged line path in line-practice mode.
      this.stopLessonStep();
      const opening = this.availableOpenings.find((item) => item.openingId === next.openingId);
      if (!opening || !opening.lines.some((line) => line.lineId === next.lineId)) {
        this.root.querySelector<HTMLElement>(".review-summary")!.textContent = "복습 데이터와 일치하는 오프닝이 없습니다. 백업에서 오프닝을 복원해 주세요.";
        return;
      }
      this.root.querySelector<HTMLSelectElement>("#stage-select")!.value = "all";
      this.root.querySelector<HTMLInputElement>("#opening-search")!.value = "";
      this.refreshOpeningOptions(opening.openingId);
      this.root.querySelector<HTMLSelectElement>("#line-select")!.value = next.lineId;
      this.root.querySelector<HTMLSelectElement>("#side-select")!.value = next.side;
      void saveSetting("openingId", next.openingId); void saveSetting("lineId", next.lineId); void saveSetting("side", next.side);
      if (this.practiceMode !== "line") { this.applyPracticeMode("line"); void saveSetting("practiceMode", "line"); }
      this.startTraining();
      if (this.training?.openingId === opening.openingId && this.training.line.lineId === next.lineId) this.showReviewContext(next, queue.length, opening.name, this.training.line.title, next.side);
    } catch {
      this.root.querySelector<HTMLElement>(".review-summary")!.textContent = "복습을 시작하지 못했습니다.";
    }
  }

  /** Runs one step record in lesson mode; the queue filter guarantees the step is still in its course. */
  private beginStepReview(next: LineProgress, queueLength: number, remaining: number): void {
    const familyKey = next.openingId.slice("family:".length);
    const found = findStep(this.courseFor(familyKey, next.side).course, next.lineId);
    if (!found) return;
    const sideSelect = this.root.querySelector<HTMLSelectElement>("#side-select")!;
    if (sideSelect.value !== next.side) { sideSelect.value = next.side; void saveSetting("side", next.side); this.updateOpeningLesson(); void this.refreshProgress(); }
    if (this.practiceMode !== "lesson") void saveSetting("practiceMode", "lesson");
    this.applyPracticeMode("lesson");
    this.reviewSession ??= { total: queueLength, done: 0 };
    this.startLessonStep(familyKey, found.lesson.index, found.lesson.steps.indexOf(found.step), true);
    if (this.training?.lesson && this.training.openingId === next.openingId && this.training.line.lineId === next.lineId && found.step.openingName) {
      this.showReviewContext(next, remaining, found.step.openingName, `레슨 ${found.lesson.index + 1} · ${found.lesson.steps.indexOf(found.step) + 1}/${found.lesson.steps.length}단계`, next.side);
    }
  }

  private reviewContextInput: { item: LineProgress; remaining: number; title: string; where: string; side: TrainingSide } | null = null;

  /** Captures the shown card for one review item, so a retry of that same item can put it back after the restart clears it. */
  private keepReviewContext(openingId: string): () => void {
    const keep = this.reviewContextInput;
    return () => { if (keep?.item.openingId === openingId) this.showReviewContext(keep.item, keep.remaining, keep.title, keep.where, keep.side); };
  }

  private showReviewContext(item: LineProgress, remaining: number, title: string, where: string, side: TrainingSide): void {
    this.reviewContextInput = { item, remaining, title, where, side };
    const text = reviewContextText({ remaining, title, where, side, reason: reviewReason(item) });
    const card = this.root.querySelector<HTMLElement>(".review-context")!;
    (["head", "title", "meta", "reason"] as const).forEach((part) => {
      const line = card.querySelector<HTMLElement>(`.review-context-${part}`)!;
      line.textContent = text[part];
      line.hidden = !text[part];
    });
    card.hidden = false;
  }

  private clearReviewContext(): void {
    const card = this.root.querySelector<HTMLElement>(".review-context");
    this.reviewContextInput = null;
    if (!card) return;
    card.hidden = true;
    card.querySelectorAll("p").forEach((line) => { line.textContent = ""; });
  }

  private finishReviewSession(): void {
    this.clearReviewContext();
    const session = this.reviewSession;
    if (!session) return;
    this.reviewSession = null;
    this.showCoachFeedback("correct", "복습 완료", `오늘 복습 ${session.done}개를 마쳤어요.`);
    this.announce("오늘 복습을 마쳤어요.");
  }

  private resetForAIGame(): void {
    this.endReviewSession();
    this.cancelAI();
    this.analysisGeneration += 1;
    this.pendingAnalysis = null;
    this.training = null;
    this.completedTraining = null;
    this.nextOpeningLine = null;
    this.boardCue = [];
    this.showTrainingActions(false);
    this.showCompletionActions(false);
  }

  /** Starts a new AI game, or picks a saved unfinished one back up where it stopped. */
  private startAI(resume?: SavedGame): void {
    this.resetForAIGame();
    this.game.reset(); this.userMarks = [];
    for (const { uci } of (resume && replayPgn(resume.pgn)?.moves) || []) this.game.move(uci.slice(0, 2) as Square, uci.slice(2, 4) as Square, uci[4] as PromotionPiece | undefined);
    this.clearSelection();
    const side = resume?.side ?? this.root.querySelector<HTMLSelectElement>("#ai-side-select")!.value as TrainingSide;
    this.boardOrientation = side;
    const difficulty = resume?.difficulty ?? this.root.querySelector<HTMLSelectElement>("#difficulty-select")!.value;
    this.ai = { side, difficulty, thinking: false, openingId: "", lineId: "", startPly: resume?.startPly ?? 0, gameId: resume?.id ?? crypto.randomUUID() };
    this.botEngine ??= new EngineClient();
    this.analysisEngine ??= new EngineClient();
    this.clearEvaluation();
    this.root.querySelector<HTMLElement>(".review-coach")!.hidden = true;
    this.aiMessage(resume ? "저장된 대국을 이어서 둬요." : "처음부터 AI와 대국해요."); this.announce(resume ? "저장된 대국을 이어서 둬요." : "새 AI 대국을 시작했어요.");
    this.renderPosition();
    if (this.game.turn !== side) void this.playAI();
  }

  /** Asks the full-strength engine for the best move and marks only its piece, like the lesson hint. */
  private async showAIHint(): Promise<void> {
    const ai = this.ai;
    if (!ai || ai.thinking || this.game.isGameOver || this.game.turn !== ai.side || !this.botEngine) return;
    const fen = this.game.fen;
    // The second press must reveal the same move, so reuse the first answer instead of searching again.
    if (this.aiHint?.fen === fen) { this.showHint(this.aiHint.uci); return; }
    this.showCoachFeedback("info", "힌트를 찾는 중…", "");
    try {
      const { bestMove } = await this.botEngine.search(fen, { movetime: 500 });
      if (this.ai !== ai || this.game.fen !== fen || !bestMove || bestMove === "(none)") return;
      if (ai.drill) ai.drill.usedHelp = true;
      this.aiHint = { fen, uci: bestMove };
      this.showHint(bestMove);
    } catch {
      if (this.ai === ai) this.showCoachFeedback("info", "힌트를 가져오지 못했어요", "잠시 뒤 다시 시도해 주세요.");
    }
  }

  private async playAI(): Promise<void> {
    const ai = this.ai;
    if (!ai || !this.botEngine || this.game.isGameOver) return;
    const generation = ++this.gameGeneration;
    ai.thinking = true;
    this.analysisEngine?.stop();
    this.aiMessage("AI가 다음 수를 생각하고 있습니다…");
    const level = difficulties.find((item) => item.id === ai.difficulty) ?? difficulties[0];
    try {
      const result = await this.botEngine.search(this.game.fen, { elo: level.elo, skill: level.skill, multiPV: level.multiPV, movetime: 700 });
      if (this.ai !== ai || generation !== this.gameGeneration) return;
      const candidates = result.lines.map((line) => line.moves[0]).filter(Boolean);
      const uci = level.weights.length ? (chooseCandidate(candidates, level.weights) ?? result.bestMove) : result.bestMove;
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const sourcePieceRect = this.capturePieceRect(from);
      const rookMove = this.game.castlingRookMove(from, to);
      const rookSourceRect = rookMove ? this.capturePieceRect(rookMove.from) : null;
      const move = this.game.move(from, to, uci[4] as PromotionPiece | undefined);
      if (!move) throw new Error("엔진이 둘 수 없는 수를 반환했습니다.");
      ai.thinking = false;
      this.clearSelection();
      this.renderPosition();
      this.animatePieceMove(move.to, sourcePieceRect);
      if (rookMove) this.animatePieceMove(rookMove.to, rookSourceRect);
      this.aiMessage(this.game.isGameOver ? this.game.outcome : `AI가 ${move.san}을 두었습니다.`);
      this.announce(this.game.isGameOver ? this.game.outcome : `AI ${move.san} · 당신의 차례`);
      this.checkDrill();
      if (this.pendingAnalysis) void this.analyzeMove(this.pendingAnalysis);
      void this.saveAiGame();
    } catch (error) {
      if (this.ai !== ai || generation !== this.gameGeneration) return;
      ai.thinking = false;
      this.aiMessage(error instanceof Error ? error.message : "엔진을 실행하지 못했습니다.");
      this.renderPosition();
      if (this.pendingAnalysis) void this.analyzeMove(this.pendingAnalysis);
    }
  }

  /** The one icon in a square's corner, and its name for the square's label. */
  private cornerIcon(square: Square, piece: Piece | null): { html: string; label: string } {
    const marker = this.boardCue.find((cue) => cue.to === square && MARKER_ICONS[cue.kind]);
    const verdict = this.moveVerdict?.square === square && piece?.color === this.moveVerdict.color ? this.moveVerdict : null;
    // The engine's class takes over the lesson's ✓, and its ✗ when the engine also calls the move bad;
    // the retry and book markers, and a ✗ on a move the engine likes, are the lesson's own verdict and stay.
    if (verdict && (!marker || marker.kind === "correct" || (marker.kind === "wrong" && verdict.bad))) return { html: verdict.html, label: `, ${verdict.label}` };
    // Outside puzzles every ✓ and ✗ sits on a move the engine is grading. Drawn at once it only flashes before the icon, so it waits for the verdict.
    if (!marker || (!this.puzzle && !verdict && (marker.kind === "correct" || marker.kind === "wrong"))) return { html: "", label: "" };
    return { html: `<span class="square-feedback-marker" aria-hidden="true">${MARKER_ICONS[marker.kind]}</span>`, label: "" };
  }

  /** Puts a fresh verdict into its square in place: replacing the square, as renderPosition does, would cut the piece's slide short. */
  private drawVerdict(): void {
    const square = this.moveVerdict?.square;
    const cell = square && this.boardElement.querySelector<HTMLElement>(`.board-square[data-square="${square}"]`);
    if (!cell) return;
    const piece = this.game.board[8 - Number(square[1])][square.charCodeAt(0) - 97];
    const corner = this.cornerIcon(square, piece);
    cell.querySelector(".square-feedback-marker, .as-badge")?.remove();
    cell.insertAdjacentHTML("beforeend", corner.html);
    cell.setAttribute("aria-label", `${square}, ${pieceName(piece)}${corner.label}`);
    this.cellKey = ""; // the square now differs from cellHtml
  }

  /** One position's evaluation for a verdict, from the cache when it is there. */
  private async evaluate(fen: string, multiPV: number): Promise<SearchResult> {
    const config: SearchOptions = { depth: 9, multiPV };
    const cached = getCachedEvaluation(fen, config);
    if (cached) return cached;
    // Created here, inside the caller's try, so a Worker constructor failure becomes a failed evaluation.
    const result = await (this.analysisEngine ??= new EngineClient()).search(fen, config);
    // A stopped search returns shallow lines; caching them would reuse a wrong evaluation.
    if ((result.lines[0]?.depth ?? 0) >= (config.depth ?? 0)) cacheEvaluation(fen, config, result);
    return result;
  }

  /** While I think, evaluates what the lesson move's verdict will need, so its icon is there the moment the piece lands. */
  private warmVerdict(): void {
    const training = this.training;
    const fen = this.game.fen;
    if (!training || this.whatIf || training.offLine || this.game.isGameOver || this.game.turn !== training.side || fen === this.warmedFen) return;
    this.warmedFen = fen;
    const expected = training.line.moves[training.index];
    const previous = this.game.movesVerbose.at(-1)?.before;
    // shortcut: a move made before these finish searches its position again; share in-flight searches if that delay shows.
    void (async () => {
      await this.evaluate(fen, 3);
      if (previous) await this.evaluate(previous, 1);
      if (expected) await this.evaluate(this.getAfterFen({ beforeFen: fen, move: expected, book: true }), 1);
    })().catch(() => undefined); // a verdict that cannot be prepared is simply computed, and reported, when the move is made
  }

  private clearEvaluation(): void {
    this.moveVerdict = null;
    this.root.querySelector<HTMLElement>(".eval-loss")!.textContent = "";
  }

  /** Puts the engine's class on the moved piece's square and the loss under the board; resolves to the loss (undefined when superseded or failed). */
  private async analyzeMove(request: NonNullable<Board["pendingAnalysis"]>): Promise<number | undefined> {
    const sequence = ++this.analysisGeneration;
    const detail = this.root.querySelector<HTMLElement>(".eval-loss")!;
    this.clearEvaluation();
    const fetch = (fen: string, multiPV = 3) => this.evaluate(fen, multiPV);
    const score = (line: EngineLine, invert = false): Score => ({ type: line.scoreType, value: invert ? -line.score : line.score });
    try {
      const before = await fetch(request.beforeFen);
      const best = before.lines[0];
      if (!best) throw new Error("엔진이 평가 결과를 반환하지 않았습니다.");
      const afterFen = this.getAfterFen(request);
      let playedScore = terminalScore(afterFen);
      let playedPv: string[] = [];
      if (!playedScore) {
        const played = (await fetch(afterFen, 1)).lines[0];
        if (!played) throw new Error("둔 수의 평가를 가져오지 못했습니다.");
        playedScore = score(played, true);
        playedPv = played.moves;
      }
      let previousScore: Score | undefined;
      if (request.previousFen) {
        const previous = await fetch(request.previousFen, 1);
        if (previous.lines[0]) previousScore = score(previous.lines[0], true);
      }
      if (sequence !== this.analysisGeneration) return undefined;
      const classification = classifyMove({
        fen: request.beforeFen, move: request.move, bestMove: best.moves[0],
        bestScore: score(best), playedScore, previousScore,
        playedPv,
        candidates: before.lines.map((line) => ({ move: line.moves[0], score: score(line) })),
        book: request.book,
      });
      // A book move the engine dislikes at this depth is still the lesson's move: show the book, not a question mark.
      const liked = CLASS_INFO[classification.primary].tone === "good" || CLASS_INFO[classification.primary].tone === "great";
      const info = classification.book && !liked ? BOOK_INFO : CLASS_INFO[classification.primary];
      const label = evaluationInfos(classification).map((item) => item.label).join(" · ");
      const badge = moveBadge(info);
      badge.title = label;
      const to = request.move.slice(2, 4) as Square;
      this.moveVerdict = { square: to, color: request.beforeFen.split(" ")[1] as "w" | "b", html: badge.outerHTML, label, bad: !liked && !classification.book, generation: sequence };
      detail.textContent = classification.loss >= 0.01 ? `-${(classification.loss * 100).toFixed(1)}%` : "";
      detail.title = "평가 손실";
      this.drawVerdict();
      if (this.whatIf && afterFen === this.game.fen) {
        this.whatIf.line = [...playedPv];
        this.showWhatIfNext();
        // The arrow and the play button need a full render, which would cut the piece's slide short: let the slide finish first.
        window.setTimeout(() => { if (sequence === this.analysisGeneration) this.renderPosition(); }, 240);
      }
      return classification.loss;
    } catch (error) {
      if (sequence !== this.analysisGeneration) return undefined;
      detail.textContent = "평가 실패";
      detail.title = "수를 평가하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
      return undefined;
    }
  }

  private capturePieceRect(square: Square): DOMRect | null {
    const piece = this.boardElement.querySelector<HTMLImageElement>(`.board-square[data-square="${square}"] .piece-image`);
    return piece?.getBoundingClientRect() ?? null;
  }

  private animatePieceMove(to: Square, sourceRect: DOMRect | null): void {
    if (this.droppedByDrag || !sourceRect || (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const piece = this.boardElement.querySelector<HTMLImageElement>(`.board-square[data-square="${to}"] .piece-image`);
    if (!piece || typeof piece.animate !== "function") return;
    const destination = piece.getBoundingClientRect();
    const x = sourceRect.left - destination.left;
    const y = sourceRect.top - destination.top;
    if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
    piece.animate(
      [{ transform: `translate3d(${x}px, ${y}px, 0)` }, { transform: "translate3d(0, 0, 0)" }],
      { duration: 220, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)" },
    );
  }

  private getAfterFen(request: NonNullable<Board["pendingAnalysis"]>): string {
    const position = new ChessGame(request.beforeFen);
    position.move(request.move.slice(0, 2) as Square, request.move.slice(2, 4) as Square, request.move[4] as PromotionPiece | undefined);
    return position.fen;
  }

  private downloadCurrentPgn(): void {
    const result = this.gameResult();
    const pgn = `[Event "Opening Lab"]\n[Result "${result}"]\n\n${this.game.pgn.replace(/\s*(\*|1-0|0-1|1\/2-1\/2)$/, "")}${this.game.history.length ? " " : ""}${result}`;
    const url = URL.createObjectURL(new Blob([pgn], { type: "application/x-chess-pgn" }));
    const link = document.createElement("a"); link.href = url; link.download = `opening-lab-game-${new Date().toISOString().slice(0, 10)}.pgn`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private gameResult(): string {
    if (!this.game.isGameOver) return "*";
    // On checkmate the side to move is the side that lost.
    return this.game.outcome.includes("승리") ? (this.game.turn === "w" ? "0-1" : "1-0") : "1/2-1/2";
  }

  /** A game is kept once the user has made a move in it. */
  private get aiGameStarted(): boolean {
    const ai = this.ai;
    return Boolean(ai && !ai.drill && this.game.history.length >= (ai.side === "w" ? 1 : 2));
  }

  /** Writes the AI game after every move, so one that is abandoned or cut off by a reload can still be resumed and reviewed. */
  private async saveAiGame(result = this.gameResult()): Promise<void> {
    const ai = this.ai;
    if (!ai || !this.aiGameStarted) return;
    const outcome = this.game.outcome; // empty while the game is still going
    const pgn = `[Event "${ai.openingId || "Opening Lab"}"]\n[Result "${result}"]\n\n${this.game.pgn.replace(/\s*(\*|1-0|0-1|1\/2-1\/2)$/, "")} ${result}`;
    // Rewriting the record drops a review of the shorter game, which no longer matches.
    const saved = await saveGame({ id: ai.gameId, playedAt: new Date().toISOString(), openingId: ai.openingId || undefined, pgn, result, side: ai.side, startPly: ai.startPly, difficulty: ai.difficulty }).then(() => true, () => false);
    if (outcome && this.ai === ai) this.aiMessage(`${outcome} · 대국 기록을 ${saved ? "저장했습니다" : "저장하지 못했습니다"}.`);
  }

  private resignAI(): void {
    const ai = this.ai;
    if (!ai || this.game.isGameOver || !this.aiGameStarted || !window.confirm("기권할까요? 지금까지 둔 수는 대국 복기에 저장돼요.")) return;
    void this.saveAiGame(ai.side === "w" ? "0-1" : "1-0");
    this.botEngine?.stop();
    this.cancelAI(); // the board stays as a free board at the final position
    this.clearSelection();
    this.renderPosition();
    this.showCoachFeedback("info", "기권했어요", "대국 기록을 저장했어요. 분석 메뉴의 대국 복기에서 볼 수 있어요.");
    this.announce("기권했어요. 대국 기록을 저장했어요.");
  }

  private undoAI(): void {
    const ai = this.ai;
    if (!ai || ai.drill?.finished) return;
    if (ai.drill) ai.drill.usedHelp = true;
    this.analysisGeneration += 1;
    this.gameGeneration += 1;
    this.botEngine?.stop();
    ai.thinking = false;
    this.game.undo();
    while (this.game.turn !== ai.side && this.game.history.length) this.game.undo();
    ai.startPly = Math.min(ai.startPly, this.game.history.length);
    void this.saveAiGame();
    this.clearSelection();
    this.renderPosition();
    if (this.game.turn !== ai.side) void this.playAI();
    else this.aiMessage("이전 차례로 돌아갔습니다.");
  }

  private cancelAI(): void {
    this.clearReviewContext();
    this.gameGeneration += 1;
    this.cancelScheduledOpponentMove(true);
    this.analysisEngine?.stop();
    if (this.ai?.drill) this.root.querySelector<HTMLElement>(".review-coach")!.hidden = true;
    this.ai = null;
    this.showDrillActions(false, false);
    if (this.puzzle) {
      this.root.querySelector<HTMLElement>(".review-coach")!.hidden = true;
      this.clearEvaluation();
      this.puzzle = null;
      this.showPuzzleActions({ reveal: false, next: false, retry: false });
    }
  }

  private checkDrill(): void {
    const ai = this.ai;
    const state = ai?.drill;
    const drill = state && drillById(state.id);
    if (!ai || !state || !drill || state.finished) return;
    const winner = this.game.isGameOver && this.game.outcome.includes("승리") ? (this.game.turn === "w" ? "b" : "w") : null;
    const verdict = judgeDrill({ goal: drill.goal, side: drill.side, maxMoves: effectiveMaxMoves(drill), userMoves: userMovesPlayed(this.game.history.length, ai.startPly), gameOver: this.game.isGameOver, winner });
    if (verdict.status === "playing") return;
    state.finished = true;
    const success = verdict.status === "success";
    const hasNext = DRILLS.findIndex((item) => item.id === drill.id) < DRILLS.length - 1;
    this.showCoachFeedback(success ? "correct" : "wrong", success ? "목표 달성!" : "아쉬워요", verdict.reason + (success && state.usedHelp ? "\n도움을 받았어요." : ""));
    this.showDrillActions(true, hasNext);
    this.announce(verdict.reason);
    if (success) void this.saveDrillResult(ai, state, drill.side);
  }

  private async saveDrillResult(ai: NonNullable<Board["ai"]>, state: { id: string; usedHelp: boolean }, side: TrainingSide): Promise<void> {
    const clean = !state.usedHelp;
    try {
      const key = progressKey(endgameOpeningId(state.id), "drill", side);
      await saveProgress(recordPractice(await getProgress(key), endgameOpeningId(state.id), "drill", side, clean));
      await this.refreshReviewQueue();
    } catch {
      if (this.ai === ai) this.root.querySelector<HTMLElement>(".coach-copy")!.textContent += "\n진도를 저장하지 못했어요.";
    }
  }

  private showDrillActions(show: boolean, hasNext: boolean): void {
    this.root.querySelector<HTMLElement>(".drill-actions")!.hidden = !show;
    this.root.querySelector<HTMLElement>(".drill-next")!.hidden = !hasNext;
  }

  private showPuzzleActions(state: { reveal: boolean; next: boolean; retry: boolean }): void {
    this.root.querySelector<HTMLElement>(".puzzle-actions")!.hidden = !(state.reveal || state.next || state.retry);
    this.root.querySelector<HTMLElement>(".puzzle-reveal")!.hidden = !state.reveal;
    this.root.querySelector<HTMLElement>(".puzzle-next")!.hidden = !state.next;
    this.root.querySelector<HTMLElement>(".puzzle-retry")!.hidden = !state.retry;
  }

  private async playPuzzleMove(from: Square, to: Square, promotion?: PromotionPiece): Promise<void> {
    const state = this.puzzle;
    if (!state) return;
    if (state.pack) { this.playPackMove(state, from, to, promotion); return; } // 팩 퍼즐은 엔진 평가 없이 판정한다.
    const beforeFen = this.game.fen;
    const uci = `${from}${to}${promotion ?? ""}`;
    state.attempts += 1;
    if (!this.game.move(from, to, promotion)) { state.attempts -= 1; return; }
    this.boardCue = [];
    this.clearSelection();
    if (judgePuzzleMove(uci, state.puzzle.bestUci, undefined) === "correct") { this.finishPuzzle(state, "correct"); return; }
    // Replaying the game's own mistake is always wrong; never let a live evaluation excuse it.
    if (uci !== state.puzzle.playedUci) {
      state.evaluating = true;
      this.showCoachFeedback("info", "퍼즐", "수를 확인하고 있어요…");
      this.renderPosition();
      const loss = await this.analyzeMove({ beforeFen, move: uci, book: false });
      // Another mode start or puzzle reset superseded this evaluation: touch nothing.
      if (this.puzzle !== state || state.finished) return;
      state.evaluating = false;
      if (loss === undefined) {
        this.game.undo();
        state.attempts -= 1;
        this.showCoachFeedback("wrong", "퍼즐", "수를 평가하지 못했어요. 다시 두어 보세요.");
        this.renderPosition();
        return;
      }
      if (judgePuzzleMove(uci, state.puzzle.bestUci, loss) === "good") { this.finishPuzzle(state, "good"); return; }
    }
    state.pendingWrong = true;
    this.boardCue = [{ kind: "wrong", from, to }];
    this.showCoachFeedback("wrong", "더 좋은 수가 있어요", "보드를 누르면 되돌려요.");
    this.renderPosition();
    this.schedulePuzzleReply(state, this.game.history.at(-1) ?? "");
  }

  // 오답 뒤 상대가 강한 응수를 둔다(레슨의 scheduleFailureReply와 같은 흐름). 되돌리면 응수까지 함께 되돌린다.
  private schedulePuzzleReply(state: NonNullable<Board["puzzle"]>, wrongSan: string): void {
    this.cancelScheduledOpponentMove();
    const generation = this.opponentMoveGeneration;
    this.opponentMoveTimer = window.setTimeout(() => {
      this.opponentMoveTimer = null;
      void this.playPuzzleReply(state, generation, wrongSan);
    }, 420);
  }

  private async playPuzzleReply(state: NonNullable<Board["puzzle"]>, generation: number, wrongSan: string): Promise<void> {
    const alive = () => generation === this.opponentMoveGeneration && this.puzzle === state && state.pendingWrong && !state.finished && !state.replyPlayed;
    if (!alive()) return;
    if (this.game.isGameOver) {
      this.showCoachFeedback("wrong", "이 수로 판이 끝났어요", `${wrongSan} 뒤 ${this.game.outcome}\n보드를 누르면 되돌려요.`);
      return;
    }
    const beforeFen = this.game.fen;
    try {
      const engine = this.botEngine ??= new EngineClient();
      const result = await engine.search(beforeFen, { movetime: 320 });
      if (!alive() || this.game.fen !== beforeFen) return;
      const uci = result.bestMove;
      if (!uci || uci === "(none)" || uci.startsWith("0000")) {
        this.showCoachFeedback("wrong", "상대 응수를 찾지 못했어요", "보드를 누르면 되돌려요.");
        return;
      }
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const promotion = uci[4] as PromotionPiece | undefined;
      if (!this.game.legalMovesFrom(from).some((move) => move.to === to && (move.promotion ?? "") === (promotion ?? ""))) return;
      const sourceRect = this.capturePieceRect(from);
      const rookMove = this.game.castlingRookMove(from, to);
      const rookSourceRect = rookMove ? this.capturePieceRect(rookMove.from) : null;
      const response = this.game.move(from, to, promotion);
      if (!response) return;
      state.replyPlayed = true;
      this.boardCue = [...this.boardCue.filter((cue) => cue.kind === "wrong"), { kind: "refutation", from, to }];
      this.renderPosition();
      this.animatePieceMove(to, sourceRect);
      if (rookMove) this.animatePieceMove(rookMove.to, rookSourceRect);
      this.showCoachFeedback("wrong", "상대의 강한 응수", `${wrongSan} 뒤 상대가 ${response.san}!\n${this.refutationReason(response)}\n보드를 누르면 되돌려요.`);
      this.announce(`상대 응수 ${response.san} · 보드를 누르면 실수 전으로 돌아가요.`);
    } catch {
      if (!alive()) return;
      this.showCoachFeedback("wrong", "상대 응수를 불러오지 못했어요", "보드를 누르면 되돌려요.");
    }
  }

  private rollbackPuzzleMove(): void {
    const state = this.puzzle;
    if (!state?.pendingWrong) return;
    this.cancelScheduledOpponentMove(true); // drops a reply still waiting on the engine
    this.game.undo();
    if (state.replyPlayed) this.game.undo();
    state.replyPlayed = false;
    state.pendingWrong = false;
    this.boardCue = [];
    this.clearSelection();
    this.renderPosition();
    this.showCoachFeedback("info", "퍼즐", "다시 두어 보세요.");
  }

  private showPuzzleHint(): void {
    const state = this.puzzle;
    if (!state || state.finished || state.evaluating) return;
    if (state.pendingWrong) this.rollbackPuzzleMove();
    state.usedHelp = true;
    this.showHint(state.puzzle.bestUci);
  }

  /** First press tints the square of the piece to move; pressing again while that tint is up also shows where it goes. */
  private showHint(uci: string): void {
    const from = uci.slice(0, 2) as Square;
    const reveal = this.boardCue.some((cue) => cue.kind === "hint" && cue.from === from);
    this.boardCue = [{ kind: "hint", from, to: reveal ? uci.slice(2, 4) as Square : from }];
    if (reveal) this.showCoachFeedback("hint", "화살표를 따라 두세요", "");
    else this.showCoachFeedback("hint", "민트색 칸의 말을 움직여 보세요", "한 번 더 누르면 둘 칸도 보여요.");
    this.renderPosition();
  }

  private revealPuzzle(): void {
    const state = this.puzzle;
    if (!state || state.finished || state.evaluating) return;
    if (state.pendingWrong) this.rollbackPuzzleMove();
    const uci = state.puzzle.bestUci;
    if (!this.game.move(uci.slice(0, 2) as Square, uci.slice(2, 4) as Square, (uci.slice(4, 5) || undefined) as PromotionPiece | undefined)) {
      this.showCoachFeedback("wrong", "퍼즐", "정답 수를 둘 수 없어요.");
      return;
    }
    state.usedHelp = true;
    if (state.pack) {
      this.boardCue = [];
      this.clearSelection();
      if (isLastStep(state.pack.puzzle.moves, state.pack.step)) this.finishPack(state, uci); else this.advancePack(state);
      return;
    }
    this.finishPuzzle(state, "revealed");
  }

  private finishPuzzle(state: NonNullable<Board["puzzle"]>, how: "correct" | "good" | "revealed"): void {
    const { puzzle } = state;
    state.finished = true;
    const clean = state.attempts === 1 && !state.usedHelp && how !== "revealed";
    this.boardCue = [{ kind: "correct", from: puzzle.bestUci.slice(0, 2) as Square, to: puzzle.bestUci.slice(2, 4) as Square }];
    const title = how === "correct" ? "정답!" : how === "good" ? `괜찮은 수예요 (최선은 ${puzzle.bestSan})` : "정답을 보여 드렸어요";
    const body = [
      `${puzzle.bestSan}: ${whyMove(puzzle.fen, puzzle.bestUci) ?? "가장 좋은 수예요."}`,
      `실제 대국에서는 ${puzzle.playedSan}(${puzzle.primary}, 손실 약 ${Math.round(puzzle.loss * 100)}%)를 뒀어요.`,
    ].join("\n") + (clean ? "" : "\n도움을 받았어요.");
    this.showCoachFeedback("correct", title, body);
    this.announce(title);
    const index = this.puzzleList.findIndex((item) => item.id === puzzle.id);
    this.showPuzzleActions({ reveal: false, next: index >= 0 && index < this.puzzleList.length - 1, retry: true });
    this.renderPosition();
    void this.savePuzzleResult(state, clean);
  }

  private async savePuzzleResult(state: NonNullable<Board["puzzle"]>, clean: boolean): Promise<void> {
    const { id, side } = state.puzzle;
    try {
      const key = progressKey(puzzleOpeningId(id), "puzzle", side);
      await saveProgress(recordPractice(await getProgress(key), puzzleOpeningId(id), "puzzle", side, clean));
    } catch {
      if (this.puzzle === state) this.root.querySelector<HTMLElement>(".coach-copy")!.textContent += "\n진도를 저장하지 못했어요.";
      return;
    }
    try { await this.refreshReviewQueue(); } catch { /* the save worked; the queue refreshes on the next open */ }
  }

  private aiMessage(message: string): void { this.root.querySelector<HTMLElement>(".ai-message")!.textContent = message; }
}
