import { expect, test } from "@playwright/test";

async function tabTo(
  page: import("@playwright/test").Page,
  target: import("@playwright/test").Locator,
) {
  for (let i = 0; i < 50; i++) {
    if (await target.evaluate((element) => element === document.activeElement))
      return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Keyboard traversal did not reach the expected control");
}

test("guest can create a field and save an observation with the keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content", exact: true });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("outline-style", "solid");
  const guest = page.getByRole("button", {
    name: "Continue as guest",
    exact: true,
  });
  await tabTo(page, guest);
  await expect(guest).toBeFocused();
  await expect(guest).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");

  const field = page.getByLabel("Field name", { exact: true });
  await expect(field).toBeVisible();
  await tabTo(page, field);
  await field.fill("Keyboard field");
  const addField = page.getByRole("button", { name: "Add field", exact: true });
  await tabTo(page, addField);
  await page.keyboard.press("Enter");

  const note = page.getByLabel("What did you notice?", { exact: true });
  await expect(note).toBeVisible();
  await tabTo(page, note);
  await note.fill("Keyboard saved note");
  const save = page.getByRole("button", {
    name: "Save observation",
    exact: true,
  });
  await tabTo(page, save);
  await expect(save).toBeFocused();
  await expect(save).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.locator(".timeline")).toContainText("Keyboard saved note");
  await page.reload();
  await expect(page.locator(".timeline")).toContainText("Keyboard saved note");
});
