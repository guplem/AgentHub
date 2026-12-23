import { expect, test } from "@playwright/test";
import { demoPassword, endProfiles } from "./profiles-demo.ts";

test.afterEach(async ({ page, baseURL }) => {
  await page.goto(baseURL ?? "/");
  await endProfiles(page);
});

test("a second person gets an Agent Hub of their own, and the password closes the first one", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.goto("/settings");
  await page.locator('[data-area="profiles"]').click();
  await page.getByRole("button", { name: "Create a profile" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Ana");
  await page.keyboard.press("Enter");
  await page.getByLabel("Your name").fill("ana");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Another profile has this name.")).toBeVisible();
  await page.getByLabel("Your name").fill("Laura");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Password", { exact: true }).fill(demoPassword);
  await page.getByRole("button", { name: "Use this password" }).click();
  await expect(page.getByRole("heading", { name: "The profile of Ana is ready" })).toBeVisible();

  // Ana starts with her own setup, which knows the AI already.
  await page.getByRole("button", { name: "Open the profile of Ana" }).click();
  await expect(page).toHaveURL(/\/setup$/);
  expect(new URL(page.url()).origin).not.toBe(baseURL);
  await expect(page).toHaveTitle("Ana · Agent Hub");
  await page.goto(new URL("/", page.url()).toString());
  await page.goto(new URL("/settings", page.url()).toString());
  await page.getByRole("link", { name: "Change profile: Ana" }).click();

  // Laura needs her password from now on.
  await expect(page.getByRole("heading", { name: "Who are you?" })).toBeVisible();
  await page.getByRole("link", { name: "Laura" }).click();
  await page.getByLabel("Password", { exact: true }).fill("rosa1");
  await page.keyboard.press("Enter");
  await expect(page.getByText("This is not the password. Try again.")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(demoPassword);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  await expect(page).toHaveURL(`${baseURL ?? ""}/`);

  // The menu closes the profile behind her.
  await page.getByRole("link", { name: "Change profile: Laura" }).click();
  await expect(page.getByRole("heading", { name: "Who are you?" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Enter" })).toBeVisible();
});

test("a profile goes away from its own settings", async ({ page, baseURL }) => {
  await page.goto("/");
  const made = await page.request.post("/api/profiles", { data: { name: "Ana", mine: "Laura" } });
  const { port } = (await made.json()) as { port: number };
  await page.goto(`http://127.0.0.1:${String(port)}/settings/profiles`);
  await page.getByRole("button", { name: "Remove this profile" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  // Back in the first one, alone again.
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  expect(new URL(page.url()).origin).toBe(baseURL);
  await page.goto("/settings");
  await expect(page.locator('[data-area="profiles"]')).toContainText("Only you");
});

test("a closed profile leaves nothing in another tab, and no other address leads around the question", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.request.post("/api/profiles", {
    data: { name: "Ana", mine: "Laura", password: demoPassword },
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "My agents" })).toBeVisible();
  const other = await context.newPage();
  // The tray opens this address.
  await other.goto("/enter");
  await expect(other.getByLabel("Password", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "My agents" })).toBeHidden();
  await other.goto("/");
  await expect(other.getByRole("button", { name: "Enter" })).toBeVisible();
  await other.close();
});

test("the person who chooses a password stays in, also when the answer is slow", async ({ page }) => {
  await page.goto("/");
  await page.request.post("/api/profiles", { data: { name: "Ana", mine: "Laura" } });
  await page.goto("/settings/profiles");
  let refused = false;
  page.on("response", (response) => {
    if (response.url().includes("/api/profiles") && response.status() === 401) refused = true;
  });
  await page.route("**/api/profiles/current/password", async (route) => {
    const answer = await route.fetch();
    // The page hears that it was closed before it gets its new way in.
    await expect.poll(() => refused).toBe(true);
    await route.fulfill({ response: answer });
  });
  await page.getByRole("switch", { name: "Password" }).click();
  await page.getByLabel("Password", { exact: true }).last().fill(demoPassword);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Change password" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter" })).toBeHidden();
});
