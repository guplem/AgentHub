import { expect, test } from "@playwright/test";

test("the kit page shows every group of components", async ({ page }) => {
  await page.goto("/kit");
  for (const name of ["Buttons", "Cards", "Tabs", "Fields", "Switches", "Dialog", "Progress", "Agents"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
});

test("the dialog opens, and Escape closes it", async ({ page }) => {
  await page.goto("/kit");
  await page.getByRole("button", { name: "Open the dialog" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("an error message stays until it is closed", async ({ page }) => {
  await page.goto("/kit");
  await page.getByRole("button", { name: "Show error" }).click();
  const toast = page.locator(".ui-toast--error");
  await expect(toast).toBeVisible();
  await toast.getByRole("button").click();
  await expect(toast).toBeHidden();
});

test("an error shown from an open dialog can be read and closed", async ({ page }) => {
  await page.goto("/kit");
  await page.getByRole("button", { name: "Open the dialog" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  const toast = page.getByRole("alert");
  await expect(toast).toBeVisible();
  await toast.getByRole("button").click();
  await expect(toast).toBeHidden();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("on a phone, a message covers neither the tab bar nor the box to write", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto("/kit");
  await page.getByRole("button", { name: "Show error" }).click();
  const toast = page.locator(".ui-toast--error");
  const bottom = async (): Promise<number> => {
    const box = await toast.boundingBox();
    return box === null ? Infinity : box.y + box.height;
  };
  const tabs = await page.getByRole("navigation").boundingBox();
  // It slides in from below.
  await expect.poll(bottom).toBeLessThanOrEqual(tabs?.y ?? 0);
  // In a chat, the place of the messages is above the box to write.
  await page.goto("/");
  await page.getByRole("button", { name: /^(New messages )?Knot bracelets/ }).click();
  await page.getByRole("button", { name: "New chat" }).click();
  const box = await page.getByRole("textbox", { name: "Write to your agent" }).boundingBox();
  const room = await page
    .locator(".ui-toasts")
    .evaluate((element) => Number.parseFloat(getComputedStyle(element).bottom));
  expect(844 - room).toBeLessThanOrEqual(box?.y ?? 0);
  await page.close();
});

test("a list works with the keyboard, and closes with no change", async ({ page }) => {
  await page.goto("/kit");
  const list = page.getByRole("combobox", { name: "Day of the week" });
  const options = page.getByRole("listbox", { name: "Day of the week" });
  await list.focus();
  await page.keyboard.press("ArrowDown");
  await expect(options).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();
  await expect(list).toHaveText("Monday");
  await page.keyboard.press("w");
  await expect(list).toHaveAttribute(
    "aria-activedescendant",
    (await page.getByRole("option", { name: "Wednesday" }).getAttribute("id")) ?? "",
  );
  await page.keyboard.press("Enter");
  await expect(options).toBeHidden();
  await expect(list).toHaveText("Wednesday");
  await expect(list).toBeFocused();
  // The chosen one is marked for a screen reader, and a press beside the list closes it.
  await list.click();
  await expect(page.getByRole("option", { selected: true })).toHaveText("Wednesday");
  await page.getByRole("heading", { name: "Switches" }).click();
  await expect(options).toBeHidden();
  await list.click();
  await page.keyboard.press("Tab");
  await expect(options).toBeHidden();
});

test("the marked option of a list stays in sight in a low window", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 180 });
  await page.goto("/kit");
  await page.getByRole("combobox", { name: "Day of the week" }).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await expect(page.getByRole("option", { name: "Wednesday" })).toBeInViewport({ ratio: 0.9 });
});
