import { expect, test } from "@playwright/test";

test("만약에 모드: 못 두는 이유를 알려 주고, 응수를 재생하고, 원래 자리로 돌아와요", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "수순 연습 시작" }).click();
  const coach = page.locator(".review-coach");
  const count = page.locator(".move-count");
  const whatIf = page.locator(".whatif-button");
  const play = async (from: string, to: string) => { await page.locator(`[data-square="${from}"]`).click(); await page.locator(`[data-square="${to}"]`).click(); };
  await expect(coach).toContainText("오프닝 연습");
  await whatIf.click();
  await expect(whatIf).toHaveAttribute("aria-pressed", "true");
  // 양쪽을 모두 둔다. 1.d4 e6 2.Nc3 Bb4 뒤 c3 나이트는 e1 킹에 핀이에요.
  for (const [from, to] of [["d2", "d4"], ["e7", "e6"], ["b1", "c3"], ["f8", "b4"]]) await play(from, to);
  await expect(count).toHaveText("4수");
  await play("c3", "e4");
  await expect(coach).toContainText("c3 나이트는 핀이에요");
  await expect(page.locator(".coach-mint-arrow.is-pin")).toHaveCount(1);
  await expect(count).toHaveText("4수");
  // 다른 수를 두면 엔진의 응수가 화살표로 나오고, 재생 버튼이 그 수순을 보드에 둬요.
  await play("a2", "a3");
  await expect(page.locator(".coach-mint-arrow.is-pin")).toHaveCount(0);
  const replay = page.locator(".whatif-play");
  await expect(replay).toBeEnabled({ timeout: 30_000 });
  await expect(coach).toContainText("최선의 응수");
  await replay.click();
  await expect(count).not.toHaveText("5수", { timeout: 10_000 });
  // 다시 누르면 연습하던 자리와 안내로 돌아오고, 연습은 그대로 이어져요.
  await whatIf.click();
  await expect(whatIf).toHaveAttribute("aria-pressed", "false");
  await expect(count).toHaveText("0수");
  await expect(coach).toContainText("오프닝 연습");
  await expect(replay).toBeHidden();
  await expect(page.locator(".hint-button")).toBeEnabled();
});
