import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
execFileSync(
  "git",
  [
    "diff",
    "--exit-code",
    "HEAD",
    "--",
    "apps/web/app",
    "apps/web/components",
    "apps/web/lib",
    "apps/web/messages",
    "packages/domain/src",
  ],
  { stdio: "pipe" },
);
const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const origin = process.env.CROPCARE_CAPTURE_ORIGIN ?? "http://127.0.0.1:3000";
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  await page.goto("/account");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page
    .getByLabel("Field name", { exact: true })
    .fill("Sample · Canal field");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await page.getByLabel("Crop", { exact: true }).fill("Grapes · sample");
  await page.getByLabel("Sowing date", { exact: true }).fill("2026-11-01");
  await page.getByRole("button", { name: "Start season", exact: true }).click();
  await expect(page.getByLabel("Choose season", { exact: true })).toHaveValue(
    /.+/,
  );
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill(
      "Sample visit · Check the plants beside the canal again on the next walk.",
    );
  await page
    .getByLabel("Choose from gallery", { exact: true })
    .setInputFiles("public/mobile.jpg");
  await expect(
    page.getByRole("img", { name: "Selected observation photo", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText("Sample visit");
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 25000,
  });
  await page.locator(".timeline summary").first().click();
  await page
    .getByLabel("Concern from this visit", { exact: true })
    .fill("Sample · Watch the canal-side plants");
  await page
    .getByRole("button", { name: "Save and link concern", exact: true })
    .click();
  await expect(page.locator(".concern-timeline")).toContainText("Sample visit");
  await page.locator(".daily-create summary").click();
  await page
    .getByLabel("Follow-up title", { exact: true })
    .fill("Sample · Revisit the canal edge");
  await page
    .getByLabel("Follow-up date", { exact: true })
    .fill(new Date().toISOString().slice(0, 10));
  const concern = (await (await page.request.get("/api/concerns")).json())
    .items[0];
  await page
    .getByLabel("Choose a concern (optional)", { exact: true })
    .selectOption(concern.id);
  await page.getByLabel("Repeat every (days)", { exact: true }).fill("7");
  await page
    .getByRole("button", { name: "Save follow-up", exact: true })
    .click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("radio", { name: "Better", exact: true }).check();
  await page
    .getByLabel("Check-up note (optional)", { exact: true })
    .fill("Sample check-up · New growth looks greener than on the last visit.");
  await page
    .getByRole("button", { name: "Save check-up", exact: true })
    .click();
  await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
    timeout: 25000,
  });
  await expect(page.locator(".concern-timeline")).toContainText(
    "Sample check-up",
  );
  await page.reload();
  await expect(page.locator(".timeline img")).toBeVisible();
  await expect(page.locator(".daily-task")).toContainText("Sample · Revisit");
  async function capture(name) {
    await page.evaluate(async () => {
      history.replaceState(null, "", "/account");
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      await document.fonts.ready;
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `docs/screenshots/${name}.jpg`,
      type: "jpeg",
      quality: 88,
    });
    writeFileSync(
      `docs/screenshots/${name}.json`,
      JSON.stringify(
        {
          sourceCommit,
          capturedAt: new Date().toISOString(),
          route: "/account",
          viewport: page.viewportSize(),
          scrollY: await page.evaluate(() => scrollY),
          data: "Labeled synthetic records created through the UI and reloaded; photo reuses public/mobile.jpg as an illustrative sample, not a farmer record.",
          tool: "Playwright Chromium; axe WCAG A/AA passed",
        },
        null,
        2,
      ) + "\n",
    );
  }
  await page.evaluate(() => scrollTo(0, 0));
  await capture("daily-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator(".concern-workflow h3")
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture("daily-concern-mobile");
  await page
    .locator(".timeline img")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await capture("daily-photo-mobile");
  await page
    .getByRole("button", { name: "Switch language to Hindi", exact: true })
    .click();
  await page
    .locator("#today-title")
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture("daily-hindi-mobile");
  console.log(
    `Captured four real daily-workflow screens from ${sourceCommit.slice(0, 7)}. Sample data, photo upload, recurring check-up and reload verified.`,
  );
} finally {
  await browser.close();
}
