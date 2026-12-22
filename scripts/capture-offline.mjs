import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
const paths = [
  "apps/web/app",
  "apps/web/components",
  "apps/web/messages",
  "apps/web/lib",
  "apps/web/server/pwa",
];
execFileSync("git", ["diff", "--exit-code", "HEAD", "--", ...paths], {
  stdio: "pipe",
});
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const base = process.env.CROPCARE_CAPTURE_ORIGIN ?? "http://127.0.0.1:3000";
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    baseURL: base,
  });
  const page = await context.newPage();
  await page.goto("/account");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#account-main")).toBeFocused();
  await page.locator("#account-main").evaluate((element) => element.blur());
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page
    .getByLabel("Field name", { exact: true })
    .fill("Sample · Canal field");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.waitForFunction(
    () => !!navigator.serviceWorker.controller,
    undefined,
    { timeout: 20000 },
  );
  const field = (await (await page.request.get("/api/fields")).json()).items[0];
  const other = await browser.newContext({
    storageState: await context.storageState(),
    baseURL: base,
  });
  await context.setOffline(true);
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill(
      "Sample note · Lower leaves look yellow near the canal. Revisit these plants tomorrow.",
    );
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText("Sample note");
  await page.reload();
  await expect(page.locator(".timeline")).toContainText("Sample note");
  async function capture(name, fullPage = false) {
    await page.evaluate(() => {
      history.replaceState(null, "", "/account");
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
    });
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await page.screenshot({
      path: `docs/screenshots/${name}.jpg`,
      type: "jpeg",
      quality: 88,
      fullPage,
    });
    writeFileSync(
      `docs/screenshots/${name}.json`,
      JSON.stringify(
        {
          sourceCommit: commit,
          capturedAt: new Date().toISOString(),
          route: "/account",
          viewport: page.viewportSize(),
          fullPage,
          scrollY: await page.evaluate(() => scrollY),
          data: "Labeled synthetic records; offline note saved and reloaded, conflict from a second browser context",
          tool: "Playwright Chromium; axe WCAG A/AA checks passed",
        },
        null,
        2,
      ) + "\n",
    );
  }
  await capture("offline-desktop", true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator("#journal-title")
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await capture("offline-journal-mobile");
  await page
    .getByRole("button", { name: "Edit field name", exact: true })
    .click();
  await page
    .getByLabel("Updated field name", { exact: true })
    .fill("Sample · Canal north");
  await page
    .getByRole("button", { name: "Save field name", exact: true })
    .click();
  const response = await other.request.patch(`/api/fields/${field.id}`, {
    headers: { Origin: base },
    data: {
      expectedVersion: field.version,
      changes: { name: "Sample · Canal east" },
    },
  });
  expect(response.ok()).toBe(true);
  await context.setOffline(false);
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await expect(page.locator(".sync-conflicts")).toBeVisible({ timeout: 20000 });
  await page
    .locator("#conflicts-title")
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await capture("sync-conflict-mobile");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => scrollTo(0, 0));
  await capture("sync-conflict-desktop", true);
  await page
    .getByRole("button", { name: "Use updated record", exact: true })
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 20000,
  });
  await page.reload();
  await expect(
    page.getByLabel("Select field", { exact: true }).locator("option:checked"),
  ).toHaveText("Sample · Canal east");
  await expect(page.locator(".timeline")).toContainText("Sample note");
  await other.close();
  console.log(
    `Captured offline and conflict states from ${commit.slice(0, 7)}; keyboard, axe and server-choice reload verified.`,
  );
} finally {
  await browser.close();
}
