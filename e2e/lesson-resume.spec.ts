import { expect, test } from "@playwright/test";

test("새로고침해도 하던 레슨 단계로 돌아와요", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".chess-board")).toBeVisible();
  await page.locator('.mode-toggle button[data-mode="lesson"]').click();
  await page.locator(".lesson-picker").click();
  await page.getByRole("option", { name: /^레슨 1 · / }).click();
  const coach = page.locator(".review-coach");
  await expect(coach).toContainText("레슨 1 · 1/10단계");

  await page.reload();
  await expect(coach).toContainText("레슨 1 · 1/10단계");

  // 기본 오프닝(시실리안, 백)의 첫 단계 수순이에요. 카탈로그가 바뀌면 이 세 수도 바꿔야 해요.
  const moves = page.locator(".move-list li:not(.empty-moves)");
  for (const [n, from, to] of [[1, "e2", "e4"], [2, "g1", "f3"], [3, "d2", "d4"]] as const) {
    await expect(async () => {
      await page.locator(`[data-square="${from}"]`).click();
      await page.locator(`[data-square="${to}"]`).click();
      await expect(moves).toHaveCount(n, { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
  }
  await expect(page.locator(".completion-status")).toContainText("1/10단계 완료");
  // 상대가 응수한 뒤에도 내 수의 이유가 남아요: 단계가 끝날 때까지 내 수 3개와 상대 수 2개의 이유가 모두 보여요.
  await expect(page.locator(".move-reasons .is-mine")).toHaveCount(3);
  await expect(page.locator(".move-reasons .is-opponent")).toHaveCount(2);
  await expect(page.locator(".completion-status")).not.toContainText("저장하는 중");

  // 끝낸 단계 다음부터 이어져요.
  await page.reload();
  await expect(coach).toContainText("레슨 1 · 2/10단계");
});
