import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const connected = async (page: Page): Promise<void> => {
  await page.locator('.shell__connection[data-connected="true"]').waitFor({ state: "attached" });
};

// The guided setup at one stage of the scripted Tailscale, and the address once it is ready.
const stage =
  (name: string) =>
  async (page: Page): Promise<void> => {
    await connected(page);
    await page.request.post(`${new URL(page.url()).origin}/api/remote/fake`, { data: { stage: name } });
    await page.locator(name === "ready" ? ".remote-qr" : ".ui-steps").waitFor();
  };

const resetTailscale = async (page: Page): Promise<void> => {
  await page.request.post(`${new URL(page.url()).origin}/api/remote/fake`, { data: { stage: "missing" } });
};

// The page while the computer cannot be reached: the event socket is refused.
const unreachable = async (page: Page): Promise<void> => {
  await page.routeWebSocket("**/api/events", (socket) => {
    void socket.close();
  });
  await page.reload();
  await page.locator(".shell__unreachable").waitFor({ timeout: 15_000 });
};

export const screens: readonly Screen[] = [
  { name: "unreachable", path: "/", prepare: unreachable },
  { name: "connect-install", path: "/connect", prepare: stage("missing") },
  { name: "connect-sign-in", path: "/connect", prepare: stage("needs_login"), after: resetTailscale },
  { name: "connect-failed", path: "/connect", prepare: stage("refused"), after: resetTailscale },
  {
    name: "connect-not-found",
    path: "/connect",
    prepare: async (page: Page): Promise<void> => {
      await stage("missing")(page);
      await page.locator(".remote-actions button").click();
      await page.locator(".remote-look").waitFor();
    },
  },
  { name: "connect-ready", path: "/connect", prepare: stage("ready"), after: resetTailscale },
];
