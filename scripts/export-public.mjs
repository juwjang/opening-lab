// 사용법: node scripts/export-public.mjs <대상 폴더>
// 추적 중인 파일 중 비공개·작업용 파일을 뺀 나머지를 대상 폴더로 복사해요. git init은 하지 않아요.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const EXCLUDE = [/^\.claude\//, /^CLAUDE_HANDOFF\./, /^avl_lr_case_explanation_ko\.md$/, /^docs\//, /^dist\//, /^node_modules\//];
const target = process.argv[2];
if (!target) { console.error("대상 폴더를 인자로 주세요."); process.exit(1); }
const dest = resolve(target);
if (existsSync(dest) && readdirSync(dest).length) { console.error(`대상 폴더가 비어 있지 않아요: ${dest}`); process.exit(1); }

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
let count = 0;
for (const file of files) {
  if (EXCLUDE.some((re) => re.test(file)) || !existsSync(file)) continue;
  mkdirSync(dirname(resolve(dest, file)), { recursive: true });
  copyFileSync(file, resolve(dest, file));
  count++;
}
console.log(`${count}개 파일을 ${dest}로 복사했어요. (${files.length - count}개 제외)`);
