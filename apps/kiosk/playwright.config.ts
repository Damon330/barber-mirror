import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  workers: 1,
  expect: { timeout: 15000 },
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:8000",
    channel: "chrome",
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    viewport: { width: 1440, height: 900 },
  },
});
