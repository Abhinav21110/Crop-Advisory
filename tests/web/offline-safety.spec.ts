import { test, expect, type Page, type BrowserContext } from "@playwright/test";

import { openSyncActions } from "./sync-disclosure";
async function ready(page: Page) {
  await page.goto("/account");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page.getByLabel("Field name", { exact: true }).fill("Safety plot");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.getByLabel("Select field", { exact: true })).toHaveValue(
    /.+/,
  );
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
}

async function queueObservation(
  page: Page,
  context: BrowserContext,
  note: string,
) {
  await context.setOffline(true);
  await page.getByLabel("What did you notice?", { exact: true }).fill(note);
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(note);
}

test("owner header mismatch returns 409 and leaves the other owner's field unchanged", async ({
  page,
  context,
}) => {
  await ready(page);
  const field = (await (await page.request.get("/api/fields")).json()).items[0];
  const owner = await page.evaluate(
    () => JSON.parse(localStorage.getItem("cropcare.activeOwner")!).ownerId,
  );
  const response = await page.request.post("/api/sync/push", {
    headers: {
      "X-CropCare-Owner": "different-owner",
      Origin: "http://127.0.0.1:3000",
    },
    data: {
      operations: [
        {
          operationId: "00000000-0000-4000-8000-000000000001",
          entity: "field",
          recordId: field.id,
          action: "update",
          baseVersion: field.version,
          changes: { name: "Cross account mutation" },
        },
      ],
    },
  });
  expect(response.status()).toBe(409);
  expect(
    (await (await page.request.get(`/api/fields/${field.id}`)).json()).name,
  ).toBe("Safety plot");
  expect(owner).toBeTruthy();
});

test("two tabs reconnect one queued observation exactly once", async ({
  page,
  context,
  browser,
}) => {
  await ready(page);
  const second = await context.newPage();
  await second.goto("/account");
  await expect(second.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await queueObservation(page, context, "Two tab single write");
  await context.setOffline(false);
  await openSyncActions(page);
  await openSyncActions(second);
  await Promise.all([
    page.getByRole("button", { name: "Sync now", exact: true }).first().click(),
    second
      .getByRole("button", { name: "Sync now", exact: true })
      .first()
      .click(),
  ]);
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  expect(
    (await (await page.request.get("/api/observations")).json()).items.filter(
      (item: { note: string }) => item.note === "Two tab single write",
    ),
  ).toHaveLength(1);
});

test("offline new field and observation sync in parent order", async ({
  page,
  context,
}) => {
  await ready(page);
  await context.setOffline(true);
  await page.getByText("Add another field", { exact: true }).click();
  await page.getByLabel("Field name", { exact: true }).fill("New offline plot");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(
    page.getByLabel("Select field", { exact: true }).locator("option:checked"),
  ).toHaveText("New offline plot");
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("First offline visit");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await context.setOffline(false);
  await openSyncActions(page);
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  const fields = (await (await page.request.get("/api/fields")).json()).items;
  const field = fields.find(
    (item: { name: string }) => item.name === "New offline plot",
  );
  expect(field).toBeTruthy();
  const visits = (await (await page.request.get("/api/observations")).json())
    .items;
  expect(
    visits.filter(
      (item: { fieldId: string; note: string }) =>
        item.fieldId === field.id && item.note === "First offline visit",
    ),
  ).toHaveLength(1);
  await page
    .getByLabel("Select field", { exact: true })
    .selectOption(
      fields.find((item: { name: string }) => item.name === "Safety plot").id,
    );
  await expect(
    page.getByRole("region", { name: "Field observations" }),
  ).not.toContainText("First offline visit");
  await page.getByLabel("Select field", { exact: true }).selectOption(field.id);
  await expect(page.locator(".timeline")).toContainText("First offline visit");
});

test("expired session pauses sync and keeps the saved observation on reload", async ({
  page,
  context,
}) => {
  await ready(page);
  await queueObservation(page, context, "Retain after expired session");
  // Clear cookies before reconnect so a queued mutation cannot race the expiry.
  await context.clearCookies();
  await context.setOffline(false);
  await openSyncActions(page);
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(page.locator(".sync-banner")).toContainText(
    "Sign in again to sync",
    { timeout: 20000 },
  );
  await page.reload();
  await expect(page.locator(".timeline")).toContainText(
    "Retain after expired session",
  );
  await expect(page.locator(".sync-banner")).toContainText("Waiting to sync");
  expect(
    (await (await page.request.get("/api/auth/principal")).json()).principal,
  ).toBeNull();
});
