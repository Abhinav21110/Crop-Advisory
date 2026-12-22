import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { openSyncActions } from "./sync-disclosure";
async function ready(page: Page) {
  await page.goto("/account");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page.getByLabel("Field name", { exact: true }).fill("Offline plot");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.getByLabel("Select field", { exact: true })).toHaveValue(
    /.+/,
  );
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.waitForFunction(
    () => !!navigator.serviceWorker.controller,
    undefined,
    { timeout: 20000 },
  );
}
async function offlineNote(page: Page, context: BrowserContext, note: string) {
  await context.setOffline(true);
  await page.getByLabel("What did you notice?", { exact: true }).fill(note);
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(note);
}
test("home planner reopens its saved field and notes from the cached shell offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page.getByLabel("Field name", { exact: true }).fill("Offline home field");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.getByLabel("Select field", { exact: true })).toHaveValue(/.+/);
  await page.getByLabel("What did you notice?", { exact: true }).fill("Saved on the home planner");
  await page.getByRole("button", { name: "Save observation", exact: true }).click();
  await expect(page.locator(".timeline")).toContainText("Saved on the home planner");
  await page.waitForFunction(
    () => !!navigator.serviceWorker.controller,
    undefined,
    { timeout: 20000 },
  );

  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByText("Offline home field", { exact: true })).toBeVisible();
  await expect(page.locator(".timeline")).toContainText("Saved on the home planner");
});

test("offline save, reload, close/reopen and reconnect sync exactly once", async ({
  page,
  context,
}) => {
  await ready(page);
  await offlineNote(page, context, "Saved without a signal");
  await page.reload();
  await expect(page.locator(".timeline")).toContainText(
    "Saved without a signal",
  );
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    return (
      await Promise.all(
        keys.map(async (key) =>
          (await (await caches.open(key)).keys()).map(
            (request) => new URL(request.url).pathname,
          ),
        ),
      )
    ).flat();
  });
  expect(cached).toContain("/account");
  expect(
    cached.some(
      (path) => path.startsWith("/api/") || path.startsWith("/share/"),
    ),
  ).toBe(false);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/account");
  await expect(reopened.locator(".timeline")).toContainText(
    "Saved without a signal",
  );

  // Close the reopened tab while it owns the sync lease and is waiting for
  // the server. Its JavaScript cleanup cannot be relied on after navigation.
  await reopened.route("**/api/auth/principal", () => {});
  const reconnect = reopened.waitForRequest("**/api/auth/principal");
  await context.setOffline(false);
  await reconnect;
  await reopened.close();

  const recovered = await context.newPage();
  await recovered.goto("/account");
  await expect(recovered.locator(".timeline")).toContainText(
    "Saved without a signal",
  );
  await openSyncActions(recovered);
  await recovered
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(recovered.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 10000,
  });
  const response = await recovered.request.get("/api/observations");
  expect(
    (await response.json()).items.filter(
      (item: { note: string }) => item.note === "Saved without a signal",
    ),
  ).toHaveLength(1);
});

test("lost committed response retries without duplicate observations", async ({
  page,
  context,
}) => {
  await ready(page);
  let interrupted = false;
  let finished = false;
  await context.route("**/api/sync/push", async (route) => {
    const data = route.request().postDataJSON();
    if (!interrupted && data.operations[0].entity === "observation") {
      interrupted = true;
      await route.fetch();
      await route.abort("failed");
      finished = true;
    } else await route.continue();
  });
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Committed response lost");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect.poll(() => finished).toBe(true);
  await context.unroute("**/api/sync/push");
  await openSyncActions(page);
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  expect(
    (await (await page.request.get("/api/observations")).json()).items.filter(
      (item: { note: string }) => item.note === "Committed response lost",
    ),
  ).toHaveLength(1);
});

test("overlapping device edits offer both values and keep the chosen value", async ({
  page,
  context,
  browser,
}) => {
  await ready(page);
  const field = (await (await page.request.get("/api/fields")).json()).items[0];
  const other = await browser.newContext({
    storageState: await context.storageState(),
    baseURL: "http://127.0.0.1:3000",
  });
  try {
    await context.setOffline(true);
    await page
      .getByRole("button", { name: "Edit field name", exact: true })
      .click();
    await page
      .getByLabel("Updated field name", { exact: true })
      .fill("My offline name");
    await page
      .getByRole("button", { name: "Save field name", exact: true })
      .click();
    expect(
      (
        await other.request.patch(`/api/fields/${field.id}`, {
          headers: { Origin: "http://127.0.0.1:3000" },
          data: {
            expectedVersion: field.version,
            changes: { name: "Other device name" },
          },
        })
      ).ok(),
    ).toBe(true);
    await context.setOffline(false);
    await openSyncActions(page);
    await page
      .getByRole("button", { name: "Sync now", exact: true })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: "Choose which change to keep" }),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.locator(".sync-conflicts")).toContainText(
      "My offline name",
    );
    await expect(page.locator(".sync-conflicts")).toContainText(
      "Other device name",
    );
    await page
      .getByRole("button", { name: "Keep my change", exact: true })
      .click();
    await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
      timeout: 20000,
    });
    expect(
      (await (await other.request.get(`/api/fields/${field.id}`)).json()).name,
    ).toBe("My offline name");
  } finally {
    await other.close();
  }
});
