import { defineConfig } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT || 3100);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: {
    baseURL,
    ...(process.env.PLAYWRIGHT_SOFTWARE_GPU === "true"
      ? { launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } }
      : {}),
    ...(process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : {}),
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next dev -p ${port}`,
    url: baseURL,
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === "true",
    env: { NEXT_PUBLIC_DEMO_MODE: "true" },
  },
});
