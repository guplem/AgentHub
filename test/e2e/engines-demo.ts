// Sets a fake engine's scripted state through the demo-only route, for the engine specs and captures.
import type { Page } from "@playwright/test";

export interface FakeState {
  readonly installed: boolean;
  readonly loggedIn: boolean;
  readonly installFails?: boolean;
}

export async function setEngine(page: Page, engine: string, state: FakeState): Promise<void> {
  // From the page address: the capture script sets no base address.
  const address = new URL(`/api/engines/${engine}/fake-reset`, page.url()).toString();
  const response = await page.request.post(address, { data: state });
  if (!response.ok()) throw new Error(`fake-reset of ${engine} answered ${String(response.status())}`);
}

export const ready: FakeState = { installed: true, loggedIn: true };

// The cards come in this order: Claude, ChatGPT, Antigravity, Pi.
export const cardIndex = { "claude-code": 0, codex: 1, antigravity: 2, pi: 3 } as const;

export async function pickEngine(page: Page, engine: keyof typeof cardIndex): Promise<void> {
  await page.locator(".engine-card").nth(cardIndex[engine]).click();
}
