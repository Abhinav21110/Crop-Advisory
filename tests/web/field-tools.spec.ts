import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function addField(page: Page, name: string) {
  await page.getByLabel("Field name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await addField(page, "North");
});

test("follow-up filters count open tasks per field and reset without losing work", async ({
  page,
}) => {
  async function plan(title: string, date: string) {
    await page.locator(".daily-create summary").click();
    await page.getByLabel("Follow-up title", { exact: true }).fill(title);
    await page.getByLabel("Follow-up date", { exact: true }).fill(date);
    await page.getByRole("button", { name: "Save follow-up" }).click();
    await expect(
      page.locator(".daily-task").filter({ hasText: title }),
    ).toBeVisible();
  }
  await plan("Review soil", "2020-01-01");
  await page.locator(".field-create summary").click();
  await addField(page, "South");
  await plan("Check leaves", "2099-12-31");
  const due = page.getByRole("combobox", { name: "Due date" });
  await expect(due).toContainText("All dates (2)");
  await due.selectOption("overdue");
  await expect(page.locator(".daily-task")).toHaveText([/Review soil/]);
  await page
    .getByRole("combobox", { name: "Show follow-ups for" })
    .selectOption("selected");
  await expect(due).toContainText("Overdue (0)");
  await expect(page.locator(".daily-task")).toHaveCount(0);
  await page.getByRole("button", { name: "Show all follow-ups" }).click();
  await expect(page.locator(".daily-task")).toHaveCount(2);
  await due.selectOption("upcoming");
  await expect(page.locator(".daily-task")).toHaveText([/Check leaves/]);
  await page.getByRole("button", { name: "Reschedule" }).click();
  await expect(due).toBeDisabled();
  await page.getByRole("button", { name: "Keep follow-up" }).click();
  await page.getByRole("button", { name: "Switch language to Hindi" }).click();
  await expect(
    page.getByRole("combobox", { name: "काम की तारीख" }),
  ).toHaveValue("upcoming");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.reload();
  await expect(page.locator(".daily-task")).toHaveCount(2);
});

test("device coordinates need review and only saved coordinates survive reload", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 18.520123, longitude: 73.851234 });
  await context.route("**/api/fields/*/weather", (route) =>
    route.fulfill({ status: 503, json: { error: "weather_unavailable" } }),
  );
  await page.getByText("Field location", { exact: true }).click();
  const locate = page.getByRole("button", { name: "Use current location" });
  const lat = page.getByLabel("Latitude (optional)");
  const lon = page.getByLabel("Longitude (optional)");
  const save = page.getByRole("button", { name: "Save location" });
  await expect(lat).toHaveValue("");
  await locate.click();
  await expect(lat).toHaveValue("18.52012");
  await expect(lon).toHaveValue("73.85123");
  const fields = await (await page.request.get("/api/fields")).json();
  expect(fields.items[0].latitude).toBeNull();
  await page.getByRole("button", { name: "Discard location changes" }).click();
  await expect(lat).toHaveValue("");
  await expect(save).toBeDisabled();
  await locate.click();
  await save.click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.reload();
  await page.getByText("Field location", { exact: true }).click();
  await expect(lat).toHaveValue("18.52012");
  await expect(lon).toHaveValue("73.85123");
});

test("denied geolocation leaves manual entry available", async ({
  page,
  context,
}) => {
  await context.grantPermissions([]);
  await page.getByText("Field location", { exact: true }).click();
  await page.getByRole("button", { name: "Use current location" }).click();
  await expect(page.getByText(/Location permission was denied/)).toBeVisible();
  await page.getByLabel("Latitude (optional)").fill("20");
  const save = page.getByRole("button", { name: "Save location" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Longitude (optional)").fill("72");
  await expect(save).toBeEnabled();
  const zone = page.getByLabel("Time zone", { exact: true });
  await zone.fill("Invalid/Zone");
  await expect(zone).toHaveAttribute("aria-invalid", "true");
  await expect(save).toBeDisabled();
  await zone.fill("Asia/Kolkata");
  await expect(save).toBeEnabled();
});

test("journal search keeps unfinished concern drafts and downloads only matching observations", async ({
  page,
}) => {
  for (const note of ["Broad leaves", "Soil still damp"]) {
    await page.getByLabel("What did you notice?", { exact: true }).fill(note);
    await page
      .getByRole("button", { name: "Save observation", exact: true })
      .click();
    await expect(page.locator(".timeline")).toContainText(note);
  }
  const soil = page
    .locator(".timeline li")
    .filter({ hasText: "Soil still damp" });
  await soil.locator("summary").click();
  const draft = soil.getByLabel("Concern from this visit");
  await draft.fill("Unfinished draft");
  const search = page.getByRole("searchbox", { name: "Search journal" });
  await search.fill("BROAD");
  await expect(soil).toBeHidden();
  const download = page.waitForEvent("download");
  const button = page.getByRole("button", { name: "Export CSV" });
  await button.click();
  const file = await download;
  const csv = await readFile(await file.path(), "utf-8");
  expect(csv).toContain("Broad leaves");
  expect(csv).toContain("North");
  expect(csv).not.toContain("Soil still damp");
  expect(csv).not.toContain("Unfinished draft");
  await page.getByLabel("To date", { exact: true }).fill("2000-01-01");
  await expect(button).toBeDisabled();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(draft).toBeVisible();
  await expect(draft).toHaveValue("Unfinished draft");
});

test("a draft blocks season changes until cleared", async ({ page }) => {
  const note = page.getByLabel("What did you notice?", { exact: true });
  await note.fill("A visit in progress");
  await page.getByLabel("Crop", { exact: true }).fill("Wheat");
  const start = page.getByRole("button", { name: "Start season", exact: true });
  await expect(start).toBeDisabled();
  await note.clear();
  await start.click();
  await expect(page.getByLabel("Choose season")).toHaveValue(/.+/);
  await note.fill("Keep my note");
  await page.locator(".season-close summary").click();
  const close = page.getByRole("button", { name: "Close season", exact: true });
  await expect(close).toBeDisabled();
  await expect(note).toHaveValue("Keep my note");
  await note.clear();
  await expect(close).toBeEnabled();
});
