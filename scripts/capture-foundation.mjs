import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
// Capture committed UI so the provenance identifies the actual implementation.
execFileSync("git", [
  "diff",
  "--quiet",
  "HEAD",
  "--",
  "apps/web/app",
  "apps/web/components",
  "apps/web/messages",
]);
const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const url = process.env.CROPCARE_PREVIEW_URL ?? "http://127.0.0.1:3000";
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, width, height, locale] of [
    ["desktop", 1440, 900, "en"],
    ["mobile", 390, 844, "en"],
    ["hindi", 390, 844, "hi"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: width < 768,
      hasTouch: width < 768,
    });
    const page = await context.newPage();
    await page.goto(url);
    if (locale === "hi")
      await page
        .getByRole("button", { name: "Switch language to Hindi" })
        .click();
    await page.evaluate(() => document.fonts.ready);
    const path = "docs/screenshots/foundation-" + name + ".jpg";
    await page.screenshot({
      path,
      type: "jpeg",
      quality: 88,
      fullPage: name === "desktop",
    });
    writeFileSync(
      path + ".json",
      JSON.stringify(
        {
          source: "Local browser capture",
          sourceCommit,
          url,
          viewport: { width, height },
          locale,
          capturedAt: new Date().toISOString(),
          data: "Illustrative foundation preview; no farm records saved",
        },
        null,
        2,
      ) + "\n",
    );
    await context.close();
  }
} finally {
  await browser.close();
}
