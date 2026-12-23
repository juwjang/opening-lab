import { expect, test, type Page } from "@playwright/test";

const move = async (page: Page, from: string, to: string) => {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
};

test("수순 연습에서 잡은 기물과 점수 차이가 보드 위아래에 보이고, 퍼즐에서는 비어 있어요", async ({ page }) => {
  await page.goto("/");
  const top = page.locator(".captured-top"), bottom = page.locator(".captured-bottom");
  // 스칸디나비안을 흑으로: 1.e4 d5 2.exd5 Qxd5 — 서로 폰을 하나씩 잡아요.
  await page.locator(".opening-picker").click();
  await page.locator("#opening-search").fill("스칸디나비안");
  await page.locator(".opening-option", { hasText: "스칸디나비안 디펜스" }).click();
  await page.locator(".practice-toggles").getByRole("button", { name: "흑" }).click();
  await page.locator(".start-training").click();
  await expect(page.locator(".move-list")).toContainText("e4");
  await move(page, "d7", "d5");
  // 상대가 내 폰을 잡은 직후: 위쪽(상대)에 흑 폰 하나와 +1.
  await expect(top).toHaveAttribute("aria-label", "상대가 잡은 기물: 흑 폰, 1점 앞서요");
  await expect(top.locator(".captured-piece")).toHaveCount(1);
  await expect(top.locator(".captured-lead")).toHaveText("+1");
  await expect(bottom.locator(".captured-piece")).toHaveCount(0);
  await move(page, "d8", "d5");
  await expect(bottom).toHaveAttribute("aria-label", "내가 잡은 기물: 백 폰");
  await expect(bottom.locator(".captured-piece")).toHaveCount(1);
  await expect(page.locator(".captured-lead")).toHaveCount(0); // 동점이면 점수는 숨겨요
  // 퍼즐은 중간 국면에서 시작하므로 잡은 기물을 표시하지 않아요.
  await page.locator('[data-dialog="puzzle-dialog"]').click();
  await page.locator(".puzzle-pack").getByRole("button", { name: "시작" }).click();
  await expect(page.locator("dialog.puzzle-dialog")).toBeHidden();
  await expect(page.locator(".captured-piece")).toHaveCount(0);
  await expect(top).toHaveAttribute("aria-label", "상대가 잡은 기물: 없음");
});
