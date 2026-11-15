import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const files = ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"];
const dest = resolve("public/engine");
await mkdir(dest, { recursive: true });
for (const file of files) await copyFile(resolve("node_modules/stockfish/bin", file), resolve(dest, file));
