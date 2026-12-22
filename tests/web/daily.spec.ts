import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { openSyncActions } from "./sync-disclosure";
const headers = { Origin: "http://127.0.0.1:3000" };
async function guest(page: Page) {
  await page.goto("/account");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page.getByLabel("Field name", { exact: true }).fill("Daily plot");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.waitForFunction(
    () => !!navigator.serviceWorker.controller,
    undefined,
    { timeout: 20000 },
  );
}
async function startSeason(page: Page) {
  await page.getByLabel("Crop", { exact: true }).fill("Wheat");
  await page.getByLabel("Sowing date", { exact: true }).fill("2026-11-01");
  await page.getByRole("button", { name: "Start season", exact: true }).click();
  await expect(page.getByLabel("Choose season", { exact: true })).toHaveValue(
    /.+/,
  );
  await expect(page.locator("#today-title")).toHaveCount(1);
  await expect(page.locator(".daily-create")).toHaveCount(1);
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
}
test("daily workflow: offline visit, concern, check-up, resolution and closed history", async ({
  page,
  context,
}) => {
  await guest(page);
  await startSeason(page);
  await context.setOffline(true);
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Offline visit retained in this season");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(
    "Offline visit retained",
  );
  await page.reload();
  await expect(page.locator(".timeline")).toContainText(
    "Offline visit retained",
  );
  await page.locator(".timeline summary").first().click();
  await page
    .getByLabel("Concern from this visit", { exact: true })
    .fill("Yellow lower leaves");
  await page
    .getByRole("button", { name: "Save and link concern", exact: true })
    .click();
  await expect(page.locator(".concern-timeline")).toContainText(
    "Offline visit retained",
  );
  await page.reload();
  await expect(page.locator(".concern-timeline")).toContainText(
    "Offline visit retained",
  );
  await context.setOffline(false);
  await openSyncActions(page);
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.locator(".daily-create summary").click();
  await page
    .getByLabel("Follow-up title", { exact: true })
    .fill("Revisit the same leaves");
  await page.getByLabel("Follow-up date", { exact: true }).fill("2026-12-22");
  const concern = (await (await page.request.get("/api/concerns")).json())
    .items[0];
  await page
    .getByLabel("Choose a concern (optional)", { exact: true })
    .selectOption(concern.id);
  await page
    .getByRole("button", { name: "Save follow-up", exact: true })
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("radio", { name: "Better", exact: true }).check();
  await page
    .getByLabel("Check-up note (optional)", { exact: true })
    .fill("Fresh leaves look greener");
  await page
    .getByRole("button", { name: "Save check-up", exact: true })
    .click();
  await expect(page.locator(".concern-timeline")).toContainText(
    "Fresh leaves look greener",
  );
  await page.reload();
  await expect(page.locator(".concern-timeline")).toContainText(
    "Fresh leaves look greener",
  );
  await context.setOffline(false);
  await openSyncActions(page);
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await expect(page.locator(".concern-timeline")).toContainText(
    "Fresh leaves look greener",
  );
  await page
    .getByLabel("Concern status", { exact: true })
    .selectOption("resolved");
  await page.getByRole("button", { name: "Save status", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.locator(".season-close summary").click();
  await page
    .getByLabel("Season reflection (optional)", { exact: true })
    .fill("Kept weekly visits");
  await page
    .getByLabel("Harvest yield (kg, optional)", { exact: true })
    .fill("420");
  await page.getByRole("button", { name: "Close season", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.reload();
  await expect(page.getByText(/Read-only season history/)).toBeVisible();
  await expect(page.locator(".season-workflow")).toContainText("420");
  await expect(page.locator(".timeline")).toContainText(
    "Offline visit retained",
  );
  await expect(page.locator(".concern-timeline")).toContainText(
    "Fresh leaves look greener",
  );
  await expect(
    page.getByRole("button", { name: "Save observation", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByLabel("Concern status", { exact: true }),
  ).toBeDisabled();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("home guest can set a season, track a concern and schedule a follow-up", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page.getByLabel("Field name", { exact: true }).fill("Home workflow plot");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await page.getByLabel("Crop", { exact: true }).fill("Wheat");
  await page.getByLabel("Sowing date", { exact: true }).fill("2026-11-01");
  await page.getByRole("button", { name: "Start season", exact: true }).click();
  await expect(page.locator(".season-workflow")).toContainText("Wheat");
  await expect(page.locator(".season-workflow")).toContainText("2026-11-01");

  await page.getByLabel("What did you notice?", { exact: true }).fill("Yellow leaves on lower plants");
  await page.getByRole("button", { name: "Save observation", exact: true }).click();
  const visit = page.locator(".timeline li").filter({ hasText: "Yellow leaves on lower plants" });
  await expect(visit).toBeVisible();
  await visit.locator("summary").click();
  await page.getByLabel("Concern from this visit", { exact: true }).fill("Yellow lower leaves");
  await page.getByRole("button", { name: "Save and link concern", exact: true }).click();
  await expect(page.locator(".concern-timeline")).toContainText("Yellow lower leaves");

  await page.locator(".daily-create summary").click();
  await page.getByLabel("Follow-up title", { exact: true }).fill("Inspect yellow leaves");
  await page.getByLabel("Follow-up date", { exact: true }).fill("2026-12-29");
  await page.getByRole("button", { name: "Save follow-up", exact: true }).click();
  await expect(page.locator(".daily-task")).toContainText("Inspect yellow leaves");
  await page.reload();
  await expect(page.locator(".season-workflow")).toContainText("2026-11-01");
  await expect(page.locator(".concern-timeline")).toContainText("Yellow lower leaves");
  await expect(page.locator(".daily-task")).toContainText("Inspect yellow leaves");
});
test("photo-only offline save retains pixels after reload and retries an interrupted upload", async ({
  page,
  context,
  browser,
}, info) => {
  test.skip(
    !["phone", "desktop"].includes(info.project.name),
    "Photo upload independent of every viewport",
  );
  test.setTimeout(65000);
  await guest(page);
  await startSeason(page);
  const bytes = await sharp({
    create: { width: 2400, height: 1200, channels: 3, background: "#68934e" },
  })
    .jpeg()
    .withExif({ IFD0: { Artist: "Private original author" } })
    .toBuffer();
  await context.setOffline(true);
  await page
    .getByLabel("Choose from gallery", { exact: true })
    .setInputFiles({ name: "leaf.jpg", mimeType: "image/jpeg", buffer: bytes });
  await expect(
    page.getByRole("img", { name: "Selected observation photo", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline img")).toBeVisible();
  await page.reload();
  await expect(page.locator(".timeline img")).toBeVisible();
  await context.route("**/api/media/*/upload", (route) =>
    route.abort("failed"),
  );
  await context.setOffline(false);
  await openSyncActions(page);
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Retry upload", exact: true }),
  ).toBeVisible();
  await context.unroute("**/api/media/*/upload");
  await page.getByRole("button", { name: "Retry upload", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 25000,
  });
  await expect(page.locator(".timeline")).toContainText("Photo synced.");
  const observations = (
    await (await page.request.get("/api/observations")).json()
  ).items;
  expect(observations).toHaveLength(1);
  expect(observations[0].note).toBeNull();
  expect(observations[0].photoPending).toBe(false);
  const owner = (await (await page.request.get("/api/auth/principal")).json())
    .principal.ownerId;
  const response = await page.request.get("/api/sync/pull?limit=200", {
    headers: { "X-CropCare-Owner": owner },
  });
  const changes = (await response.json()).changes;
  const asset = changes.find(
    (c: {
      entity: string;
      record: { observationId: string; status: string };
    }) =>
      c.entity === "mediaAsset" &&
      c.record.observationId === observations[0].id &&
      c.record.status === "ready",
  ).record;
  const image = await page.request.get(`/api/media/${asset.id}`);
  const meta = await sharp(await image.body()).metadata();
  expect(meta.exif).toBeUndefined();
  expect(meta.width).toBeLessThanOrEqual(1600);
  const fresh = await browser.newContext({
    storageState: await context.storageState(),
    baseURL: "http://127.0.0.1:3000",
  });
  try {
    const other = await fresh.newPage();
    await other.goto("/account");
    await expect(other.locator(".timeline img")).toBeVisible({
      timeout: 20000,
    });
  } finally {
    await fresh.close();
  }
});
test("field separation, archive restore, recurrence and both-language keyboard layout", async ({
  page,
}, info) => {
  await guest(page);
  await startSeason(page);
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Unsaved draft");
  await expect(
    page.getByLabel("Choose season", { exact: true }),
  ).toBeDisabled();
  await page.getByLabel("What did you notice?", { exact: true }).fill("");
  await expect(page.getByLabel("Choose season", { exact: true })).toBeEnabled();
  await page.locator(".daily-create summary").click();
  await page
    .getByLabel("Follow-up title", { exact: true })
    .fill("Repeated check");
  await page.getByLabel("Follow-up date", { exact: true }).fill("2026-12-22");
  await page.getByLabel("Repeat every (days)", { exact: true }).fill("7");
  await page
    .getByRole("button", { name: "Save follow-up", exact: true })
    .click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Save check-up", exact: true })
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  const tasks = (await (await page.request.get("/api/tasks")).json()).items;
  expect(
    tasks.filter((t: { completedAt: string | null }) => !t.completedAt),
  ).toHaveLength(1);
  await expect(page.locator(".daily-task")).toContainText("2026-12-29");
  await page.getByRole("button", { name: "Tomorrow", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  await page
    .getByLabel("New follow-up date", { exact: true })
    .fill("2026-12-31");
  await page
    .getByRole("button", { name: "Save new date", exact: true })
    .click();
  await expect(page.locator(".daily-task")).toContainText("2026-12-31");
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Cancel follow-up", exact: true })
    .click();
  await expect(page.locator(".daily-task")).toHaveCount(0);
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("First field only");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await page.locator(".field-create summary").click();
  await page.getByLabel("Field name", { exact: true }).fill("Second field");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.locator(".timeline")).toHaveCount(0);
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Second field only");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).not.toContainText("First field only");
  await page
    .locator(".season-workflow details")
    .last()
    .locator("summary")
    .click();
  await page
    .getByRole("button", { name: "Archive field", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Save observation", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Restore field", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Save observation", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Switch language to Hindi", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Switch language to English", exact: true })
    .click();
  const controls = await page
    .locator(
      "button,input:not([type=checkbox]):not([type=radio]),select,summary",
    )
    .evaluateAll((elements) =>
      elements
        .filter((e) => e.getClientRects().length)
        .map((e) => ({
          name: e.textContent,
          height: e.getBoundingClientRect().height,
        })),
    );
  for (const c of controls)
    expect(c.height, String(c.name)).toBeGreaterThanOrEqual(48);
  await page.goto("/account");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#account-main")).toBeFocused();
  if (info.project.name === "desktop") {
    const r = await page.request.post("/api/observations", {
      headers,
      data: { fieldId: randomUUID(), note: "Foreign" },
    });
    expect(r.status()).toBe(400);
  }
});
