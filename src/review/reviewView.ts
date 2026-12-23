import { pieceImage } from "../board/PromotionPicker";
import { ICONS } from "../ui/icons";
import type { SavedGame } from "../storage/db";
import type { GameReview, ReviewedMove } from "./types";
import { PRIMARY_CLASSES } from "./types";
import { BOOK_INFO, CLASS_INFO, arrowPoints, bookCount, classCounts, coachLine, isBadMove, lossText, moveInfo, type MoveInfo } from "./reviewLabels";
import { checkmateInfo } from "../board/checkmate";
import { markCheckmate } from "../board/mateMarks";
import { replayPgn, type ReplayedGame } from "./replay";
import { usableReview } from "./validate";
import { lineToSanFens } from "./bestLine";
import { reasonText } from "./reasonText";
import { evalDescription, evalLabel, evalSeries, graphPoints, whiteShare } from "./evalMath";
import type { Score } from "../analysis/classifyMove";
import { DEFAULT_POSITION } from "chess.js";
import { PHASES, phaseAccuracy, plyPhases } from "./phases";
import { detectOpening } from "./openingInfo";

export interface ReviewViewHandlers { onOpen(gameId: string): void; onCancel(): void; onRetry(gameId: string): void; onBack(): void; onScreen(open: boolean): void }

const MATE_PILL_MS = 2000;
const FILES = "abcdefgh";
const SVG = "http://www.w3.org/2000/svg";
const GRAPH_W = 1000;
const GRAPH_H = 100;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
function button(text: string, action: string, cls = "secondary-button", label?: string): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.dataset.action = action;
  if (label) b.setAttribute("aria-label", label);
  return b;
}
function iconBtn(icon: keyof typeof ICONS, action: string, cls: string, label: string): HTMLButtonElement {
  const b = button("", action, `${cls} icon-button`, label);
  b.innerHTML = ICONS[icon];
  b.title = label;
  return b;
}
const moveNumber = (ply: number) => `${Math.floor(ply / 2) + 1}.${ply % 2 ? ".." : ""}`;
const pct = (v: number | undefined, empty = "-") => (v === undefined ? empty : String(Math.round(v)));
const colHead = (text: string) => { const th = el("th", "", text); th.scope = "col"; return th; };
const rowHead = (text: string) => { const th = el("th", "", text); th.scope = "row"; return th; };
function pctCell(v: number | undefined): HTMLElement {
  const td = el("td", "", pct(v, "—"));
  if (v === undefined) td.setAttribute("aria-label", "해당 없음");
  return td;
}
const accuracyText = (game: SavedGame, review: GameReview) =>
  game.side ? pct(review.accuracy[game.side]) : `백 ${pct(review.accuracy.w)} · 흑 ${pct(review.accuracy.b)}`;

export class ReviewView {
  private games: SavedGame[] = [];
  private game: SavedGame | null = null;
  private review: GameReview | null = null;
  private replay: ReplayedGame | null = null;
  private idx = 0;
  private filter: "all" | "mistakes" = "all";
  private bestOn: boolean | null = null; // null = automatic (arrow only on bad moves)
  private lineStep: number | null = null; // best-line preview step (null = off)
  private lineBox: { box: HTMLElement; text: HTMLElement; prev: HTMLButtonElement; next: HTMLButtonElement; live: HTMLElement } | null = null;
  private coachIdx = -1; // position the coach text was built for (it only depends on idx)
  private mateFen: string | null = null;
  private mateUntil = 0;
  private mateTimer: number | null = null;
  private board: HTMLElement | null = null;
  private coach: HTMLElement | null = null;
  private sum: HTMLElement | null = null;
  private bestBtn: HTMLButtonElement | null = null;
  private list: HTMLElement | null = null;
  private controls: HTMLButtonElement[] = [];
  private series: Score[] | undefined;
  private evalBar: { box: HTMLElement; label: HTMLElement } | null = null;
  private graph: { box: HTMLElement; cursor: SVGElement } | null = null;
  private analyzing: { id: string; bar: HTMLElement; fill: HTMLElement; text: HTMLElement } | null = null;
  private readonly onClick = (e: Event) => this.click(e);
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.lineStep !== null) { e.preventDefault(); this.lineStep = null; this.update(); return; }
    const onGraph = (e.target as HTMLElement | null)?.classList.contains("as-graph");
    const to = { ArrowLeft: this.idx - 1, ArrowRight: this.idx + 1, Home: 0, End: Infinity,
      ...(onGraph ? { ArrowDown: this.idx - 1, ArrowUp: this.idx + 1, PageDown: this.idx - 10, PageUp: this.idx + 10 } : {}) }[e.key];
    if (!this.replay || to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    this.go(to);
  };
  // Focus can drop to <body> (a focused scroll area stops overflowing once the summary hides); the screen is modal, so the key is still meant for it.
  private readonly onBodyKey = (e: KeyboardEvent) => { if (e.target === document.body) this.onKey(e); };

  constructor(private readonly container: HTMLElement, private readonly screen: HTMLElement, private readonly handlers: ReviewViewHandlers) {
    for (const node of [container, screen]) {
      node.tabIndex = -1; // keeps the arrow keys working when a focused control is removed
      node.style.outline = "none";
      node.addEventListener("click", this.onClick);
      node.addEventListener("keydown", this.onKey);
    }
    document.addEventListener("keydown", this.onBodyKey);
  }

  private reset(): HTMLElement {
    const hadFocus = this.container.contains(document.activeElement);
    this.analyzing = null;
    this.container.replaceChildren();
    if (hadFocus) this.container.focus({ preventScroll: true });
    return this.container;
  }

  showList(games: SavedGame[], notice?: string): void {
    this.games = games;
    const root = this.reset();
    root.append(el("h2", "", "대국 복기"));
    if (notice) {
      const p = el("p", "game-review-notice", notice);
      p.setAttribute("role", "status");
      root.append(p);
    }
    if (!games.length) { root.append(el("p", "helper-text", "아직 저장된 대국이 없어요. AI와 대국하거나 PGN을 분석하면 여기에 나타나요.")); return; }
    const ul = el("ul", "game-review-games");
    for (const game of games) {
      const replay = replayPgn(game.pgn);
      const date = new Date(game.playedAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
      const b = el("button", "secondary-button game-review-game");
      b.type = "button";
      if (replay) {
        const review = usableReview(game);
        b.dataset.action = "open"; b.dataset.id = game.id;
        b.textContent = `${date} · ${game.result} · ${replay.moves.length}반수 · ${review ? `정확도 ${accuracyText(game, review)}` : "분석 전"}`;
      } else {
        b.disabled = true;
        b.textContent = `${date} · 열 수 없는 기록`;
      }
      const li = el("li");
      li.append(b); ul.append(li);
    }
    root.append(ul);
  }

  showNotice(message: string): void {
    this.showList(this.games, message);
  }

  showAnalyzing(game: SavedGame, done: number, total: number): void {
    const max = Math.max(1, total);
    let a = this.analyzing;
    if (!a || a.id !== game.id || !this.container.contains(a.bar)) {
      const root = this.reset();
      root.append(el("h2", "", "분석 중"));
      const bar = el("div", "game-review-progress");
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-label", "분석 진행률");
      bar.setAttribute("aria-valuemin", "0");
      const fill = el("span");
      bar.append(fill);
      const text = el("p", "helper-text");
      root.append(bar, text, button("취소", "cancel"));
      a = this.analyzing = { id: game.id, bar, fill, text };
    }
    a.bar.setAttribute("aria-valuemax", String(max));
    a.bar.setAttribute("aria-valuenow", String(done));
    a.fill.style.width = `${Math.min(100, (done / max) * 100)}%`;
    a.text.textContent = `${done}/${total}국면`;
  }

  showError(game: SavedGame, message: string): void {
    const root = this.reset();
    root.append(el("h2", "", "분석 실패"));
    const p = el("p", "game-review-notice", message);
    p.setAttribute("role", "alert");
    const retry = button("다시 시도", "retry", "secondary-button");
    retry.dataset.id = game.id;
    root.append(p, retry, button("목록으로", "back", "text-button"));
  }

  showReview(game: SavedGame, review: GameReview, notice?: string): void {
    const replay = replayPgn(game.pgn);
    if (!replay) { this.showError(game, "기록을 열 수 없습니다."); return; }
    this.closeScreen();
    const root = this.screen;
    this.game = game; this.review = review; this.replay = replay;

    const flipped = game.side === "b";
    const { files, ranks } = this.orientation();
    const name = (color: "w" | "b") => {
      const row = el("div", "as-name");
      row.append(el("span", `as-chip ${color}`), el("span", "", `${color === "w" ? "백" : "흑"}${game.side === color ? " (나)" : ""}`));
      return row;
    };
    const labels = (cls: string, items: readonly (string | number)[]) => {
      const box = el("div", cls);
      box.setAttribute("aria-hidden", "true");
      box.append(...items.map((t) => el("span", "", String(t))));
      return box;
    };
    this.board = el("div", "as-board");
    this.board.setAttribute("role", "img");
    this.board.setAttribute("aria-label", "복기 체스판");
    const frame = el("div", "as-frame");
    this.series = evalSeries(review);
    this.evalBar = this.graph = null;
    if (this.series) {
      const box = el("div", "as-eval"), label = el("span", "as-eval-label");
      box.setAttribute("role", "img");
      box.append(el("span", "as-eval-fill"), label);
      this.evalBar = { box, label };
      frame.classList.add("has-eval");
      frame.append(box);
    }
    frame.append(labels("as-ranks", ranks), this.board, labels("as-files", files));
    const boardCol = el("section", "as-board-col");
    if (this.series) boardCol.classList.add("has-eval");
    boardCol.append(name(flipped ? "w" : "b"), frame, name(flipped ? "b" : "w"));

    const head = el("div", "as-head");
    head.append(el("h2", "", "게임 리뷰"), iconBtn("back", "exit", "secondary-button", "뒤로"));
    const noticeEl = el("p", "game-review-notice", notice ?? "");
    noticeEl.setAttribute("role", "status");
    noticeEl.hidden = !notice;
    this.coach = el("div", "as-coach");
    this.coach.setAttribute("aria-live", "polite");
    this.bestBtn = iconBtn("star", "best", "secondary-button", "최선 수");
    const lineText = el("span", "as-line-text");
    const lineBox = el("div", "as-line");
    lineBox.hidden = true;
    const prev = iconBtn("prev", "line-prev", "secondary-button", "최선 진행 이전 수"), next = iconBtn("forward", "line-next", "secondary-button", "최선 진행 다음 수");
    const live = el("span", "as-line-live");
    live.setAttribute("role", "status");
    lineBox.append(lineText, prev, next, live);
    this.lineBox = { box: lineBox, text: lineText, prev, next, live };
    this.coachIdx = -1;
    const actions = el("div", "as-actions");
    actions.append(this.bestBtn, iconBtn("next", "next", "primary-button", "다음"));
    this.sum = this.summary(game, review);

    const filters = el("div", "as-filters");
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "수 필터");
    for (const [id, text] of [["all", "전체"], ["mistakes", "실수 이상"]] as const) {
      const b = button(text, "filter");
      b.dataset.filter = id;
      filters.append(b);
    }
    this.list = el("ol", "as-moves");
    this.controls = [iconBtn("first", "first", "secondary-button", "처음 국면"), iconBtn("prev", "prev", "secondary-button", "이전 수"), iconBtn("forward", "next", "secondary-button", "다음 수"), iconBtn("last", "last", "secondary-button", "마지막 국면")];
    const nav = el("div", "as-nav");
    nav.append(...this.controls);
    const panel = el("aside", "as-panel");
    panel.append(head, noticeEl, this.coach, lineBox, actions, this.sum, filters, this.list);
    // Nav is its own box under the panel so it stays put while the coach text changes height.
    const side = el("div", "as-side");
    side.append(panel, this.series ? this.buildGraph(this.series, review) : el("p", "as-eval-note", "다시 분석하면 평가 그래프가 표시돼요."), nav);

    const layout = el("div", "as-layout");
    layout.append(boardCol, side);
    root.append(layout);
    this.renderList();
    this.update();
    this.handlers.onScreen(true);
  }

  private buildGraph(series: Score[], review: GameReview): HTMLElement {
    const n = series.length - 1;
    const x = (i: number) => (n ? (i / n) * GRAPH_W : 0);
    const ys = graphPoints(series).map((y) => y * GRAPH_H);
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${GRAPH_W} ${GRAPH_H}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const curve = ys.map((y, i) => `${i ? "L" : "M"}${x(i)},${y.toFixed(2)}`).join(" ");
    const area = document.createElementNS(SVG, "path");
    area.setAttribute("class", "as-graph-white");
    area.setAttribute("d", `${curve} L${GRAPH_W},${GRAPH_H} L0,${GRAPH_H} Z`);
    const zero = document.createElementNS(SVG, "line");
    zero.setAttribute("class", "as-graph-zero");
    for (const [k, v] of Object.entries({ x1: 0, x2: GRAPH_W, y1: GRAPH_H / 2, y2: GRAPH_H / 2 })) zero.setAttribute(k, String(v));
    const cursor = document.createElementNS(SVG, "line");
    cursor.setAttribute("class", "as-graph-cursor");
    cursor.setAttribute("y1", "0"); cursor.setAttribute("y2", String(GRAPH_H));
    svg.append(area, zero, cursor);
    const box = el("div", "as-graph");
    box.dataset.action = "graph";
    box.tabIndex = 0;
    box.setAttribute("role", "slider");
    box.setAttribute("aria-label", "평가 그래프 (눌러서 해당 수로 이동해요)");
    box.setAttribute("aria-valuemin", "0");
    box.setAttribute("aria-valuemax", String(n));
    const plot = el("div", "as-plot"); // inset so edge dots are not clipped
    plot.append(svg);
    box.append(plot);
    for (const m of review.moves) {
      if (m.book) continue;
      const tone = CLASS_INFO[m.primary].tone;
      if (!(tone === "bad" || m.primary === "Great" || m.primary === "Brilliant")) continue;
      const dot = el("span", `as-dot tone-${tone} cls-${m.primary.toLowerCase()}`);
      dot.style.left = `${(n ? ((m.ply + 1) / n) * 100 : 0).toFixed(2)}%`;
      dot.style.top = `${((ys[m.ply + 1] / GRAPH_H) * 100).toFixed(2)}%`;
      plot.append(dot);
    }
    this.graph = { box, cursor };
    return box;
  }

  private updateEval(): void {
    const { series, evalBar, graph } = this;
    if (!series) return;
    const e = series[this.idx], end = series.length - 1;
    const final = this.idx === end && Boolean(this.replay?.over);
    if (evalBar) {
      const share = whiteShare(e);
      const whiteBottom = this.game?.side !== "b";
      const bottom = whiteBottom ? share : 1 - share;
      const winnerWhite = share >= 0.5;
      const { box, label } = evalBar;
      box.style.setProperty("--share", `${(bottom * 100).toFixed(1)}%`);
      box.dataset.bottom = whiteBottom ? "w" : "b";
      box.setAttribute("aria-label", evalDescription(e, final));
      label.textContent = evalLabel(e, final);
      label.className = `as-eval-label ${winnerWhite === whiteBottom ? "at-bottom" : "at-top"} ${winnerWhite ? "ink-dark" : "ink-light"}`;
    }
    if (graph) {
      const x = end ? (this.idx / end) * GRAPH_W : 0;
      graph.cursor.setAttribute("x1", String(x)); graph.cursor.setAttribute("x2", String(x));
      graph.box.setAttribute("aria-valuenow", String(this.idx));
      graph.box.setAttribute("aria-valuetext", `${this.idx}번째 국면 · ${evalDescription(e, final)}`);
    }
  }

  private orientation(): { files: string[]; ranks: number[] } {
    return this.game?.side === "b"
      ? { files: [..."hgfedcba"], ranks: [1, 2, 3, 4, 5, 6, 7, 8] }
      : { files: [...FILES], ranks: [8, 7, 6, 5, 4, 3, 2, 1] };
  }

  private summary(game: SavedGame, review: GameReview): HTMLElement {
    const box = el("section", "as-summary");
    const side = (c: "w" | "b") => `${c === "w" ? "백" : "흑"}${game.side === c ? "(나)" : ""}`;
    if (!review.moves.length) {
      box.append(el("p", "helper-text", "분석할 수가 없는 판입니다(오프닝 수순만 있음)."));
      return box;
    }
    const table = el("table", "as-summary-table");
    table.setAttribute("aria-label", "리뷰 요약");
    const head = el("tr");
    head.append(colHead("리뷰 요약"), colHead(side("w")), colHead(side("b")));
    const acc = el("tr");
    acc.append(rowHead("정확도"), el("td", "", pct(review.accuracy.w)), el("td", "", pct(review.accuracy.b)));
    table.append(head, acc);
    const w = classCounts(review, "w"), b = classCounts(review, "b");
    for (const c of PRIMARY_CLASSES) {
      if (!w[c] && !b[c]) continue;
      const row = el("tr");
      const th = el("th");
      th.scope = "row";
      th.append(this.badge(CLASS_INFO[c], c.toLowerCase()), document.createTextNode(CLASS_INFO[c].label));
      row.append(th, el("td", "", String(w[c])), el("td", "", String(b[c])));
      table.append(row);
    }
    if (bookCount(review)) {
      const row = el("tr");
      const th = el("th");
      th.scope = "row";
      th.append(this.badge(BOOK_INFO, "book"), document.createTextNode(BOOK_INFO.label));
      row.append(th, el("td", "", String(bookCount(review, "w"))), el("td", "", String(bookCount(review, "b"))));
      table.append(row);
    }
    const phase = { table: this.phaseTable(side, review) };
    const opening = this.openingBox(box, review, side, phase);
    // The tables fold away; a phone starts folded so the start button and the move list stay in view.
    const more = el("details", "as-summary-more");
    more.open = !matchMedia("(max-width:760px)").matches;
    more.append(el("summary", "", `정확도 · 백 ${pct(review.accuracy.w)} · 흑 ${pct(review.accuracy.b)}`), table, phase.table);
    box.append(...(opening ? [opening] : []), more, button("리뷰 시작", "start", "primary-button"));
    return box;
  }

  /** Opening name is looked up asynchronously (catalog chunks); skipped for games from a custom start position. */
  private openingBox(box: HTMLElement, review: GameReview, side: (c: "w" | "b") => string, phase: { table: HTMLElement }): HTMLElement | null {
    const replay = this.replay;
    if (!replay || replay.positions[0].split(" ")[0] !== DEFAULT_POSITION.split(" ")[0]) return null;
    const out = el("div", "as-opening");
    detectOpening(replay.moves.map((m) => m.uci)).then((o) => {
      if (!o || this.sum !== box) return;
      out.append(el("p", "as-opening-name", `${o.name} (${o.eco})`));
      if (o.detail) out.append(el("p", "as-opening-sub", `세부: ${o.detail.name} (${o.detail.eco})`));
      if (o.plies < replay.moves.length) out.append(el("p", "as-opening-sub", `이론에서 벗어난 수: ${moveNumber(o.plies)}${replay.moves[o.plies].san}`));
      const next = this.phaseTable(side, review, o.plies);
      phase.table.replaceWith(next);
      phase.table = next;
    }).catch(() => {});
    return out;
  }

  /** bookPlies = plies known to be opening theory (from the matched opening); independent of stored per-move book flags. */
  private phaseTable(side: (c: "w" | "b") => string, review: GameReview, bookPlies = 0): HTMLElement {
    const positions = this.replay?.positions ?? [];
    const acc = phaseAccuracy(review.moves, plyPhases(positions, Array.from({ length: positions.length }, (_, i) => i < bookPlies)));
    const table = el("table", "as-summary-table as-phase-table");
    table.setAttribute("aria-label", "단계별 정확도");
    const head = el("tr");
    head.append(colHead("단계별 정확도"), colHead(side("w")), colHead(side("b")));
    table.append(head);
    const names = { opening: "오프닝", middlegame: "미들게임", endgame: "엔딩" } as const;
    for (const p of PHASES) {
      const row = el("tr");
      const th = rowHead(names[p]);
      row.append(th, pctCell(acc.w[p]), pctCell(acc.b[p]));
      table.append(row);
    }
    return table;
  }

  private badge(info: MoveInfo, cls: string): HTMLElement {
    const b = el("span", `as-badge tone-${info.tone} cls-${cls}`, info.glyph);
    b.setAttribute("aria-hidden", "true");
    return b;
  }

  private reviewedAt(ply: number): ReviewedMove | undefined {
    return this.review?.moves.find((m) => m.ply === ply);
  }

  private hasLine(ply: number): boolean {
    const pv = this.reviewedAt(ply)?.bestPv;
    return Boolean(pv && this.replay && ply >= 0 && lineToSanFens(this.replay.positions[ply], pv).sans.length);
  }

  private renderList(): void {
    const { list, replay } = this;
    if (!list || !replay) return;
    list.replaceChildren();
    const cell = (ply: number) => {
      const m = replay.moves[ply];
      const r = this.reviewedAt(ply);
      const b = el("button", "as-move");
      b.type = "button"; b.dataset.action = "goto"; b.dataset.ply = String(ply);
      if (r) b.append(this.badge(moveInfo(r), r.book ? "book" : r.primary.toLowerCase()));
      b.append(document.createTextNode(m.san));
      b.setAttribute("aria-label", `${moveNumber(ply)} ${m.san}${r ? ` · ${moveInfo(r).label}` : ""}`);
      return b;
    };
    const mistakes = this.filter === "mistakes";
    for (let ply = 0; ply < replay.moves.length; ply++) {
      const li = el("li", mistakes ? "as-row as-row-single" : "as-row");
      if (mistakes) {
        const r = this.reviewedAt(ply);
        if (!r || !isBadMove(r)) continue;
        li.append(el("span", "as-num", moveNumber(ply)), cell(ply));
      } else {
        if (ply % 2) continue;
        li.append(el("span", "as-num", moveNumber(ply)), cell(ply));
        li.append(ply + 1 < replay.moves.length ? cell(ply + 1) : el("span"));
      }
      list.append(li);
    }
    if (!list.children.length) list.append(el("li", "empty-moves", "표시할 실수가 없어요."));
    this.markActive();
  }

  private markActive(): void {
    this.list?.querySelectorAll<HTMLElement>("[data-ply]").forEach((b) => {
      const on = Number(b.dataset.ply) === this.idx - 1;
      b.classList.toggle("active", on);
      if (on) { b.setAttribute("aria-current", "true"); this.revealRow(b); } else b.removeAttribute("aria-current");
    });
    this.screen.querySelectorAll<HTMLElement>("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === this.filter)));
  }

  // Scroll only the move list (scrollIntoView would also scroll ancestors).
  private revealRow(b: HTMLElement): void {
    const list = this.list, row = b.parentElement;
    if (!list || !row) return;
    const l = list.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < l.top) list.scrollTop += r.top - l.top;
    else if (r.bottom > l.bottom) list.scrollTop += r.bottom - l.bottom;
  }

  private go(i: number): void {
    if (!this.replay) return;
    this.idx = Math.max(0, Math.min(this.replay.positions.length - 1, i));
    this.bestOn = null; this.lineStep = null;
    this.update();
  }

  private update(): void {
    const { replay, board, coach } = this;
    if (!replay || !board || !coach) return;
    const ply = this.idx - 1;
    const r = ply >= 0 ? this.reviewedAt(ply) : undefined;
    const preview = this.lineStep !== null && r?.bestPv ? lineToSanFens(replay.positions[ply], r.bestPv) : null;
    const line = preview && preview.sans.length ? preview : null;
    if (!line) this.lineStep = null;
    const step = line ? Math.min(this.lineStep ?? 0, line.sans.length) : 0;
    this.lineStep = line ? step : null;
    const fen = line ? line.fens[step] : replay.positions[this.idx];
    const flipped = this.game?.side === "b";
    const { files, ranks } = this.orientation();
    const rows = fen.split(" ")[0].split("/").map((row) => [...row].flatMap((ch) => (/\d/.test(ch) ? Array<string>(Number(ch)).fill("") : [ch])));
    const last = line ? (step ? r!.bestPv![step - 1] : "") : ply >= 0 ? replay.moves[ply].uci : "";
    const bad = Boolean(r && isBadMove(r));
    const arrowUci = line ? (step < line.sans.length ? r!.bestPv![step] : undefined) : r?.bestUci;
    const showArrow = Boolean(arrowUci) && (line ? true : (this.bestOn ?? bad));
    const cells: HTMLElement[] = [];
    for (const rank of ranks) {
      for (const file of files) {
        const f = FILES.indexOf(file), top = 8 - rank;
        const sq = `${file}${rank}`;
        const c = el("div", `as-square ${(f + top) % 2 ? "dark" : "light"}`);
        c.dataset.square = sq;
        const ch = rows[top][f];
        if (ch) {
          const img = el("img");
          img.src = pieceImage(ch === ch.toUpperCase() ? "w" : "b", ch.toLowerCase());
          img.alt = ""; img.draggable = false;
          c.append(img);
        }
        if (sq === last.slice(0, 2) || sq === last.slice(2, 4)) c.classList.add("mark-last");
        if (r && !line && sq === last.slice(2, 4)) {
          if (bad) c.classList.add("mark-bad");
          c.append(this.badge(moveInfo(r), r.book ? "book" : r.primary.toLowerCase()));
        }
        cells.push(c);
      }
    }
    board.replaceChildren(...cells);
    if (showArrow && arrowUci) board.append(this.arrow(arrowUci, flipped));
    if (!line) this.renderMate(fen, files, ranks); // keep mate state untouched while previewing so leaving does not replay the pills
    this.evalBar?.box.classList.toggle("previewing", Boolean(line));
    if (this.lineBox) {
      const { box, text, prev, next, live } = this.lineBox;
      if (!line && !box.hidden && box.contains(document.activeElement)) (this.bestBtn ?? this.screen).focus({ preventScroll: true });
      box.hidden = !line;
      live.textContent = line ? (step ? `최선 진행 ${step}번째 수 ${line.sans[step - 1]}` : "최선 진행 시작 국면") : "";
      text.replaceChildren(document.createTextNode("최선 진행: "));
      line?.sans.forEach((san, i) => {
        const mv = el("span", i === step - 1 ? "as-line-move current" : "as-line-move", `${i === 0 || (ply + i) % 2 === 0 ? `${Math.floor((ply + i) / 2) + 1}${(ply + i) % 2 ? "..." : "."}` : ""}${san}`);
        text.append(mv, document.createTextNode(" "));
      });
      if (line && line.sans.length < r!.bestPv!.length) text.append(document.createTextNode("(이후 생략)"));
      prev.setAttribute("aria-disabled", String(step === 0));
      next.setAttribute("aria-disabled", String(!line || step >= line.sans.length));
    }

    if (this.coachIdx !== this.idx) {
    this.coachIdx = this.idx;
    coach.replaceChildren();
    if (ply < 0) coach.append(el("p", "as-coach-title", "시작 국면이에요."));
    else if (r) {
      const title = el("p", "as-coach-title");
      title.append(this.badge(moveInfo(r), r.book ? "book" : r.primary.toLowerCase()), document.createTextNode(coachLine(r)));
      coach.append(title);
      const loss = lossText(r);
      if (loss) coach.append(el("p", "as-coach-sub", loss));
      if (bad) coach.append(el("p", "as-coach-sub", `최선: ${r.bestSan}`));
      const reason = !r.book && r.bestPv ? reasonText(replay.positions[ply], r.uci, r.primary, r.bestPv, r.playedPv, r.eval) : "";
      if (reason) coach.append(el("p", "as-coach-sub as-reason", reason));
    } else coach.append(el("p", "as-coach-title", `${moveNumber(ply)} ${replay.moves[ply].san}`));
    }
    if (this.sum) {
      if (this.idx > 0 && this.sum.contains(document.activeElement)) this.screen.focus({ preventScroll: true }); // keep the arrow keys alive
      this.sum.hidden = this.idx > 0;
    }
    if (this.bestBtn) {
      this.bestBtn.setAttribute("aria-pressed", String(line ? true : showArrow));
      this.bestBtn.setAttribute("aria-disabled", String(!r?.bestUci));
    }
    const end = replay.positions.length - 1;
    // aria-disabled (not disabled) so a focused button keeps focus and the arrow keys keep working
    this.controls.forEach((b, n) => b.setAttribute("aria-disabled", String(n < 2 ? this.idx === 0 : this.idx === end)));
    this.screen.querySelector(".as-actions [data-action=next]")?.setAttribute("aria-disabled", String(this.idx === end));
    this.markActive();
    this.updateEval();
  }

  private arrow(uci: string, flipped: boolean): SVGElement {
    const { x1, y1, x2, y2 } = arrowPoints(uci.slice(0, 2), uci.slice(2, 4), flipped);
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 8 8");
    svg.setAttribute("class", "as-arrow");
    svg.setAttribute("aria-hidden", "true");
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    // one outline for shaft and head, starting past the piece on the from-square so it stays visible
    const nx = -uy, ny = ux, shaft = 0.075, wing = 0.2;
    const sx = x1 + ux * 0.3, sy = y1 + uy * 0.3, bx = x2 - ux * 0.34, by = y2 - uy * 0.34;
    const shape = document.createElementNS(ns, "polygon");
    shape.setAttribute("points", [[sx + nx * shaft, sy + ny * shaft], [bx + nx * shaft, by + ny * shaft], [bx + nx * wing, by + ny * wing], [x2, y2],
      [bx - nx * wing, by - ny * wing], [bx - nx * shaft, by - ny * shaft], [sx - nx * shaft, sy - ny * shaft]].map((p) => p.map((v) => v.toFixed(3)).join(",")).join(" "));
    svg.append(shape);
    return svg;
  }

  /** Same effect as the main board: pills only the first time this position is shown (and for ~2s). */
  private renderMate(fen: string | null, files: readonly string[], ranks: readonly number[]): void {
    const info = fen && checkmateInfo(fen);
    if (!info || !this.board) {
      this.mateFen = null;
      if (this.mateTimer !== null) { window.clearTimeout(this.mateTimer); this.mateTimer = null; }
      return;
    }
    const fresh = this.mateFen !== fen;
    if (fresh) {
      this.mateFen = fen;
      this.mateUntil = Date.now() + MATE_PILL_MS;
      if (this.mateTimer !== null) window.clearTimeout(this.mateTimer);
      this.mateTimer = window.setTimeout(() => {
        this.mateTimer = null;
        if (this.mateFen === fen) this.board?.querySelectorAll(".mate-pill-anchor").forEach((n) => n.remove());
      }, MATE_PILL_MS);
    }
    markCheckmate(this.board, info, files, ranks, fresh, Date.now() < this.mateUntil);
  }

  /** Leaves the full-screen review: drops its DOM and state so the next open starts fresh. */
  closeScreen(): void {
    if (this.mateTimer !== null) { window.clearTimeout(this.mateTimer); this.mateTimer = null; }
    this.mateFen = null;
    this.replay = null; this.board = this.coach = this.list = this.sum = this.bestBtn = this.lineBox = null; this.controls = [];
    this.series = undefined; this.evalBar = this.graph = null;
    this.idx = 0; this.filter = "all"; this.bestOn = null; this.lineStep = null; this.coachIdx = -1;
    this.screen.replaceChildren();
  }

  private click(e: Event): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!t || !e.currentTarget || !(e.currentTarget as HTMLElement).contains(t)) return;
    switch (t.dataset.action) {
      case "open": this.handlers.onOpen(t.dataset.id ?? ""); break;
      case "cancel": this.handlers.onCancel(); break;
      case "retry": this.handlers.onRetry(t.dataset.id ?? ""); break;
      case "back": this.handlers.onBack(); break;
      case "exit": this.handlers.onScreen(false); break;
      case "start": this.go(1); break;
      case "line-prev": case "line-next": if (t.getAttribute("aria-disabled") !== "true" && this.lineStep !== null) { this.lineStep += t.dataset.action === "line-next" ? 1 : -1; this.update(); } break;
      case "best": if (this.bestBtn?.getAttribute("aria-disabled") !== "true" && this.hasLine(this.idx - 1)) { this.lineStep = this.lineStep === null ? 0 : null; this.update(); } else if (this.bestBtn?.getAttribute("aria-disabled") !== "true") { this.bestOn = this.bestBtn?.getAttribute("aria-pressed") !== "true"; this.update(); } break;
      case "first": this.go(0); break;
      case "prev": this.go(this.idx - 1); break;
      case "next": if (t.getAttribute("aria-disabled") !== "true") this.go(this.idx + 1); break;
      case "last": this.go(Infinity); break;
      case "graph": {
        const n = (this.replay?.positions.length ?? 1) - 1, r = (t.querySelector(".as-plot") ?? t).getBoundingClientRect(), ev = e as MouseEvent;
        if (ev.detail > 0 && r.width > 0 && n > 0) this.go(Math.round(((Math.min(Math.max(ev.clientX, r.left), r.right) - r.left) / r.width) * n));
        break;
      }
      case "goto": this.go(Number(t.dataset.ply) + 1); break;
      case "filter": this.filter = t.dataset.filter === "mistakes" ? "mistakes" : "all"; this.renderList(); break;
    }
  }

  dispose(): void {
    for (const node of [this.container, this.screen]) {
      node.removeEventListener("click", this.onClick);
      node.removeEventListener("keydown", this.onKey);
    }
    document.removeEventListener("keydown", this.onBodyKey);
    this.closeScreen();
    this.reset();
  }
}
