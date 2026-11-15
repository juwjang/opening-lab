import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173", channel: "chrome" }, // 시스템 Chrome 사용: 브라우저 다운로드 없음
  webServer: { command: "npm run build && vite preview --port 4173 --strictPort", url: "http://127.0.0.1:4173", reuseExistingServer: false, timeout: 120_000 },
});
