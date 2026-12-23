import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function fits(page: Page) {
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(viewport!.width);
}
async function accessible(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  await fits(page);
}

test("health endpoint describes the foundation without claiming live features", async ({
  request,
}) => {
  const result = await request.get("/api/health");
  expect(result.ok()).toBeTruthy();
  expect(result.headers()["cache-control"]).toContain("no-store");
  expect(await result.json()).toEqual({
    status: "ok",
    service: "cropcare-web",
    stage: "foundation",
  });
});

test("English navigation, field context and accessibility", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/preview");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your day in the fields",
  );
  await expect(page.getByText("Sample weather", { exact: true })).toBeVisible();
  await accessible(page);
  await page.getByRole("button", { name: "Fields", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await accessible(page);
  await page.getByRole("button", { name: /Canal-side field/ }).click();
  await expect(
    page.getByRole("button", { name: /Canal-side field/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.locator(".selected-field h2")).toHaveText(
    "Canal-side field",
  );
  await page.getByRole("button", { name: "View concern", exact: true }).click();
  await expect(page.locator(".detail-field")).toContainText("Canal-side field");
  await accessible(page);
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(
    page.getByText(/Accounts, live weather, offline saving/),
  ).toBeVisible();
  await accessible(page);
  await page.getByRole("link", { name: "CropCare home", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your crop-care plan",
  );
  expect(errors).toEqual([]);
});

test("complete Hindi preview and accessible language switching", async ({
  page,
}) => {
  await page.goto("/preview");
  await page.getByRole("button", { name: "Switch language to Hindi" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "आज खेत में क्या देखना है",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "आज खेत में क्या देखना है",
  );
  await accessible(page);
  for (const [navigation, title] of [
    ["खेत", "आपके खेत"],
    ["फसल की चिंता", "फसल की चिंता पर नज़र रखें"],
    ["और", "आपकी पसंद"],
  ]) {
    await page.getByRole("button", { name: navigation, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await accessible(page);
  }
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your preferences",
  );
});

test("observation action precedes workflow controls in keyboard order", async ({
  page,
}) => {
  await page.goto("/preview");
  const action = page.getByRole("button", {
    name: "Add observation",
    exact: true,
  });
  await action.focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "View concern", exact: true }),
  ).toBeFocused();
});

test("writing preview is honest, clears and restores focus without sending records", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (
      ["POST", "PATCH", "PUT", "DELETE"].includes(request.method()) &&
      new URL(request.url()).pathname.startsWith("/api/")
    )
      writes.push(request.url());
  });
  await page.goto("/preview");
  await page
    .getByRole("button", { name: "Add observation", exact: true })
    .click();
  const note = page.getByRole("textbox", { name: /Observation/ });
  await expect(note).toBeFocused();
  await expect(
    page.getByText(/Your text is not saved, synced or sent/),
  ).toBeVisible();
  await note.fill("A temporary preview note");
  await page
    .getByRole("button", { name: "Clear preview", exact: true })
    .click();
  await expect(note).toHaveValue("");
  await expect(note).toBeFocused();
  await note.fill("Not a durable record");
  await accessible(page);
  await page
    .getByRole("button", { name: "Close preview", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Add observation", exact: true }),
  ).toBeFocused();
  await page.reload();
  await page
    .getByRole("button", { name: "Add observation", exact: true })
    .click();
  await expect(note).toHaveValue("");
  expect(writes).toEqual([]);
});

test("keyboard skip link, 48px targets and local fonts", async ({ page }) => {
  await page.goto("/preview");
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  const targets = await page.locator("button").evaluateAll((elements) =>
    elements
      .filter((element) => element.getClientRects().length)
      .map((element) => ({
        name: element.textContent,
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
      })),
  );
  for (const target of targets) {
    expect(target.height, String(target.name)).toBeGreaterThanOrEqual(48);
    expect(target.width, String(target.name)).toBeGreaterThanOrEqual(48);
  }
  expect(
    await page.evaluate(() => document.fonts.check('400 16px "Nunito"')),
  ).toBeTruthy();
  await fits(page);
});

test("sample planner changes stay in this tab and clear on reload", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() !== "GET" &&
      new URL(request.url()).pathname.startsWith("/api/")
    ) {
      writes.push(request.url());
    }
  });
  await page.goto("/preview");
  const planner = page.getByRole("region", {
    name: "Sample follow-up planner",
  });
  await planner.getByLabel("Follow-up title").fill("Visit the canal");
  await planner.getByLabel("Follow-up date").fill("2027-05-03");
  await planner.getByRole("button", { name: "Add sample follow-up" }).click();
  await expect(planner).toContainText("Visit the canal");
  await page.getByRole("button", { name: "Fields", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Entry type" })
    .selectOption("checkup");
  await expect(page.locator(".timeline li:visible")).toHaveCount(1);
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(planner).toContainText("Visit the canal");
  await page.reload();
  await expect(planner).toBeVisible();
  await expect(planner).not.toContainText("Visit the canal");
  expect(writes).toEqual([]);
});
