import { expect, test } from "@playwright/test";

const path = "/settings/backups";

// First, while Invoices has never been copied.
// A copy asks the disk to keep each file before it counts, and the disk of a CI runner can stall.
const slowDisk = { timeout: 20_000 };

test("Back goes one step in a restore, and the steps name the agent and the copy", async ({ page }) => {
  await page.goto(path);
  await page.locator('[data-area="restore"]').click();
  await page.getByRole("button", { name: "Backup disk" }).click();
  await expect(page.getByText("Invoices has no copy here. Its copies are turned off.")).toBeVisible();
  await page.getByRole("button", { name: "Home recipes" }).click();
  const title = page.locator(".ui-steps__title");
  await expect(title).toHaveText("Which copy of Home recipes?");
  // Today's daily copy holds the same as the newest one.
  await expect(page.getByRole("button", { name: /today/i })).toHaveCount(0);
  await page.getByRole("button", { name: /yesterday/i }).click();
  await expect(title).toHaveText("Where should Home recipes go?");
  await expect(page.getByText("Copy: yesterday", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(title).toHaveText("Which copy of Home recipes?");
  await page.goForward();
  await expect(title).toHaveText("Where should Home recipes go?");
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(title).toHaveText("Which copy of Home recipes?");
  await page.goBack();
  await expect(title).toHaveText("Which agent?");
  await page.goBack();
  await expect(title).toHaveText("Where is the backup?");
  await page.goBack();
  await expect(page).toHaveURL(path);
});

test("settings name the agent that is not copied, and lead to the backups", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.locator('[data-area="backups"]')).toContainText("Invoices is not copied");
  await expect(page.getByText("All safe")).toHaveCount(0);
  await page.locator('[data-area="backups"]').click();
  await expect(page).toHaveURL(path);
  await expect(page.getByText("Backup disk", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("switch", { name: "Invoices" })).toHaveAttribute("aria-checked", "false");
});

test("the person switches one agent on and off", async ({ page }) => {
  await page.goto(path);
  const invoices = page.getByRole("switch", { name: "Invoices" });
  await invoices.click();
  await expect(invoices).toHaveAttribute("aria-checked", "true");
  // The top card tells the time once, and the line of the agent then has nothing more to say.
  await expect(page.getByText("All your agents are safe")).toBeVisible();
  await expect(page.getByText("Last copy: just now")).toHaveCount(1);
  await invoices.click();
  await expect(invoices).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(invoices).toHaveAttribute("aria-checked", "false");
});

test("one press copies the agent that was left out, and only then all are safe", async ({ page }) => {
  await page.goto(path);
  await page.getByRole("button", { name: "Copy Invoices too" }).click();
  await expect(page.getByText("All your agents are safe")).toBeVisible();
  const invoices = page.getByRole("switch", { name: "Invoices" });
  await expect(invoices).toHaveAttribute("aria-checked", "true");
  await invoices.click();
  await expect(page.getByText("All but Invoices are safe")).toBeVisible();
});

test("a full disk says what to do at the top, with the buttons for it", async ({ page }) => {
  await page.goto(path);
  await page.request.post("/api/backups/demo", { data: { scene: "full" } });
  try {
    const card = page.locator(".backups-state");
    await expect(card).toContainText("There is no space left on Backup disk");
    // Once, in the top card, and not again beside the place.
    await expect(page.getByRole("button", { name: "I freed some space" })).toHaveCount(1);
    await card.getByRole("button", { name: "I freed some space" }).click();
    await expect(card.getByText("There is still not enough space.", { exact: false })).toBeVisible();
    await card.getByRole("button", { name: "Choose another place" }).click();
    await expect(page.getByRole("dialog").getByText("Where should the copy go?")).toBeVisible();
  } finally {
    await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  }
});

test("the person adds a second place on the same disk, and takes it away", async ({ page }) => {
  await page.goto(path);
  await page.getByRole("button", { name: "Add a place" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Open Pictures" }).click();
  await expect(dialog.getByRole("navigation", { name: "Current folder" })).toContainText("Pictures");
  await dialog.getByRole("button", { name: "Choose this folder" }).click();
  const place = page.getByRole("listitem").filter({ hasText: "Pictures" });
  await expect(place).toContainText("Up to date", slowDisk);
  await place.getByRole("button", { name: "Remove Pictures" }).click();
  await dialog.getByRole("button", { name: "Stop copying" }).click();
  await expect(place).toHaveCount(0);
});

test("a folder says what protects it before it becomes an agent, and the agent says it after", async ({
  page,
}) => {
  await page.goto("/agents/add");
  await page.getByRole("button", { name: "Open Documents" }).click();
  await page.getByRole("button", { name: "Open School" }).click();
  await expect(page.getByText("Agent Hub will copy this agent to Backup disk.")).toBeVisible(slowDisk);
  await page.getByRole("button", { name: "Home", exact: true }).click();
  for (const name of ["Google Drive", "Agents", "Trip planner"])
    await page.getByRole("button", { name: `Open ${name}`, exact: true }).click();
  await expect(page.getByText("Google Drive already keeps this folder online.")).toBeVisible();
  await page.getByRole("button", { name: "Add this folder" }).click();
  await expect(page).toHaveURL(/\/agents\/[0-9a-f-]{36}/);
  const id = /\/agents\/([^/]+)/.exec(page.url())?.[1] ?? "";

  await page.goto(path);
  const row = page.getByRole("listitem").filter({ hasText: "Trip planner" });
  await expect(row).toContainText("Google Drive keeps it online");
  await expect(page.getByText("just now")).toHaveCount(1);
  await expect(page.locator(".backups-place", { hasText: "This computer" })).toContainText(
    "Daily copies of the agents that another program keeps online",
  );
  // Leaves the demo as it was.
  expect((await page.request.delete(`/api/agents/${id}`)).ok()).toBe(true);
});

test("the person restores an agent from an earlier day as a new one", async ({ page }) => {
  await page.goto(`${path}/restore`);
  await page.getByRole("button", { name: "Backup disk" }).click();
  await page.getByRole("button", { name: "Home recipes" }).click();
  await page.getByRole("button", { name: /yesterday/i }).click();
  await page.getByRole("button", { name: "As a new agent" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Home recipes is back")).toBeVisible();
  const open = page.getByRole("link", { name: "Open Home recipes" });
  const id = (await open.getAttribute("href"))?.split("/").at(-1) ?? "";
  // Leaves the demo as it was.
  await page.getByRole("button", { name: "Restore another agent" }).click();
  await expect(page.locator(".ui-steps__title", { hasText: "Where is the backup?" })).toBeVisible();
  expect((await page.request.delete(`/api/agents/${id}`)).ok()).toBe(true);
});

test("the person restores over an agent after a clear question, and sees the safety copy", async ({
  page,
}) => {
  await page.goto(`${path}/restore`);
  await page.getByRole("button", { name: "Backup disk" }).click();
  await page.getByRole("button", { name: "Knot bracelets" }).click();
  await page.getByRole("button", { name: "The newest copy" }).click();
  await page.getByRole("button", { name: "In place of Knot bracelets" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore it" }).click();
  await expect(page.getByText("Knot bracelets is back")).toBeVisible();
  await expect(page.getByText(/\(before \d{4}-\d\d-\d\d\)$/).first()).toBeVisible();
  await page.getByRole("button", { name: "Restore another agent" }).click();
  await expect(page.locator(".ui-steps__title", { hasText: "Where is the backup?" })).toBeVisible();
});

test("the person connects GitHub with a code, sees the agents there, and takes it away", async ({ page }) => {
  const answer = async (login: string): Promise<void> => {
    expect((await page.request.post("/api/backups/github/fake", { data: { login } })).ok()).toBe(true);
  };
  await answer("waiting");
  await page.goto(path);
  await page.getByText("Do you want a copy on GitHub?").click();
  await page.getByRole("button", { name: "I do not have one" }).click();
  await expect(page.getByRole("link", { name: "Open GitHub to make an account" })).toHaveAttribute(
    "href",
    "https://github.com/signup",
  );
  await page.getByRole("button", { name: "I have my account now" }).click();
  await expect(page.getByText("WDJB-MJHT")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open GitHub", exact: true })).toHaveAttribute(
    "href",
    "https://github.com/login/device",
  );
  await answer("approved");
  const place = page.getByRole("listitem").filter({ hasText: "ana/agent-hub-backup" });
  await expect(place).toContainText("Up to date");
  await expect(page.getByText("Do you want a copy on GitHub?")).toHaveCount(0);

  await page.goto(`${path}/restore`);
  await page.getByRole("button", { name: "GitHub" }).click();
  await expect(page.getByRole("button", { name: "Class helper" })).toBeVisible();

  await page.goto(path);
  await place.getByRole("button", { name: "Remove GitHub" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Stop copying" }).click();
  await expect(place).toHaveCount(0);
  await expect(page.getByText("Do you want a copy on GitHub?")).toBeVisible();
  await answer("waiting");
});

test("with no place yet, one card asks for it, and an old backup stays in reach", async ({ page }) => {
  await page.goto(path);
  await page.request.post("/api/backups/demo", { data: { scene: "empty" } });
  try {
    await expect(page.getByText("Your agents have no backup yet")).toBeVisible();
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(page.locator('[data-area="restore"]')).toBeVisible();
    await page.getByText("Or keep the copy on GitHub").click();
    const start = page.getByRole("button", { name: "I have a GitHub account" });
    await start.click();
    await page.getByRole("button", { name: "Cancel" }).click();
    // A cancel leaves the person where they were, with the line still open.
    await expect(start).toBeFocused();
    await page.getByRole("button", { name: "Choose a place" }).click();
    await expect(page.getByRole("dialog").getByText("Where should the copy go?")).toBeVisible();
  } finally {
    await page.request.post("/api/backups/demo", { data: { scene: "real" } });
  }
});
