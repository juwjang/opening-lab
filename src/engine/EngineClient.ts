export interface EngineLine { index: number; depth: number; scoreType: "cp" | "mate"; score: number; moves: string[] }
export interface SearchResult { bestMove: string; lines: EngineLine[] }
export interface SearchOptions { multiPV?: number; elo?: number; movetime?: number; depth?: number; skill?: number }

export class EngineClient {
  private worker: Worker;
  private ready: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();
  readonly options = new Set<string>();

  constructor() {
    this.worker = new Worker(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`);
    this.ready = this.initialize();
  }

  private async initialize(): Promise<void> {
    const done = this.waitFor((line) => {
      const match = /^option name (.+?) type /.exec(line);
      if (match) this.options.add(match[1]);
      return line === "uciok";
    });
    this.worker.postMessage("uci");
    await done;
  }

  private waitFor(predicate: (line: string) => boolean, timeout = 20000): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => { cleanup(); reject(new Error("엔진 응답이 너무 늦어요. 잠시 뒤 다시 시도해 주세요.")); }, timeout);
      const onMessage = (event: MessageEvent<string>) => {
        const line = String(event.data).trim();
        if (predicate(line)) { cleanup(); resolve(line); }
      };
      const onError = () => { cleanup(); reject(new Error("체스 엔진을 불러오지 못했어요. 새로고침하거나 최신 Chrome·Edge·Firefox에서 열어 주세요.")); };
      const cleanup = () => { window.clearTimeout(timer); this.worker.removeEventListener("message", onMessage); this.worker.removeEventListener("error", onError); };
      this.worker.addEventListener("message", onMessage);
      this.worker.addEventListener("error", onError);
    });
  }

  search(fen: string, options: SearchOptions = {}): Promise<SearchResult> {
    const run = async (): Promise<SearchResult> => {
      await this.ready;
      const lines = new Map<number, EngineLine>();
      const limit = options.elo !== undefined && this.options.has("UCI_LimitStrength") && this.options.has("UCI_Elo");
      this.worker.postMessage(`setoption name UCI_LimitStrength value ${limit}`);
      if (limit) this.worker.postMessage(`setoption name UCI_Elo value ${options.elo}`);
      else this.worker.postMessage(`setoption name Skill Level value ${options.skill ?? 20}`);
      this.worker.postMessage(`setoption name MultiPV value ${options.multiPV ?? 1}`);
      const ready = this.waitFor((line) => line === "readyok");
      this.worker.postMessage("isready");
      await ready;
      const done = this.waitFor((line) => {
        const match = /^info depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+).*? pv (.+)$/.exec(line);
        if (match) {
          const item: EngineLine = { depth: Number(match[1]), index: Number(match[2]), scoreType: match[3] as "cp" | "mate", score: Number(match[4]), moves: match[5].split(" ") };
          if (!lines.has(item.index) || item.depth >= lines.get(item.index)!.depth) lines.set(item.index, item);
        }
        return line.startsWith("bestmove ");
      }, 30000);
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(options.depth ? `go depth ${options.depth}` : `go movetime ${options.movetime ?? 700}`);
      const best = await done;
      return { bestMove: best.split(" ")[1], lines: [...lines.values()].sort((a, b) => a.index - b.index) };
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  stop(): void { this.worker.postMessage("stop"); }
  terminate(): void { this.worker.terminate(); }
}
