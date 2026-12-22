import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

import { openSyncActions } from "./sync-disclosure";
async function ready(page: Page) {
  await page.goto("/account");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page.getByLabel("Field name", { exact: true }).fill("Phase five field");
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

test("field forecast recovers from an outage while journal remains usable", async ({
  page,
  context,
}) => {
  let unavailable = false;
  let recovered = false;
  let requests = 0;
  let finishRefresh!: () => void;
  const pendingRefresh = new Promise<void>((resolve) => {
    finishRefresh = resolve;
  });
  await context.route("**/api/fields/*/weather", async (route) => {
    requests++;
    if (unavailable) await pendingRefresh;
    await route.fulfill({
      status: unavailable ? 503 : 200,
      json: unavailable
        ? { error: "weather_unavailable" }
        : {
            source: "Open-Meteo",
            retrievedAt: recovered
              ? new Date().toISOString()
              : "2020-01-01T06:00:00.000Z",
            timezone: "Asia/Kolkata",
            days: [
              { date: "2026-12-22", min: 12, max: 23, rain: 20 },
              { date: "2026-12-23", min: 13, max: 24, rain: 30 },
              { date: "2026-12-24", min: 14, max: 25, rain: 40 },
            ],
          },
    });
  });
  await ready(page);
  expect(requests).toBe(0);
  await expect(
    page.getByRole("region", { name: "Field forecast" }),
  ).toContainText("Save confirmed field coordinates");
  await page.getByText("Field location", { exact: true }).click();
  await page
    .getByLabel("Location label", { exact: true })
    .fill("Test location");
  await page.getByLabel("Latitude (optional)", { exact: true }).fill("18.52");
  await page.getByLabel("Longitude (optional)", { exact: true }).fill("73.85");
  await page
    .getByRole("button", { name: "Save location", exact: true })
    .click();
  const forecast = page.getByRole("region", { name: "Field forecast" });
  await expect(forecast).toContainText("Open-Meteo", { timeout: 20000 });
  await expect(forecast).toContainText("23");
  unavailable = true;
  const refresh = page.getByRole("button", {
    name: "Refresh forecast",
    exact: true,
  });
  await refresh.focus();
  await refresh.press("Enter");
  try {
    await expect.poll(() => requests).toBeGreaterThan(1);
    await expect(refresh).toBeDisabled();
    await expect(refresh).toBeFocused();
    await expect(forecast).toContainText("Open-Meteo");
    await expect(forecast).toContainText("23");
  } finally {
    finishRefresh();
  }
  await expect(refresh).toBeEnabled();
  await expect(refresh).toBeFocused();
  await expect(forecast).toContainText("Stale forecast");
  await expect(forecast).toContainText("Open-Meteo");
  await expect(
    forecast.locator('time[datetime="2020-01-01T06:00:00.000Z"]'),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(forecast).toContainText("Stale forecast");
  await expect(forecast).toContainText("Open-Meteo");
  const cachedPaths = await page.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys()).map(async (key) =>
          (await (await caches.open(key)).keys()).map(
            (request) => new URL(request.url).pathname,
          ),
        ),
      )
    ).flat(),
  );
  expect(cachedPaths.some((path) => path.startsWith("/api/"))).toBe(false);
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Journal during forecast outage");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(
    "Journal during forecast outage",
  );
  await context.setOffline(false);
  unavailable = false;
  recovered = true;
  await page
    .getByRole("button", { name: "Refresh forecast", exact: true })
    .click();
  await expect(forecast).toContainText("Open-Meteo");
  await expect(forecast).not.toContainText("Stale forecast");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .include('[aria-label="Field forecast"]')
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
});

test("wheat symptom comparison works offline and appends to the observation draft", async ({
  page,
  context,
}) => {
  await ready(page);
  await page.getByLabel("Crop", { exact: true }).fill("Wheat");
  await page.getByLabel("Sowing date", { exact: true }).fill("2026-11-01");
  await page.getByRole("button", { name: "Start season", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await context.setOffline(true);
  await page.reload();
  const checklist = page.locator(".symptom-checklist");
  await checklist.locator("summary").click();
  await checklist
    .getByRole("button", { name: "Compare symptoms", exact: true })
    .click();
  await expect(checklist.getByRole("status")).toContainText("Unsure");
  await checklist
    .getByRole("checkbox", {
      name: "Yellow or orange raised spots in rows along a leaf",
    })
    .check();
  await checklist
    .getByRole("button", { name: "Compare symptoms", exact: true })
    .click();
  await expect(checklist.getByRole("status")).toContainText(
    "Possible match: Stripe rust",
  );
  await expect(checklist.getByRole("status")).toContainText(
    "cannot confirm a diagnosis",
  );
  await expect(
    checklist.getByRole("link", { name: "Read the reference" }),
  ).toHaveAttribute("href", /^https:\/\//);
  expect(
    (
      await new AxeBuilder({ page })
        .include(".symptom-checklist")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  for (const hitArea of await checklist.locator(".symptom-option").all()) {
    expect((await hitArea.boundingBox())?.height).toBeGreaterThanOrEqual(48);
  }
  const note = page.getByLabel("What did you notice?", { exact: true });
  await note.fill("Visited the north side");
  await checklist
    .getByRole("button", { name: "Use in observation", exact: true })
    .click();
  await expect(note).toHaveValue(/Visited the north side[\s\S]*Stripe rust/);
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(
    "Visited the north side",
  );
  await expect(page.locator(".timeline")).toContainText("Stripe rust");
  await page.reload();
  await expect(page.locator(".timeline")).toContainText("Stripe rust");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
