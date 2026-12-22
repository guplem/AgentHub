import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
import { sitePort } from "./test/e2e/site-port.ts";

// The specs run against `bun run demo`. In a cloud session Chromium is pre-installed; on CI the
// workflow installs it. Never run `playwright install` in a cloud session.
const preinstalled = "/opt/pw-browsers/chromium";
const port = Number(process.env["AGENTHUB_E2E_PORT"] ?? 7499);

export default defineConfig({
  testDir: "test/e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 30_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${String(port)}`,
    trace: "off",
    colorScheme: "light",
    locale: "en-US",
    launchOptions: existsSync(preinstalled) ? { executablePath: preinstalled } : {},
  },
  webServer: [
    {
      command: "bun test/e2e/serve-demo.ts",
      env: { AGENTHUB_DEMO_PORT: String(port), AGENTHUB_DEMO_DELAY_MS: "0" },
      url: `http://127.0.0.1:${String(port)}/api/system/ping`,
      reuseExistingServer: false,
      // SIGTERM lets the demo remove its temporary home; the default is a hard kill.
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
      timeout: 60_000,
    },
    // The public website, before and after the first release (site/serve.ts).
    {
      command: "bun site/serve.ts",
      env: { AGENTHUB_SITE_PORT: String(sitePort) },
      url: `http://127.0.0.1:${String(sitePort)}/AgentHub/`,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
      timeout: 60_000,
    },
  ],
});
