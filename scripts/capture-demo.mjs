// Capture an isolated sample workspace; never reuse a grower's browser cookies.
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
try {
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:8080/");
  await page
    .getByRole("button", { name: "Open sample field", exact: true })
    .click();
  await page.getByRole("heading", { name: "Today’s field check" }).waitFor();
  const workspace = await (
    await context.request.get("http://127.0.0.1:8080/api/workspace")
  ).json();
  const fieldId = workspace.field.id;
  await context.request.post("http://127.0.0.1:8080/api/observations", {
    data: {
      fieldId,
      note: "Checked the north edge. Marked a small patch of pale leaves to revisit.",
      visitType: "leaf-concern",
    },
  });
  const dueDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  await context.request.post("http://127.0.0.1:8080/api/tasks", {
    data: {
      fieldId,
      title: "Revisit the marked leaves on the north edge",
      dueDate,
    },
  });
  await page.reload();
  await page
    .locator(".followup-item strong")
    .filter({ hasText: "Revisit the marked leaves on the north edge" })
    .waitFor();
  await page.waitForFunction(
    () =>
      !document
        .querySelector(".weather-state")
        ?.textContent.includes("Loading"),
  );
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await page.waitForFunction(() => window.scrollY === 0);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.screenshot({
    animations: "disabled",
    path: "docs/screenshots/guest-desktop.jpg",
    fullPage: true,
    quality: 85,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForFunction(() => window.scrollY === 0);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.screenshot({
    animations: "disabled",
    path: "docs/screenshots/guest-mobile.jpg",
    fullPage: true,
    quality: 85,
  });
  await page
    .getByRole("link", { name: "Check leaf symptoms", exact: true })
    .click();
  await page.locator('input[value="yellow-rows"]').check();
  await page.getByRole("button", { name: "See possible matches" }).click();
  await page
    .getByRole("heading", { name: "Possible match — Stripe rust", exact: true })
    .waitFor();
  await page.waitForFunction(
    () => document.activeElement === document.querySelector(".wheat-result h2"),
  );
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await page.waitForFunction(() => window.scrollY === 0);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.screenshot({
    animations: "disabled",
    path: "docs/screenshots/wheat-symptom-check.jpg",
    fullPage: true,
    quality: 85,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(
    `http://127.0.0.1:8080/#/fields?fieldId=${encodeURIComponent(fieldId)}`,
  );
  await page.getByRole("heading", { name: "Fields", exact: true }).waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForFunction(() => window.scrollY === 0);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.screenshot({
    animations: "disabled",
    path: "docs/screenshots/field-management.jpg",
    fullPage: true,
    quality: 85,
  });
  for (const name of [
    "guest-desktop",
    "guest-mobile",
    "wheat-symptom-check",
    "field-management",
  ]) {
    writeFileSync(
      `docs/screenshots/${name}.jpg.json`,
      JSON.stringify(
        {
          origin: "Screenshot of the running local CropCare application",
          sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], {
            encoding: "utf8",
          }).trim(),
          capturedAt: new Date().toISOString(),
          recipe: "scripts/capture-demo.mjs",
          data: "Isolated sample guest workspace with illustrative journal and follow-up text; live weather when available.",
          imageGeneration: false,
        },
        null,
        2,
      ) + "\n",
    );
  }
} finally {
  await context.close();
  await browser.close();
}
