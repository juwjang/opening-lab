import { expect, test } from "@playwright/test";

test("AI 대국은 새로고침 뒤 이어 둘 수 있고, 기권하면 패배로 저장돼요", async ({ page }) => {
  const count = page.locator(".move-count");
  const openAiDialog = () => page.locator('[data-dialog="ai-dialog"]').click();
  await page.goto("/");
  await openAiDialog();
  await expect(page.locator(".resume-ai")).toBeHidden();
  await page.getByRole("button", { name: "AI와 대국 시작" }).click();
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  await expect(count).toHaveText("2수", { timeout: 30_000 }); // AI가 응수함

  await page.reload();
  await expect(count).toHaveText("0수");
  await openAiDialog();
  await page.getByRole("button", { name: /이어 두기/ }).click();
  await expect(count).toHaveText("2수", { timeout: 30_000 });

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "기권" }).click();
  await expect(page.locator(".coach-title")).toHaveText("기권했어요");
  await openAiDialog();
  await expect(page.locator(".ai-message")).toBeVisible();
  await expect(page.locator(".resume-ai")).toBeHidden(); // 기권한 판은 이어 둘 수 없음
  await page.locator(".ai-dialog .dialog-close").click();
  await page.locator('[data-dialog="analysis-dialog"]').click();
  await page.locator('.analysis-choice[data-target="game-review-dialog"]').click();
  await expect(page.locator(".game-review-game")).toHaveCount(1);
  await expect(page.locator(".game-review-game")).toContainText("0-1");
});
