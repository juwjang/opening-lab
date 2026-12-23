import { expect, test } from "@playwright/test";

test("끌어서 둔 AI 대국과 열어 둔 레슨이 새로고침 뒤에도 서로 덮어쓰지 않아요", async ({ page }) => {
  const count = page.locator(".move-count");
  const coach = page.locator(".review-coach");
  const openAiDialog = () => page.locator('[data-dialog="ai-dialog"]').click();
  await page.goto("/");
  await openAiDialog();
  await page.getByRole("button", { name: "AI와 대국 시작" }).click();
  const centre = async (square: string) => {
    const box = (await page.locator(`[data-square="${square}"]`).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const from = await centre("e2"), to = await centre("e4");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await expect(count).toHaveText("2수", { timeout: 30_000 }); // AI가 응수함

  // 대국을 두다 말고 레슨을 열어요.
  await page.locator('.mode-toggle button[data-mode="lesson"]').click();
  await page.locator(".lesson-picker").click();
  await page.getByRole("option", { name: /^레슨 1 · / }).click();
  await expect(coach).toContainText("레슨 1 · 1/10단계");

  // 새로고침하면 레슨이 다시 열리고, 그만둔 대국은 이어 두기로 남아 있어요.
  await page.reload();
  await expect(coach).toContainText("레슨 1 · 1/10단계");
  await openAiDialog();
  await page.getByRole("button", { name: /이어 두기/ }).click();
  await expect(count).toHaveText("2수");
  await expect(page.locator('[data-square="e4"] .piece-image')).toBeVisible();

  // 대국을 이어 두는 중에 새로고침하면 레슨이 보드를 차지하지 않아요.
  await page.reload();
  await expect(page.locator(".chess-board")).toBeVisible();
  await openAiDialog();
  await expect(page.getByRole("button", { name: /이어 두기/ })).toBeVisible();
  await expect(count).toHaveText("0수");
  await expect(coach).not.toContainText("레슨 1");
});
