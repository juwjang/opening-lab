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
});

test("정보 · 라이선스 창이 열려요", async ({ page }) => {
  await open(page);
  await page.locator('[data-dialog="about-dialog"]').click();
  const dialog = page.locator("dialog.about-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("GPL-3.0");
});
