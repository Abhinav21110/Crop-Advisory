import { chromium, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const uiPaths = ["apps/web/app", "apps/web/components", "apps/web/messages"];
execFileSync("git", ["diff", "--exit-code", "HEAD", "--", ...uiPaths], {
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
  });
  const page = await context.newPage();
  await page.goto(base + "/account");
  await page
    .getByRole("button", { name: "Continue as guest", exact: true })
    .click();
  await page
    .getByLabel("Field name", { exact: true })
    .fill("Sample · Canal field");
  await page.getByRole("button", { name: "Add field", exact: true }).click();
  await page.getByLabel("Select field", { exact: true }).waitFor();
  await page
    .getByLabel("What did you notice?", { exact: true })
    .fill(
      "Sample note · Lower leaves along the canal look yellow. Compare the same plants on the next visit.",
    );
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(page.locator(".timeline")).toContainText("Sample note");
  await page.reload();
  await expect(page.locator(".timeline")).toContainText("Sample note");
  async function capture(name, fullPage = false) {
    await page.evaluate(() => document.fonts.ready);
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
          locale: await page.locator("html").getAttribute("lang"),
          scrollY: await page.evaluate(() => scrollY),
          data: "Synthetic labeled sample records, created and reloaded through the real local API",
          tool: "Playwright Chromium",
        },
        null,
        2,
      ) + "\n",
    );
  }
  await page.evaluate(() => scrollTo(0, 0));
  await capture("account-desktop", true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  await capture("account-mobile");
  await page
    .locator("#journal-title")
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await capture("account-journal-mobile");
  // Farm names and notes remain exactly as written by their author, rather than being auto-translated.
  // Use Hindi-authored synthetic records for the Hindi documentation capture.
  const field = (await (await page.request.get(base + "/api/fields")).json())
    .items[0];
  const observation = (
    await (
      await page.request.get(base + "/api/observations?fieldId=" + field.id)
    ).json()
  ).items[0];
  const originHeaders = { Origin: base };
  await page.request.patch(base + "/api/fields/" + field.id, {
    headers: originHeaders,
    data: {
      expectedVersion: field.version,
      changes: { name: "नमूना · नहर वाला खेत" },
    },
  });
  await page.request.patch(base + "/api/observations/" + observation.id, {
    headers: originHeaders,
    data: {
      expectedVersion: observation.version,
      changes: {
        note: "नमूना अवलोकन · नहर के पास नीचे की पत्तियाँ पीली दिखीं। अगली बार उन्हीं पौधों को देखें।",
      },
    },
  });
  await page.reload();
  await expect(page.locator(".timeline")).toContainText("नमूना अवलोकन");
  await page.getByRole("button", { name: "Switch language to Hindi" }).click();
  await page
    .locator("#journal-title")
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await capture("account-hindi");
  console.log(
    `Captured real account workspace from ${commit.slice(0, 7)}. No credentials included.`,
  );
} finally {
  await browser.close();
}
