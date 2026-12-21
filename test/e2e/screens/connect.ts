import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const connected = async (page: Page): Promise<void> => {
  await page.locator('.shell__connection[data-connected="true"]').waitFor();
};

// The guided setup at one stage of the scripted Tailscale, and the address once it is ready.
const stage =
  (name: string, phoneDone = false) =>
  async (page: Page): Promise<void> => {
    await connected(page);
    const origin = new URL(page.url()).origin;
    if (phoneDone) await page.evaluate(() => localStorage.setItem("agenthub.remote.phoneDone", "yes"));
    await page.request.post(`${origin}/api/remote/fake`, { data: { stage: name } });
    if (phoneDone) await page.reload();
    await page.locator(name === "ready" && phoneDone ? ".remote-qr" : ".ui-steps").waitFor();
  };

const resetTailscale = async (page: Page): Promise<void> => {
  await page.request.post(`${new URL(page.url()).origin}/api/remote/fake`, { data: { stage: "missing" } });
};

export const screens: readonly Screen[] = [
  { name: "connect-install", path: "/connect", prepare: stage("missing") },
  { name: "connect-sign-in", path: "/connect", prepare: stage("needs_login"), after: resetTailscale },
  { name: "connect-phone", path: "/connect", prepare: stage("ready"), after: resetTailscale },
  {
    name: "connect-ready",
    path: "/connect",
    prepare: stage("ready", true),
    after: resetTailscale,
    fullPage: true,
  },
];
