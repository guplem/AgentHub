import type { Page } from "@playwright/test";

// A named screen for `bun run capture`. Each area lists its screens in its own file in
// `test/e2e/screens/`, exported as `screens`.
export interface Screen {
  readonly name: string;
  readonly path: string;
  // Brings the page to the state to capture: waits for what the data shows, opens a dialog.
  // Runs after the page and its fonts load.
  readonly prepare?: (page: Page) => Promise<void>;
  // Undoes what `prepare` left in the demo, so the next screens do not show it.
  readonly after?: (page: Page) => Promise<void>;
  // Captures the whole page height instead of one screen.
  readonly fullPage?: boolean;
}
