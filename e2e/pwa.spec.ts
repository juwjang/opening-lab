import { expect, test } from "@playwright/test";

test("설치 정보가 있고, 한 번 연 뒤에는 오프라인에서도 열려요", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator(".chess-board")).toBeVisible();

  const manifest = await (await page.request.get(await page.locator('link[rel="manifest"]').getAttribute("href") ?? "")).json();
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);

  // 서비스 워커가 파일을 모두 저장하고 켜질 때까지 기다려요.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  // 처음에는 받지 않는 엔진 파일도 미리 저장돼 있어야 오프라인에서 AI 대국과 복기가 돼요.
  expect(await page.evaluate(async () => Boolean(await caches.match("engine/stockfish-19-lite-single.wasm")))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveTitle(/Opening Lab/);
  await expect(page.locator(".board-square")).toHaveCount(64);
});
