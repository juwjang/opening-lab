import { Chess } from "chess.js";
import { MAX_REVIEW_PLIES } from "../review/analyzeGame";
import { replayPgn } from "../review/replay";

export interface ImportedGame { pgn: string; result: string; plyCount: number; firstOnly: boolean; side: "w" | "b" | undefined }
export type ImportResult = { ok: true; game: ImportedGame } | { ok: false; error: string };

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const RESULTS = ["1-0", "0-1", "1/2-1/2", "*"];
export const MAX_IMPORT_CHARS = 1_000_000;
export const MAX_SAVED_PGN_CHARS = 100_000; // well under the backup validator's 1,000,000
const TOO_LONG = "PGN이 너무 길어요. 100,000자 이하로 줄여 주세요.";
const fail = (error: string): ImportResult => ({ ok: false, error });
const header = (text: string, name: string) => text.match(new RegExp(String.raw`^\[${name}\s+"([^"]*)"\]`, "mi"))?.[1];

export function prepareImportedGame(text: string, side: "w" | "b" | undefined): ImportResult {
  if (text.length > MAX_IMPORT_CHARS) return fail(TOO_LONG);
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!clean) return fail("PGN을 입력해 주세요.");
  // comments are blanked (same length) so tags or [Event lines inside them are never mistaken for real ones
  const masked = maskComments(clean);
  const firstTag = masked.search(/^\[\w+\s+"/m);
  const start = firstTag > 0 && !/\d\./.test(masked.slice(0, firstTag)) ? firstTag : 0; // drop leading junk
  // chess.js rejects a second game, so cut at an [Event line that follows movetext and keep the first game
  const movetext = movetextStart(masked, start);
  const rel = movetext < 0 ? -1 : masked.slice(movetext).search(/^\[Event /m);
  const cut = rel < 0 ? -1 : movetext + rel;
  const end = cut < 0 ? clean.length : cut;
  const bare = masked.slice(start, end);
  // chess.js also rejects backslash-escaped quotes in tags, 0-0 castling and a doubled result token
  const first = clean.slice(start, end)
    .split("\n").map((l) => (l.startsWith("[") ? l.replace(/\\"/g, "'") : l.replace(/\b0-0-0\b/g, "O-O-O").replace(/\b0-0\b/g, "O-O"))).join("\n");
  const tail = tailResults(first);
  const normalised = tail.count > 1 ? first.slice(0, tail.end) + " " + tail.last : first;

  const variant = header(bare, "Variant");
  if (variant && !/^(standard|chess)$/i.test(variant)) return fail("PGN을 읽을 수 없어요. 변형 규칙은 지원하지 않아요.");
  const fen = header(bare, "FEN");
  if (fen && fen !== START_FEN) return fail("시작 국면이 있는 PGN은 지원하지 않아요.");

  const chess = new Chess();
  try { chess.loadPgn(normalised); } catch (e) { return fail(`PGN을 읽을 수 없어요. ${e instanceof Error ? e.message : ""}`.trim()); }
  const moves = chess.history({ verbose: true });
  if (!moves.length) return fail("PGN에 읽을 수 있는 수가 없어요.");
  if (moves[0].before !== START_FEN) return fail("시작 국면이 있는 PGN은 지원하지 않아요.");
  if (moves.length > MAX_REVIEW_PLIES) return fail(`분석은 최대 ${MAX_REVIEW_PLIES}반수까지만 지원해요.`);

  // chess.js fills a missing Result header with "*", so read the raw text; mate is objective and beats any header
  const token = tailResults(bare).last;
  const candidate = [header(bare, "Result"), token].find((v) => v && v !== "*" && RESULTS.includes(v));
  const result = chess.isCheckmate() ? (chess.turn() === "w" ? "0-1" : "1-0")
    : candidate ?? (chess.isGameOver() ? "1/2-1/2" : "*");
  const heads = { ...chess.getHeaders(), Result: result };
  const tags = Object.entries(heads).map(([k, v]) => `[${k} "${String(v).replace(/[\\"]/g, "\\$&")}"]`).join("\n");
  const body = moves.map((m, i) => (i % 2 ? m.san : `${i / 2 + 1}. ${m.san}`)).join(" ");
  const pgn = `${tags}

${body} ${result}`;
  if (pgn.length > MAX_SAVED_PGN_CHARS) return fail(TOO_LONG);
  if (!replayPgn(pgn)) return fail("PGN을 읽을 수 없어요. 저장한 기록을 다시 열 수 없어요."); // a saved game must re-open in the list
  return { ok: true, game: { pgn, result, plyCount: moves.length, firstOnly: cut >= 0, side } };
}

// every helper below is a single linear pass: this runs on up to 1MB of arbitrary text
function maskComments(s: string): string {
  const out: string[] = [];
  for (let i = 0; i < s.length;) {
    const open = s[i] === "{";
    const close = open ? s.indexOf("}", i) : s.indexOf("{", i);
    const e = open ? (close < 0 ? s.length : close + 1) : close < 0 ? s.length : close;
    out.push(open ? s.slice(i, e).replace(/[^\n]/g, " ") : s.slice(i, e));
    i = e;
  }
  return out.join("");
}

function movetextStart(s: string, from: number): number {
  for (let pos = from; pos < s.length;) {
    const nl = s.indexOf("\n", pos);
    const line = s.slice(pos, nl < 0 ? s.length : nl);
    if (line.trim() && !line.startsWith("[")) return pos;
    if (nl < 0) break;
    pos = nl + 1;
  }
  return -1;
}

// trailing run of result tokens: where the text before them ends, the last token, how many
function tailResults(s: string): { end: number; last: string | undefined; count: number } {
  let end = s.length, last: string | undefined, count = 0;
  for (;;) {
    while (end > 0 && /\s/.test(s[end - 1])) end--;
    let k = end;
    while (k > 0 && !/\s/.test(s[k - 1])) k--;
    if (!RESULTS.includes(s.slice(k, end))) return { end, last, count };
    last ??= s.slice(k, end);
    count++;
    end = k;
  }
}
