import { progressKey, type LineProgress } from "../progress/progress";
import { isValidReview } from "../review/validate";
import { getAppData, mergeAppDataWithSnapshot, restoreLatestSnapshot, type AppData, type SavedGame, type SavedOpening, type SettingRecord } from "../storage/db";

interface Backup extends AppData { schemaVersion: 2; exportedAt: string }
// Older backups copied the built-in catalog with this stamp; stored copies would shadow catalog updates.
export const isUserOpening = (opening: SavedOpening): boolean => opening.updatedAt !== "1970-01-01T00:00:00.000Z";
const isDate =(value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

function validateProgress(value: unknown): value is LineProgress {
  const item = value as LineProgress;
  return Boolean(item && typeof item.openingId === "string" && typeof item.lineId === "string" && ["w", "b"].includes(item.side) &&
    item.key === progressKey(item.openingId, item.lineId, item.side) && Number.isInteger(item.streak) && item.streak >= 0 &&
    Number.isInteger(item.reviewIndex) && item.reviewIndex >= 0 && item.reviewIndex <= 4 &&
    ["새 항목", "연습 중", "복습 필요", "익힘"].includes(item.status) && isDate(item.updatedAt) &&
    (item.nextReviewAt === null || isDate(item.nextReviewAt)));
}

function validateOpening(value: unknown): value is SavedOpening {
  const item = value as SavedOpening;
  const validLines = item && Array.isArray(item.lines) && item.lines.length > 0 && item.lines.length <= 500 && item.lines.every((line) => line && typeof line.lineId === "string" && typeof line.title === "string" && Array.isArray(line.moves) &&
    line.moves.length > 0 && line.moves.length <= 300 && line.moves.every((move) => typeof move === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)));
  return Boolean(item && typeof item.openingId === "string" && item.openingId.length > 0 && item.openingId.length < 161 &&
    typeof item.name === "string" && item.name.length > 0 && item.name.length < 200 && typeof item.eco === "string" &&
    ["기초", "초급", "중급", "고급", "전문"].includes(item.stage) && validLines &&
    new Set(item.lines.map((line) => line.lineId)).size === item.lines.length && isDate(item.updatedAt));
}

function validateSetting(value: unknown): value is SettingRecord {
  const item = value as SettingRecord;
  return Boolean(item && typeof item.key === "string" && item.key.length > 0 && item.key.length < 160 && isDate(item.updatedAt) && "value" in item);
}

function validateGame(value: unknown): value is SavedGame {
  const item = value as SavedGame;
  return Boolean(item && typeof item.id === "string" && item.id.length > 0 && isDate(item.playedAt) && typeof item.pgn === "string" && item.pgn.length <= 1000000 && typeof item.result === "string");
}

// Drop only the malformed optional fields; the game itself is still imported.
function sanitizeGame(game: SavedGame): SavedGame {
  if (!game || typeof game !== "object") return game;
  const { side, startPly, review, ...rest } = game;
  return { ...rest, ...(side === "w" || side === "b" ? { side } : {}), ...(Number.isInteger(startPly) && startPly! >= 0 ? { startPly } : {}), ...(isValidReview(review) ? { review } : {}) };
}

export async function exportBackup(): Promise<void> {
  const local = await getAppData();
  const backup: Backup = { schemaVersion: 2, exportedAt: new Date().toISOString(), ...local, openings: local.openings.filter(isUserOpening) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `opening-lab-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importBackup(text: string): Promise<number> {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("JSON 파일을 읽을 수 없습니다."); }
  if (!parsed || typeof parsed !== "object") throw new Error("백업 형식이 올바르지 않습니다.");
  const value = parsed as { schemaVersion?: number; progress?: unknown; openings?: unknown; settings?: unknown; games?: unknown };
  let data: AppData;
  if (value.schemaVersion === 1 && Array.isArray(value.progress)) {
    data = { progress: value.progress as LineProgress[], openings: [], settings: [], games: [] };
  } else if (value.schemaVersion === 2 && Array.isArray(value.progress) && Array.isArray(value.openings) && Array.isArray(value.settings) && Array.isArray(value.games)) {
    data = { progress: value.progress as LineProgress[], openings: value.openings as SavedOpening[], settings: value.settings as SettingRecord[], games: (value.games as SavedGame[]).map(sanitizeGame) };
  } else throw new Error("지원하지 않는 백업 형식입니다.");
  const hasDuplicate = <T>(items: T[], key: (item: T) => string) => new Set(items.map(key)).size !== items.length;
  if (data.progress.some((item) => !validateProgress(item)) || hasDuplicate(data.progress, (item) => item.key) ||
      data.openings.some((item) => !validateOpening(item)) || hasDuplicate(data.openings, (item) => item.openingId) ||
      data.settings.some((item) => !validateSetting(item)) || hasDuplicate(data.settings, (item) => item.key) ||
      data.games.some((item) => !validateGame(item)) || hasDuplicate(data.games, (item) => item.id)) {
    throw new Error("백업 데이터가 올바르지 않습니다. 기존 기록은 변경되지 않았습니다.");
  }
  await mergeAppDataWithSnapshot({ ...data, openings: data.openings.filter(isUserOpening) });
  return data.progress.length;
}

export { restoreLatestSnapshot };
