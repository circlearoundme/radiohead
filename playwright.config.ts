import { defineConfig } from "playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3117",
    // A failing assertion in CI is only actionable with the DOM, the network
    // and the action log alongside it.
    trace: "retain-on-failure",
    channel: "chromium",
    launchOptions: {
      args: process.env.CI ? [] : ["--no-proxy-server"],
    },
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npx next start -p 3117",
        port: 3117,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
