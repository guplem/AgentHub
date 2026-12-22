import type { Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

const throughTailscale = { "x-forwarded-for": "100.64.0.2" };

const connected = async (page: Page): Promise<void> => {
  await page.locator('.shell__connection[data-connected="true"]').waitFor({ state: "attached" });
};

// Denies the pairing requests that a screen started, or every later screen would show the prompt.
const denyPending = async (page: Page): Promise<void> => {
  // The context's own requests carry no Tailscale header: they come from the computer.
  const request = page.context().request;
  const origin = new URL(page.url()).origin;
  const pending = (await (await request.get(`${origin}/api/remote/pairing`)).json()) as { id: string }[];
  for (const entry of pending)
    await request.post(`${origin}/api/remote/pairing/${entry.id}/deny`, { data: {} });
};

const pairing = async (page: Page): Promise<void> => {
  await page.setExtraHTTPHeaders(throughTailscale);
  await page.reload();
  await page.getByTestId("pairing-code").waitFor();
};

const prompt = async (page: Page): Promise<void> => {
  await connected(page);
  await page.request.post(`${new URL(page.url()).origin}/api/remote/pairing`, {
    headers: throughTailscale,
    data: {},
  });
  await page.getByRole("dialog").getByRole("textbox").waitFor();
};

const devices = async (page: Page): Promise<void> => {
  await connected(page);
  await page.getByRole("listitem").first().waitFor();
};

export const screens: readonly Screen[] = [
  {
    // The page of a phone that is not paired yet, with its code.
    name: "pairing",
    path: "/",
    prepare: pairing,
    after: denyPending,
  },
  {
    // The computer, asked to allow a phone.
    name: "pairing-prompt",
    path: "/",
    prepare: prompt,
    after: denyPending,
  },
  {
    name: "devices",
    path: "/connect/devices",
    prepare: devices,
  },
];
