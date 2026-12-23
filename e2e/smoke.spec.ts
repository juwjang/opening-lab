import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator(".chess-board")).toBeVisible();
  return errors;
};

test("앱이 열리고 보드가 보여요", async ({ page }) => {
  const errors = await open(page);
  await expect(page).toHaveTitle(/Opening Lab/);
  await expect(page.locator(".board-square")).toHaveCount(64);
  expect(errors).toEqual([]);
});

test("수순 연습을 시작하고 책 수를 두면 기보가 늘어요", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "수순 연습 시작" }).click();
  // 첫 오프닝 라인의 백 첫 수는 알 수 없으니 합법 수 중 e4를 둔다(대부분의 라인이 1.e4 또는 1.d4/Nf3로 시작).
  const move = page.locator(".move-list li:not(.empty-moves)");
  await expect(move).toHaveCount(0);
  const candidates: [string, string][] = [["e2", "e4"], ["d2", "d4"], ["g1", "f3"], ["c2", "c4"]];
  for (const [from, to] of candidates) {
    await page.locator(`[data-square="${from}"]`).click();
    await page.locator(`[data-square="${to}"]`).click();
    if (await move.count()) break;
  }
  await expect(move.first()).toBeVisible({ timeout: 15_000 });
});

test("PGN 대국 분석이 복기 화면을 열어요", async ({ page }) => {
  await open(page);
  await page.locator('[data-dialog="analysis-dialog"]').click();
  await page.locator('.analysis-choice[data-target="pgn-analysis-dialog"]').click();
  await page.locator(".pga-text").fill("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6");
  await page.getByRole("button", { name: "분석 시작" }).click();
  const screen = page.locator(".analysis-screen");
  await expect(screen).toBeVisible({ timeout: 60_000 });
  await expect(screen.locator(".as-eval")).toBeVisible({ timeout: 60_000 });
  await expect(screen.locator(".as-graph")).toBeVisible();
  // 요약이 사라지면 포커스가 본문(body)으로 빠질 수 있어요. 그 상태에서도 화살표 키가 들어야 해요.
  await page.keyboard.press("ArrowRight");
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("ArrowRight");
  await expect(screen.locator(".as-graph")).toHaveAttribute("aria-valuenow", "2");
});

test("정보 · 라이선스 창이 열려요", async ({ page }) => {
  await open(page);
  await page.locator('[data-dialog="about-dialog"]').click();
  const dialog = page.locator("dialog.about-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("GPL-3.0");
});

test("말을 끌면 말 그림이 따라오고 놓은 칸에 수가 두어져요", async ({ page }) => {
  const errors = await open(page);
  const centre = async (square: string) => {
    const box = (await page.locator(`[data-square="${square}"]`).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const from = await centre("e2"), to = await centre("e4");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  // 끌리는 그림은 앱이 직접 그려요: 포인터 아래에 보이고, 원래 칸의 말은 숨겨져요.
  const ghost = page.locator(".piece-ghost");
  await expect(ghost).toBeVisible();
  const box = (await ghost.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - to.x)).toBeLessThan(3);
  expect(Math.abs(box.y + box.height / 2 - to.y)).toBeLessThan(3);
  expect(await ghost.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.locator('[data-square="e2"] .piece-image')).toBeHidden();
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
  await expect(page.locator('[data-square="e4"] .piece-image')).toBeVisible();
  await expect(page.locator('[data-square="e2"] .piece-image')).toHaveCount(0);
  const move = page.locator(".move-list li:not(.empty-moves)");
  await expect(move).toHaveCount(1);
  // 끌기 뒤에도 눌러서 두는 입력은 그대로예요.
  await page.locator('[data-square="e7"]').click();
  await page.locator('[data-square="e5"]').click();
  await expect(page.locator('[data-square="e5"] .piece-image')).toBeVisible();
  // 둘 수 없는 칸에 놓으면 말이 제자리로 돌아와요.
  const g1 = await centre("g1"), g5 = await centre("g5");
  await page.mouse.move(g1.x, g1.y);
  await page.mouse.down();
  await page.mouse.move(g5.x, g5.y, { steps: 5 });
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
  await expect(page.locator('[data-square="g1"] .piece-image')).toBeVisible();
  await expect(page.locator(".is-drag-source, .is-selected")).toHaveCount(0);
  expect(errors).toEqual([]);
});
