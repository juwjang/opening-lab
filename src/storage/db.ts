import type { LineProgress } from "../progress/progress";
import type { Opening } from "../openings/catalog";
import type { GameReview } from "../review/types";
import { usableReview } from "../review/validate";

const DB_NAME = "opening-lab";
const STORE = "progress";
let database: Promise<IDBDatabase> | undefined;
let lastSnapshotMs = 0;

function nextSnapshotTime(): string {
  lastSnapshotMs = Math.max(Date.now(), lastSnapshotMs + 1);
  return new Date(lastSnapshotMs).toISOString();
}

function openDatabase(): Promise<IDBDatabase> {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 3);
      let blocked = false;
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "key" });
        if (!request.result.objectStoreNames.contains("snapshots")) request.result.createObjectStore("snapshots", { keyPath: "id" });
        if (!request.result.objectStoreNames.contains("openings")) request.result.createObjectStore("openings", { keyPath: "openingId" });
        if (!request.result.objectStoreNames.contains("settings")) request.result.createObjectStore("settings", { keyPath: "key" });
        if (!request.result.objectStoreNames.contains("games")) request.result.createObjectStore("games", { keyPath: "id" });
      };
      request.onsuccess = () => {
        if (blocked) { request.result.close(); return; }
        request.result.onversionchange = () => { request.result.close(); database = undefined; };
        resolve(request.result);
      };
      request.onblocked = () => { blocked = true; database = undefined; reject(new Error("다른 탭에서 앱을 닫은 뒤 다시 시도해 주세요.")); };
      request.onerror = () => { database = undefined; reject(request.error); };
    });
  }
  return database;
}

export async function getProgress(key: string): Promise<LineProgress | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result as LineProgress | undefined);
    request.onerror = () => reject(request.error);
  });
}

export async function saveProgress(progress: LineProgress): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(progress);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try { return await navigator.storage?.persist?.() ?? false; } catch { return false; }
}

export async function getAllProgress(): Promise<LineProgress[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as LineProgress[]);
    request.onerror = () => reject(request.error);
  });
}

export interface SavedOpening extends Opening { updatedAt: string }
export interface SettingRecord { key: string; value: unknown; updatedAt: string }
export interface SavedGame { id: string; playedAt: string; openingId?: string; pgn: string; result: string; side?: "w" | "b"; startPly?: number; difficulty?: string; review?: GameReview }
export interface AppData { progress: LineProgress[]; openings: SavedOpening[]; settings: SettingRecord[]; games: SavedGame[] }
interface Snapshot extends AppData { id: string; createdAt: string }

export async function getAppData(): Promise<AppData> {
  const db = await openDatabase();
  const stores = [STORE, "openings", "settings", "games"];
  const tx = db.transaction(stores, "readonly");
  const read = (name: string) => new Promise<unknown[]>((resolve, reject) => {
    const request = tx.objectStore(name).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const [progress, openings, settings, games] = await Promise.all(stores.map(read));
  return { progress: progress as LineProgress[], openings: openings as SavedOpening[], settings: settings as SettingRecord[], games: games as SavedGame[] };
}

export async function getAllOpenings(): Promise<SavedOpening[]> { return (await getAppData()).openings; }
export async function saveOpening(opening: Opening): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("openings", "readwrite");
    tx.objectStore("openings").put({ ...opening, updatedAt: new Date().toISOString() } satisfies SavedOpening);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}
export async function saveSetting(key: string, value: unknown): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    tx.objectStore("settings").put({ key, value, updatedAt: new Date().toISOString() } satisfies SettingRecord);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}
export async function saveGame(game: SavedGame): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("games", "readwrite");
    tx.objectStore("games").put(game);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}

export async function getAllGames(): Promise<SavedGame[]> {
  return (await getAppData()).games.sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt));
}

export async function saveGameReview(id: string, review: GameReview): Promise<boolean> {
  const db = await openDatabase();
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction("games", "readwrite");
    const store = tx.objectStore("games");
    let found = false;
    const request = store.get(id);
    request.onsuccess = () => { const game = request.result as SavedGame | undefined; if (game) { found = true; store.put({ ...game, review }); } };
    tx.oncomplete = () => resolve(found); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  });
}

export async function mergeAppDataWithSnapshot(incoming: AppData): Promise<void> {
  const db = await openDatabase();
  const names = [STORE, "openings", "settings", "games"];
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([...names, "snapshots"], "readwrite");
    const requests = names.map((name) => tx.objectStore(name).getAll());
    let pending = requests.length;
    const results: unknown[][] = [];
    requests.forEach((request, index) => {
      request.onsuccess = () => { results[index] = request.result; pending -= 1; if (!pending) {
        const current: AppData = { progress: results[0] as LineProgress[], openings: results[1] as SavedOpening[], settings: results[2] as SettingRecord[], games: results[3] as SavedGame[] };
        tx.objectStore("snapshots").put({ id: crypto.randomUUID(), createdAt: nextSnapshotTime(), ...current } satisfies Snapshot);
        const mergeBy = <T>(store: string, existing: T[], next: T[], id: (item: T) => string, time: (item: T) => string) => {
          const table = new Map(existing.map((item) => [id(item), item]));
          for (const item of next) { const old = table.get(id(item)); if (!old || Date.parse(time(item)) > Date.parse(time(old))) tx.objectStore(store).put(item); }
        };
        mergeBy(STORE, current.progress, incoming.progress, (item) => item.key, (item) => item.updatedAt);
        mergeBy("openings", current.openings, incoming.openings, (item) => item.openingId, (item) => item.updatedAt);
        mergeBy("settings", current.settings, incoming.settings, (item) => item.key, (item) => item.updatedAt);
        const existingGames = new Map(current.games.map((item) => [item.id, item]));
        for (const game of incoming.games) {
          const old = existingGames.get(game.id);
          // An AI game is rewritten as it is played, so a later save of the same game replaces the older one.
          if (!old || (old.pgn !== game.pgn && Date.parse(game.playedAt) > Date.parse(old.playedAt))) tx.objectStore("games").put(game);
          else if (old.pgn === game.pgn && !usableReview(old)) {
            const review = usableReview(game);
            if (review) tx.objectStore("games").put({ ...old, ...(old.side ? {} : game.side ? { side: game.side } : {}), ...(old.startPly !== undefined || game.startPly === undefined ? {} : { startPly: game.startPly }), review });
          }
        }
      } };
    });
    tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); tx.oncomplete = () => resolve();
  });
}

export async function restoreLatestSnapshot(): Promise<boolean> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const stores = [STORE, "snapshots", "openings", "settings", "games"];
    const tx = db.transaction(stores, "readwrite");
    const snapshots = tx.objectStore("snapshots");
    const progress = tx.objectStore(STORE);
    const snapshotsRequest = snapshots.getAll();
    const requests = [progress.getAll(), tx.objectStore("openings").getAll(), tx.objectStore("settings").getAll(), tx.objectStore("games").getAll()];
    const currentValues: unknown[][] = [];
    let restored = false;
    let pending = requests.length + 1;
    const finishReads = () => {
      pending -= 1;
      if (pending !== 0) return;
      const latest = (snapshotsRequest.result as Snapshot[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!latest) return;
      snapshots.put({ id: crypto.randomUUID(), createdAt: nextSnapshotTime(), progress: currentValues[0] as LineProgress[], openings: currentValues[1] as SavedOpening[], settings: currentValues[2] as SettingRecord[], games: currentValues[3] as SavedGame[] } satisfies Snapshot);
      for (const name of [STORE, "openings", "settings", "games"]) tx.objectStore(name).clear();
      for (const item of latest.progress ?? []) progress.put(item);
      for (const item of latest.openings ?? []) tx.objectStore("openings").put(item);
      for (const item of latest.settings ?? []) tx.objectStore("settings").put(item);
      for (const item of latest.games ?? []) tx.objectStore("games").put(item);
      restored = true;
    };
    snapshotsRequest.onsuccess = finishReads;
    requests.forEach((request, index) => { request.onsuccess = () => { currentValues[index] = request.result; finishReads(); }; });
    tx.oncomplete = () => resolve(restored);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
