import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const baseURL = process.env.MANALO_TEST_URL || "http://127.0.0.1:3000";
const systemChrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 55000,
  expect: { timeout: 7000 },
  workers: 2,
  use: {
    baseURL, viewport: { width: 1440, height: 900 }, trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.MANALO_CHROMIUM || (existsSync(systemChrome) ? systemChrome : undefined) },
  },
  webServer: process.env.MANALO_TEST_URL ? undefined : {
    command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 75000,
  },
});
