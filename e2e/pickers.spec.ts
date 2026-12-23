import { expect, test } from "@playwright/test";

test("오프닝 선택 창에서 검색해 고르고, 좁히기만 해서는 오프닝이 바뀌지 않아요", async ({ page }) => {
  await page.goto("/");
  const name = page.locator(".opening-picker-name");
  await expect(name).not.toHaveText("");
  const before = (await name.textContent())!;
  const dialog = page.locator("dialog.opening-dialog");
  await page.locator(".opening-picker").click();
  await expect(dialog).toBeVisible();
  await page.locator("#opening-search").fill("런던");
  await expect(dialog.locator(".opening-option").first()).toContainText(/London|런던/);
  await dialog.locator(".dialog-close").click(); // 검색어가 있을 때 Esc는 브라우저가 검색어부터 지워요
  await expect(name).toHaveText(before); // 좁히기만 하고 닫으면 그대로예요
  await page.locator(".opening-picker").click();
  await page.locator("#opening-search").press("ArrowDown");
  await expect(dialog.locator(".opening-option").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(name).toHaveText(/London|런던/);
  // 색 버튼은 색만 바꾸고 연습 방식(레슨/수순 연습)은 건드리지 않아요.
  await page.locator(".practice-toggles").getByRole("button", { name: "흑" }).click();
  await expect(page.locator("#side-select")).toHaveValue("b");
  await expect(page.locator('[data-mode="line"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".rank-labels span").first()).toHaveText("1"); // 흑 쪽에서 보는 보드
});

test("레슨에서는 오프닝 목록이 계열 하나씩으로 묶이고, 변형 이름으로 찾아도 그 계열이 나와요", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".opening-picker-name")).not.toHaveText("");
  const dialog = page.locator("dialog.opening-dialog");
  const rows = dialog.locator(".opening-option");
  await page.locator(".opening-picker").click();
  await expect(rows).toHaveCount(250); // 수순 연습은 변형마다 한 줄
  await dialog.locator(".dialog-close").click();
  await page.locator('[data-mode="lesson"]').click();
  await page.locator(".opening-picker").click();
  expect(await rows.count()).toBeLessThan(200);
  await expect(rows.filter({ hasText: /Sicilian|시실리안/ })).toHaveCount(1);
  await expect(rows.filter({ hasText: /^Queen's Gambit\b(?! (Accepted|Declined))/ })).toHaveCount(0); // 첫 두 수뿐인 계열은 빼요
  await page.locator("#opening-search").fill("najdorf");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("시실리안 디펜스");
  await page.locator("#opening-search").fill("루이");
  await expect(rows.first()).toContainText(/레슨 [1-9]\d*개/); // 변형 수가 아니라 고른 색의 레슨 수
  await rows.first().click();
  await expect(page.locator(".opening-picker-name")).toHaveText("루이 로페즈");
  // 레슨 수는 색마다 달라요: 목록 요약("N개 · 완료 …")과 오프닝 버튼이 같은 수를 보여요.
  const meta = page.locator(".opening-picker-meta");
  const summary = page.locator(".lesson-picker-summary");
  const count = async () => (await summary.textContent())!.match(/^(\d+)개/)![1];
  await expect(meta).toContainText(`레슨 ${await count()}개`);
  const white = await meta.textContent();
  await page.locator(".practice-toggles").getByRole("button", { name: "흑" }).click();
  await expect(meta).not.toHaveText(white!);
  await expect(meta).toContainText(`레슨 ${await count()}개`);
  await page.locator(".practice-toggles").getByRole("button", { name: "백" }).click();
  await expect(meta).toHaveText(white!);
  await page.locator(".lesson-picker").click();
  await expect(page.getByRole("option", { name: /^레슨 1 · Closed/ })).toBeVisible(); // "Ruy Lopez: Closed, ..."에서 계열 이름을 뺀 제목
});

test("흑을 고르고 새로고침해도 색 버튼과 보드 방향이 서로 맞아요", async ({ page }) => {
  await page.goto("/");
  const black = page.locator(".practice-toggles").getByRole("button", { name: "흑" });
  const firstRank = page.locator(".rank-labels span").first();
  await black.click();
  await expect(firstRank).toHaveText("1");
  await expect(async () => {
    await page.reload();
    await expect(black).toHaveAttribute("aria-pressed", "true", { timeout: 2000 }); // 색 설정 저장이 끝난 뒤의 새로고침
  }).toPass({ timeout: 15_000 });
  await expect(firstRank).toHaveText("1"); // 버튼이 흑이면 보드도 흑 쪽에서 봐요
  await page.locator(".practice-toggles").getByRole("button", { name: "백" }).click();
  await expect(firstRank).toHaveText("8");
});

test("퍼즐 창에서 주제와 난이도를 골라 시작하고, 버튼은 아이콘이어도 이름으로 찾을 수 있어요", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-dialog="puzzle-dialog"]').click();
  const fork = page.locator(".puzzle-theme", { hasText: "포크" });
  await fork.click();
  await page.locator(".puzzle-pack .mode-toggle").getByRole("button", { name: "쉬움" }).click();
  await expect(fork).toHaveAttribute("aria-pressed", "true");
  await expect(fork.locator(".puzzle-theme-count")).toHaveText(/^0\/[1-9]\d*$/);
  await expect(page.locator('[data-mode="line"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator(".puzzle-pack").getByRole("button", { name: "시작" }).click();
  await expect(page.locator("dialog.puzzle-dialog")).toBeHidden();
  await expect(page.locator(".coach-title")).toHaveText("퍼즐");
  for (const label of ["한 수 무르기", "처음부터", "보드 힌트 보기", "정답 보기"]) await expect(page.getByRole("button", { name: label })).toBeVisible();
  await expect(page.getByRole("button", { name: "기권" })).toBeHidden(); // AI 대국에서만 보여요
  // 힌트는 처음엔 움직일 말의 칸만, 한 번 더 누르면 둘 칸을 화살표로 가리켜요(도착 칸은 칠하지 않아요).
  const hint = page.getByRole("button", { name: "보드 힌트 보기" });
  await hint.click();
  await expect(page.locator(".is-cue-hint.is-cue-source")).toHaveCount(1);
  await expect(page.locator(".is-cue-hint.is-cue-target")).toHaveCount(0);
  await hint.click();
  await expect(page.locator(".is-cue-hint.is-cue-target")).toHaveCount(1);
  await expect(page.locator(".coach-mint-arrow")).toHaveCount(1);
  await expect(page.locator(".is-cue-hint.is-cue-source")).toHaveCount(1);
});

test.describe("휴대폰 폭", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("메뉴는 아이콘 한 줄이고, 게임 리뷰 요약은 접힌 채로 열려요", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".menu-label").first()).toBeHidden();
    const entries = page.locator(".menu-entry");
    expect((await entries.first().boundingBox())!.y).toBe((await entries.last().boundingBox())!.y);
    await entries.nth(1).click();
    await page.locator('.analysis-choice[data-target="pgn-analysis-dialog"]').click();
    await page.locator(".pga-text").fill("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6");
    await page.getByRole("button", { name: "분석 시작" }).click();
    const more = page.locator(".analysis-screen .as-summary-more");
    await expect(more).toBeVisible({ timeout: 60_000 });
    await expect(more.locator("table").first()).toBeHidden();
    await expect(page.getByRole("button", { name: "리뷰 시작" })).toBeVisible();
    await more.locator("summary").click();
    await expect(more.locator("table").first()).toBeVisible();
  });
});
