import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

// 빌드가 끝나면 dist의 파일 목록과 내용 해시를 sw.js에 넣어요.
// 파일이 하나라도 바뀌면 해시가 달라져서 브라우저가 새 버전을 받아요.
const precache = (): Plugin => ({
  name: "precache",
  apply: "build",
  closeBundle() {
    const files = (readdirSync("dist", { recursive: true }) as string[])
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => file !== "sw.js" && statSync(`dist/${file}`).isFile())
      .sort();
    const hash = createHash("sha256");
    for (const file of files) hash.update(file).update(readFileSync(`dist/${file}`));
    const sw = readFileSync("dist/sw.js", "utf8")
      .replace("__VERSION__", hash.digest("hex").slice(0, 12))
      .replace('["__FILES__"]', JSON.stringify(files));
    writeFileSync("dist/sw.js", sw);
  },
});

export default defineConfig({
  base: "./",
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
  plugins: [precache()],
});
