import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const forecast = {
  location: "Ludhiana, Punjab",
  source: "Open-Meteo",
  sourceUrl: "https://open-meteo.com/",
  updatedAt: "2026-12-18T04:00:00Z",
  timezone: "Asia/Kolkata",
  temperatureC: 24,
  precipitationChance: 10,
  forecastDate: "2026-12-19",
};
const note = (page: Page) => page.getByLabel("Observation", { exact: true });
const save = (page: Page) =>
  page.getByRole("button", { name: "Save observation", exact: true });
async function openField(page: Page) {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await fits(page);
  await page
    .getByRole("button", { name: "Open sample field", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Today’s field check" }),
  ).toBeVisible();
}
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/workspace/weather*", (route) =>
    route.fulfill({ json: forecast }),
  );
});

test("sample field explains an unavailable service and remains retryable", async ({
  page,
}) => {
  await page.route("**/api/workspace/sample", (route) =>
    route.fulfill({ status: 404, contentType: "text/html", body: "Not found" }),
  );
  await page.goto("/");
  const open = page.getByRole("button", {
    name: "Open sample field",
    exact: true,
  });
  await open.click();
  await expect(page.getByRole("alert")).toContainText(
    "The field service is unavailable.",
  );
  await expect(open).toBeEnabled();
});

test("journal, draft recovery, save feedback, and field navigation", async ({
  page,
}) => {
  await openField(page);
  await page.getByRole("button", { name: "Record what you find" }).click();
  await expect(note(page)).toBeFocused();
  await note(page).fill("Unsaved soil moisture note");
  await page.getByRole("link", { name: "Fields", exact: true }).click();
  await page.getByRole("link", { name: /North field/ }).click();
  await expect(note(page)).toHaveValue("Unsaved soil moisture note");
  await page
    .getByRole("link", { name: "Check leaf symptoms", exact: true })
    .click();
  await page.getByRole("link", { name: /Back to Today and journal/ }).click();
  await expect(note(page)).toHaveValue("Unsaved soil moisture note");
  await page.reload();
  await expect(note(page)).toHaveValue("Unsaved soil moisture note");
  await save(page).click();
  await expect(
    page
      .locator(".journal")
      .getByText("Unsaved soil moisture note", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Observation saved to your journal.", { exact: true }),
  ).toBeVisible();
  await note(page).fill("Another unsaved observation");
  await expect(
    page.getByText("Observation saved to your journal.", { exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(note(page)).toHaveValue("Another unsaved observation");
  await expect(page.locator(".journal li")).toHaveCount(1);
  await fits(page);
});

test("failed saves keep the draft, retry works, and new typing survives an in-flight save", async ({
  page,
}) => {
  // LAN HTTP browsers may provide crypto without the secure-context UUID method.
  await page.addInitScript(() =>
    Object.defineProperty(window.crypto, "randomUUID", { value: undefined }),
  );
  await openField(page);
  await page.route("**/api/observations", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Saving is unavailable. Try again." },
    }),
  );
  await note(page).fill("Keep this after failure");
  await save(page).click();
  await expect(page.getByRole("alert")).toContainText("Saving is unavailable");
  await expect(note(page)).toHaveValue("Keep this after failure");
  await page.unroute("**/api/observations");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".journal li")).toHaveCount(1);
  await page.route("**/api/observations", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await note(page).fill("Save this version");
  await save(page).click();
  await note(page).fill("Keep the newer draft");
  await expect(
    page.locator(".journal").getByText("Save this version", { exact: true }),
  ).toBeVisible();
  await expect(note(page)).toHaveValue("Keep the newer draft");
  await expect(page.locator(".journal li")).toHaveCount(2);
});

test("all disease outcomes, keyboard result focus, selections, and return to journal", async ({
  page,
}) => {
  await openField(page);
  await page
    .getByRole("link", { name: "Check leaf symptoms", exact: true })
    .click();
  const submit = page.getByRole("button", {
    name: "See possible matches",
    exact: true,
  });
  await submit.click();
  await expect(
    page.getByRole("heading", { name: "Unsure", exact: true }),
  ).toBeFocused();
  for (const [value, disease] of [
    ["white-patches", "Powdery mildew"],
    ["scattered-orange", "Leaf rust"],
    ["yellow-rows", "Stripe rust"],
  ]) {
    for (const box of await page.getByRole("checkbox").all())
      await box.uncheck();
    await page.locator(`input[value="${value}"]`).check();
    await expect(page.locator(".wheat-result")).toHaveCount(0);
    await submit.click();
    await expect(
      page.getByRole("heading", {
        name: `Possible match — ${disease}`,
        exact: true,
      }),
    ).toBeFocused();
    await expect(page.locator(".wheat-result > a").first()).toHaveAttribute(
      "href",
      /^https:/,
    );
  }
  await page.reload();
  await expect(page.locator('input[value="yellow-rows"]')).toBeChecked();
  await page.locator('input[value="white-patches"]').check();
  await submit.click();
  await expect(
    page.getByRole("heading", { name: "Unsure", exact: true }),
  ).toBeVisible();
  for (const box of await page.getByRole("checkbox").all()) await box.uncheck();
  await page.locator('input[value="yellowing"]').focus();
  await page.keyboard.press("Space");
  await submit.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Unsure", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("link", { name: "Return to field journal", exact: true })
    .click();
  await expect(note(page)).toBeVisible();
  await fits(page);
});

test("weather outage does not block real saves and retry preserves zero values", async ({
  page,
}) => {
  await page.route("**/api/workspace/weather*", (route) =>
    route.fulfill({ status: 503, json: { error: "Weather unavailable" } }),
  );
  await openField(page);
  await expect(
    page.getByText("Weather is unavailable right now.", { exact: true }),
  ).toBeVisible();
  await note(page).fill("Saved while weather failed");
  await save(page).click();
  await expect(page.locator(".journal li")).toHaveCount(1);
  await page.reload();
  await expect(
    page
      .locator(".journal")
      .getByText("Saved while weather failed", { exact: true }),
  ).toBeVisible();
  await page.unroute("**/api/workspace/weather*");
  await page.route("**/api/workspace/weather*", (route) =>
    route.fulfill({
      json: { ...forecast, temperatureC: 0, precipitationChance: 0 },
    }),
  );
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("0°C", { exact: true })).toBeVisible();
  await expect(page.getByText("0%", { exact: true })).toBeVisible();
  await expect(page.locator(".weather-place")).toContainText("Ludhiana");
  await expect(
    page.getByRole("link", { name: "Open-Meteo", exact: true }),
  ).toHaveAttribute("href", forecast.sourceUrl);
  await expect(page.locator(".weather-meta time")).toHaveAttribute(
    "datetime",
    forecast.updatedAt,
  );
});

test("guest isolation, keyboard skip link, and automated accessibility", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open sample field", exact: true })
    .waitFor();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page
    .getByRole("button", { name: "Open sample field", exact: true })
    .click();
  await note(page).fill("Private guest note");
  await save(page).click();
  await expect(page.locator(".journal li")).toHaveCount(1);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto("http://127.0.0.1:8080");
  await otherPage
    .getByRole("button", { name: "Open sample field", exact: true })
    .click();
  await expect(otherPage.locator(".journal li")).toHaveCount(0);
  await expect(otherPage.locator(".journal-empty")).toBeVisible();
  await other.close();
  for (const route of ["/#/", "/#/fields", "/#/disease-check"]) {
    await page.goto(route);
    await page.locator("main h1").waitFor();
    const result = await new AxeBuilder({ page })
      .include(".field-app")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
    await fits(page);
  }
});

test("account return paths and responsive advisory navigation", async ({
  page,
}) => {
  for (const path of ["/#/login", "/#/signup"]) {
    await page.goto(path);
    await expect(
      page.getByRole("link", { name: "Back to field journal", exact: true }),
    ).toBeVisible();
    const result = await new AxeBuilder({ page })
      .include(".studio-auth")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
    await fits(page);
  }
  // A test-only local account exercises the existing browser-local legacy shell.
  await page.evaluate(() =>
    localStorage.setItem(
      "cropcare_user",
      JSON.stringify({
        id: "qa-account",
        name: "Demo Grower",
        email: "grower@example.test",
        createdAt: "2026-12-18T00:00:00Z",
      }),
    ),
  );
  await page.reload();
  await page.goto("/#/dashboard");
  await page.locator(".studio-legacy-content").waitFor();
  // Let the initial route and its closing effect settle before opening the menu.
  await expect(page.locator(".stagger-children > *").first()).toHaveCSS("opacity", "1");
  const toggle = page.getByRole("button", { name: "Open menu", exact: true });
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.getByRole("button", { name: "Close menu", exact: true })).toHaveAttribute("aria-expanded", "true");
  } else {
    await expect(toggle).toBeHidden();
  }
  await expect(page.locator(".stagger-children > *").first()).toHaveCSS(
    "opacity",
    "1",
  );
  const advisoryAccessibility = await new AxeBuilder({ page })
    .include(".studio-legacy")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(advisoryAccessibility.violations).toEqual([]);
  await expect(page.getByLabel("Language", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Field journal", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Field journal", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open sample field", exact: true }),
  ).toBeVisible();
});
