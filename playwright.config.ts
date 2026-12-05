// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  projects: [
    {
      name: "mocked",
      use: {
        ...devices["Desktop Chrome"],
        // Fixtures and the preview server run locally. Fail closed on any
        // unmocked third-party URL, including map iframes and analytics.
        proxy: { server: "http://127.0.0.1:1", bypass: "localhost,127.0.0.1,[::1]" },
      },
      testIgnore: /smoke/,
    },
    {
      name: "smoke",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: "https://sproutroute-production.up.railway.app",
      },
      testMatch: /smoke/,
    },
  ],
  use: {
    baseURL: "http://localhost:4173",
    screenshot: "only-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  webServer: {
    env: { VITE_POSTHOG_KEY: "phc_local_playwright_fixture" },
    command: "cd src/frontend && VITE_API_URL=http://localhost:4173 npm run build && npm run preview -- --port 4173",
    port: 4173,
    reuseExistingServer: true,
    timeout: 120000,
  },
});
