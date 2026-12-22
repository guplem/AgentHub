// Sets a fake engine's scripted state through the demo-only route, for the engine specs and captures.
import type { Page } from "@playwright/test";

export interface FakeState {
  readonly installed: boolean;
  readonly loggedIn: boolean;
  readonly installFails?: boolean;
  // The install stays at 50 percent.
  readonly installWaits?: boolean;
}

export async function setEngine(page: Page, engine: string, state: FakeState): Promise<void> {
  // From the page address: the capture script sets no base address.
  const address = new URL(`/api/engines/${engine}/fake-reset`, page.url()).toString();
  const response = await page.request.post(address, { data: state });
  if (!response.ok()) throw new Error(`fake-reset of ${engine} answered ${String(response.status())}`);
}

export const ready: FakeState = { installed: true, loggedIn: true };

export async function pickEngine(
  page: Page,
  engine: "claude-code" | "codex" | "antigravity" | "pi",
): Promise<void> {
  const row = page.locator(`.engine-card[data-engine="${engine}"]`);
  // In the setup, Pi waits behind "More options".
  await page.locator(".engine-card").first().waitFor();
  if (!(await row.isVisible())) await page.locator(".ui-disclosure__line").last().click();
  await row.click();
}
