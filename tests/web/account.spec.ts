import { expect, test, type APIRequestContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { openSyncActions } from "./sync-disclosure";
const origin = "http://127.0.0.1:3000";
const headers = { Origin: origin };
async function codeFor(address: string) {
  let code = "";
  await expect
    .poll(
      async () => {
        const data = (await (
          await fetch("http://127.0.0.1:58025/api/v1/messages?limit=100")
        ).json()) as { messages: { ID: string; To: { Address: string }[] }[] };
        const message = data.messages.find((item) =>
          item.To.some((to) => to.Address.toLowerCase() === address),
        );
        if (!message) return false;
        const body = (await (
          await fetch(`http://127.0.0.1:58025/api/v1/message/${message.ID}`)
        ).json()) as { Text: string };
        code = body.Text.match(/\b(\d{6})\b/)?.[1] ?? "";
        return !!code;
      },
      { timeout: 10000 },
    )
    .toBe(true);
  return code;
}
async function signedIn(request: APIRequestContext, address: string) {
  expect(
    (
      await request.post(origin + "/api/auth/request-code", {
        headers,
        data: { email: address },
      })
    ).ok(),
  ).toBe(true);
  const code = await codeFor(address);
  const result = await request.post(origin + "/api/auth/verify-code", {
    headers,
    data: { email: address, code },
  });
  expect(await result.text()).toContain('"ok":true');
  return code;
}

test("guest field and observation persist after reload, with usable Hindi and offline saving", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Continue as guest", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your day in the fields" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await expect(
    page.getByText("Guest workspace", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Field name", { exact: true }).fill("Phone test field");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.getByLabel("Select field", { exact: true })).toHaveValue(
    /.+/,
  );
  const note = "Lower leaves inspected · " + randomUUID();
  await page.getByLabel("What did you notice?", { exact: true }).fill(note);
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(note);
  await page.reload();
  await expect(page.locator(".timeline")).toContainText(note);
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole("button", { name: "Switch language to Hindi" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(
    page.getByRole("heading", { name: "आपकी फसल देखभाल योजना" }),
  ).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(viewport!.width);
  await page
    .getByRole("button", { name: "Switch language to English" })
    .click();
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Keep this draft while offline");
  await context.setOffline(true);
  await expect(
    page.getByRole("button", { name: "Save observation", exact: true }),
  ).toBeEnabled();
  await expect(page.locator(".notice-banner")).toContainText("You are offline");
  await expect(
    page.getByLabel("What did you notice?", { exact: true }),
  ).toHaveValue("Keep this draft while offline");
  await context.setOffline(false);
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(
    "Keep this draft while offline",
  );
  const controls = await page
    .locator("button,input,select")
    .evaluateAll((elements) =>
      elements
        .filter(
          (e) => e.getClientRects().length && !e.closest("details:not([open])"),
        )
        .map((e) => {
          // A wrapping label is the touch target for a native checkbox.
          const target = e.matches('input[type="checkbox"],input[type="radio"]')
            ? (e.closest("label") ?? e)
            : e;
          return {
            name: target.textContent,
            height: target.getBoundingClientRect().height,
          };
        }),
    );
  for (const control of controls)
    expect(control.height, String(control.name)).toBeGreaterThanOrEqual(48);
});

test("field workflow links appear when usable and focus their headings", async ({
  page,
}) => {
  await page.goto("/account");
  const nav = page.getByRole("navigation", { name: "Field workflow" });
  await expect(nav).toHaveCount(0);
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await expect(
    page.getByText("Guest workspace", { exact: true }),
  ).toBeVisible();
  await expect(nav).toHaveCount(0);
  const longName = "Field" + "W".repeat(115);
  await page.getByLabel("Field name", { exact: true }).fill(longName);
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(nav).toBeVisible();
  await expect(
    page.getByLabel("Select field", { exact: true }).locator("option:checked"),
  ).toHaveText(longName);
  for (const [link, target] of [
    ["Today", "#today-title"],
    ["Add observation", "#journal-title"],
    ["Concerns", "#concerns-title"],
  ]) {
    await nav.getByRole("link", { name: link, exact: true }).click();
    await expect(page.locator(target)).toBeFocused();
  }
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(viewport!.width);
  expect(
    await page
      .locator(".account-main")
      .evaluate((el) => getComputedStyle(el).overflowWrap),
  ).toBe("anywhere");
});

test("email code, explicit guest import and fresh-browser isolation", async ({
  page,
  browser,
}) => {
  await page.goto("/account");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page
    .getByLabel("Field name", { exact: true })
    .fill("Keep after sign-in");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.getByLabel("Select field", { exact: true })).toHaveValue(
    /.+/,
  );
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Guest visit to retain");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(
    "Guest visit to retain",
  );
  // Account switching protects guest records until their queued changes sync.
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20_000,
  });
  const address = `farmer-${randomUUID()}@example.test`;
  await page
    .getByRole("button", { name: "Sign in to keep your records", exact: true })
    .click();
  await page.getByLabel("Email address", { exact: true }).fill(address);
  await page
    .getByRole("button", { name: "Send sign-in code", exact: true })
    .click();
  await expect(
    page.getByLabel("Six-digit code", { exact: true }),
  ).toBeVisible();
  const code = await codeFor(address);
  await page.getByLabel("Six-digit code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Signed in", { exact: true })).toBeVisible();
  expect((await page.request.get("/api/fields")).ok()).toBe(true);
  expect(
    (await (await page.request.get("/api/fields")).json()).items,
  ).toHaveLength(0);
  expect(
    (
      await page.request.post("/api/account/import", {
        headers,
        data: { confirm: false },
      })
    ).status(),
  ).toBe(400);
  await page
    .getByRole("button", { name: "Import guest records", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(
    "Guest visit to retain",
  );
  await page.reload();
  await expect(page.locator(".timeline")).toContainText(
    "Guest visit to retain",
  );
  expect(
    (
      await page.request.post(origin + "/api/auth/verify-code", {
        headers,
        data: { email: address, code },
      })
    ).status(),
  ).toBe(400);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Continue as guest", exact: true }),
  ).toBeVisible();
  const fresh = await browser.newContext();
  try {
    const signedOut = await fresh.request.get(origin + "/api/auth/principal");
    expect((await signedOut.json()).principal).toBeNull();
    const recovery = `recovery-${randomUUID()}@example.test`;
    await signedIn(fresh.request, recovery);
    expect(
      (await (await fresh.request.get(origin + "/api/auth/principal")).json())
        .principal.kind,
    ).toBe("user");
    expect(
      (await (await fresh.request.get(origin + "/api/fields")).json()).items,
    ).toHaveLength(0);
  } finally {
    await fresh.close();
  }
});

test("API ownership, version conflicts and cross-origin protections", async ({
  playwright,
}) => {
  const a = await playwright.request.newContext({ baseURL: origin }),
    b = await playwright.request.newContext({ baseURL: origin });
  try {
    expect((await a.get("/api/fields")).status()).toBe(401);
    expect(
      (
        await a.post("/api/auth/guest", {
          headers: { Origin: "https://attacker.invalid" },
        })
      ).status(),
    ).toBe(403);
    expect((await a.post("/api/auth/guest")).status()).toBe(403);
    for (const request of [a, b])
      expect((await request.post("/api/auth/guest", { headers })).ok()).toBe(
        true,
      );
    const fieldResponse = await a.post("/api/fields", {
      headers,
      data: { name: "Owner A" },
    });
    expect(fieldResponse.status()).toBe(201);
    const field = await fieldResponse.json();
    expect((await b.get(`/api/fields/${field.id}`)).status()).toBe(404);
    expect(
      (
        await b.patch(`/api/fields/${field.id}`, {
          headers,
          data: { expectedVersion: 1, changes: { name: "Stolen" } },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await b.delete(`/api/fields/${field.id}`, {
          headers,
          data: { expectedVersion: 1 },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await b.post("/api/observations", {
          headers,
          data: { fieldId: field.id, note: "Foreign" },
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await a.post("/api/fields", {
          headers,
          data: { name: "Injected", ownerId: randomUUID() },
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await a.patch(`/api/fields/${field.id}`, {
          headers,
          data: { expectedVersion: 1, changes: { name: "Renamed" } },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await a.patch(`/api/fields/${field.id}`, {
          headers,
          data: { expectedVersion: 1, changes: { name: "Outdated" } },
        })
      ).status(),
    ).toBe(409);
    const media = await a.post("/api/media/upload-url", {
      headers,
      data: { contentType: "image/png", sizeBytes: 10 },
    });
    expect(media.status()).toBe(201);
    const asset = await media.json();
    expect((await b.get(`/api/media/${asset.id}`)).status()).toBe(404);
    expect(
      (
        await b.post(`/api/media/${asset.id}/finalize`, { headers, data: {} })
      ).status(),
    ).toBe(404);
    expect((await a.get("/api/fields")).headers()["cache-control"]).toContain(
      "no-store",
    );
  } finally {
    await a.dispose();
    await b.dispose();
  }
});

test("a fresh code recovers the same account in another browser", async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Recovery is independent of viewport",
  );
  test.setTimeout(100000);
  const first = await browser.newContext(),
    second = await browser.newContext();
  try {
    const address = `recover-same-${randomUUID()}@example.test`;
    await signedIn(first.request, address);
    const owner = (
      await (await first.request.get(origin + "/api/auth/principal")).json()
    ).principal.ownerId;
    const field = await first.request.post(origin + "/api/fields", {
      headers,
      data: { name: "Recovered account field" },
    });
    expect(field.status()).toBe(201);
    await first.request.post(origin + "/api/auth/logout", {
      headers,
      data: {},
    });
    // Exercise the real resend cooldown without modifying verification records.
    await new Promise((resolve) => setTimeout(resolve, 61000));
    await signedIn(second.request, address);
    expect(
      (await (await second.request.get(origin + "/api/auth/principal")).json())
        .principal.ownerId,
    ).toBe(owner);
    expect(
      (await (await second.request.get(origin + "/api/fields")).json()).items[0]
        .name,
    ).toBe("Recovered account field");
  } finally {
    await first.close();
    await second.close();
  }
});

test("same-account email recovery resumes a retained offline queue", async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Recovery is independent of viewport",
  );
  test.setTimeout(100000);
  const address = `offline-reauth-${randomUUID()}@example.test`;
  await signedIn(page.request, address);
  await page.goto("/account");
  await page
    .getByLabel("Field name", { exact: true })
    .fill("Recovery sync plot");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  const owner = (await (await page.request.get("/api/auth/principal")).json())
    .principal.ownerId;
  await context.setOffline(true);
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill("Pending through sign-in recovery");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText(
    "Pending through sign-in recovery",
  );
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
  // Keep the actual resend cooldown; no auth records or clocks are modified.
  await new Promise((resolve) => setTimeout(resolve, 61000));
  await page.getByLabel("Email address", { exact: true }).fill(address);
  await page
    .getByRole("button", { name: "Send sign-in code", exact: true })
    .click();
  await expect(
    page.getByLabel("Six-digit code", { exact: true }),
  ).toBeVisible();
  const code = await codeFor(address);
  await page.getByLabel("Six-digit code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  expect(
    (await (await page.request.get("/api/auth/principal")).json()).principal
      .ownerId,
  ).toBe(owner);
  expect(
    (await (await page.request.get("/api/observations")).json()).items.filter(
      (item: { note: string }) =>
        item.note === "Pending through sign-in recovery",
    ),
  ).toHaveLength(1);
  await page.reload();
  await expect(page.locator(".timeline")).toContainText(
    "Pending through sign-in recovery",
  );
});
