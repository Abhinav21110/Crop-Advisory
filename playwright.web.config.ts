import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/web",
  outputDir: "test-results-web",
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure" },
  projects: [
    {
      name: "small-phone",
      use: {
        viewport: { width: 320, height: 850 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "phone",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 } } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: process.env.CI
      ? "npm run start --workspace @crop-advisory/web -- --hostname 127.0.0.1 --port 3000"
      : "npm run dev:web",
    url: "http://127.0.0.1:3000/api/health",
    reuseExistingServer: !process.env.CI,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
