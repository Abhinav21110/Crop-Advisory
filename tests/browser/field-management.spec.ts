import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { resolve } from "node:path";

async function createField(
  page: import("@playwright/test").Page,
  name: string,
  location: string,
) {
  const response = await page.request.post("/api/fields", {
    data: {
      name,
      crop: "Wheat",
      location,
      latitude: location.includes("Ludhiana") ? 30.9 : 26.9,
      longitude: location.includes("Ludhiana") ? 75.8 : 75.8,
      timezone: "Asia/Kolkata",
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).field as { id: string; name: string };
}

test("field selection survives reload and follow-ups stay with their field", async ({
  page,
}) => {
  await page.request.post("/api/workspace/sample", { data: {} });
  const north = await createField(page, "North plot QA", "Ludhiana, Punjab");
  const south = await createField(page, "South plot QA", "Jaipur, Rajasthan");

  await page.goto("/");
  const picker = page.locator("#field-switcher");
  await expect(picker).toBeVisible();
  await picker.selectOption(north.id);
  await expect(page.getByText("North plot QA", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Record visit", exact: true }).click();
  await expect(page.getByLabel("Observation", { exact: true })).toBeFocused();
  await page
    .getByLabel("Observation", { exact: true })
    .fill("North private draft");
  await picker.selectOption(south.id);
  await expect(page.getByLabel("Observation", { exact: true })).toHaveValue("");
  await page
    .getByLabel("Observation", { exact: true })
    .fill("South private draft");
  await page.reload();
  await expect(page.locator("#field-switcher")).toHaveValue(south.id);
  await expect(page.getByLabel("Observation", { exact: true })).toHaveValue(
    "South private draft",
  );
  await picker.selectOption(north.id);
  await expect(page.getByLabel("Observation", { exact: true })).toHaveValue(
    "North private draft",
  );
  await page.getByLabel("Observation", { exact: true }).fill("");

  await page.getByRole("button", { name: "Add follow-up" }).click();
  await page
    .getByLabel("What needs a follow-up?", { exact: true })
    .fill("Inspect north edge");
  await page.getByLabel("Due date", { exact: true }).fill("2027-01-12");
  await page
    .getByRole("button", { name: "Save follow-up", exact: true })
    .click();
  await expect(
    page
      .locator(".followup-item strong")
      .filter({ hasText: "Inspect north edge" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("#field-switcher")).toHaveValue(north.id);
  await expect(
    page
      .locator(".followup-item strong")
      .filter({ hasText: "Inspect north edge" }),
  ).toBeVisible();

  await page.locator("#field-switcher").selectOption(south.id);
  await expect(page.getByText("South plot QA", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Inspect north edge", { exact: true }),
  ).toHaveCount(0);
  await page.locator("#field-switcher").selectOption(north.id);
  await page.getByRole("button", { name: /Manage Inspect north edge/ }).click();
  await page.getByLabel("New due date").fill("2027-01-15");
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  await page.reload();
  await expect(page.locator(".followup-item time")).toHaveAttribute(
    "datetime",
    "2027-01-15",
  );
  await page.getByRole("button", { name: /Manage Inspect north edge/ }).click();
  await page
    .getByLabel(/Completion note/)
    .fill("Leaves recovered on the north side");
  await page
    .getByRole("button", { name: "Complete follow-up", exact: true })
    .click();
  await expect(page.getByText("Completed follow-ups (1)")).toBeVisible();
  await page.reload();
  await page.getByText("Completed follow-ups (1)").click();
  await expect(
    page
      .locator(".completed-tasks .followup-item")
      .getByText("Leaves recovered on the north side", { exact: true }),
  ).toBeVisible();
});

test("field seasons, archive and export retain field history", async ({
  page,
}) => {
  await page.request.post("/api/workspace/sample", { data: {} });
  const field = await createField(page, "Season QA field", "Ludhiana, Punjab");
  await page.goto(`/#/?fieldId=${field.id}`);
  await page
    .getByLabel("Observation", { exact: true })
    .fill("Visit before the next crop season");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(
    page
      .locator(".journal")
      .getByText("Visit before the next crop season", { exact: true }),
  ).toBeVisible();
  await page.goto(`/#/fields?fieldId=${field.id}`);
  const fieldCard = page
    .locator(".field-card")
    .filter({ hasText: "Season QA field" });
  await fieldCard.getByRole("button", { name: "Start new season" }).click();
  await fieldCard.getByLabel("Season crop", { exact: true }).fill("Mustard");
  await fieldCard.getByLabel("Sowing date", { exact: true }).fill("2026-11-02");
  await fieldCard
    .getByRole("button", { name: "Save season", exact: true })
    .click();
  await expect(
    page.getByText(/Mustard season · sown 2026-11-02/),
  ).toBeVisible();
  await page.goto(`/#/?fieldId=${field.id}`);
  await expect(
    page
      .locator(".journal")
      .getByText("Visit before the next crop season", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Season filter")).toBeVisible();
  const mustardSeason = await page
    .getByLabel("Season filter")
    .locator("option")
    .filter({ hasText: "Mustard" })
    .getAttribute("value");
  expect(mustardSeason).toBeTruthy();
  await page.getByLabel("Season filter").selectOption(mustardSeason!);
  await expect(page.getByText(/No visits match these filters/)).toBeVisible();
  await page.getByLabel("Season filter").selectOption("");
  await expect(
    page
      .locator(".journal")
      .getByText("Visit before the next crop season", { exact: true }),
  ).toBeVisible();
  await page.goto(`/#/fields?fieldId=${field.id}`);
  await fieldCard
    .getByRole("button", { name: "Archive field", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Show archived fields", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Season QA field" }),
  ).toBeVisible();
  await page
    .locator(".field-card")
    .filter({ hasText: "Season QA field" })
    .getByRole("button", { name: "Restore field", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Show active fields", exact: true })
    .click();
  await page.goto(`/#/?fieldId=${field.id}`);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export records" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.(csv|json)$/i);
});

test("weather failure does not block field notes", async ({ page }) => {
  await page.request.post("/api/workspace/sample", { data: {} });
  await page.route("**/api/workspace/weather*", (route) =>
    route.fulfill({ status: 503, json: { error: "Weather unavailable" } }),
  );
  await page.goto("/");
  await expect(
    page.getByText("Weather is unavailable right now.", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Observation", { exact: true })
    .fill("Visit saved during outage");
  await page
    .getByRole("button", { name: "Save observation", exact: true })
    .click();
  await expect(
    page
      .locator(".journal")
      .getByText("Visit saved during outage", { exact: true }),
  ).toBeVisible();
});

test("adding a field requires confirmation of a searched location", async ({
  page,
}) => {
  await page.route("**/api/locations*", (route) =>
    route.fulfill({
      json: {
        results: [
          {
            name: "Moga",
            admin1: "Punjab",
            country: "India",
            latitude: 30.82,
            longitude: 75.17,
            timezone: "Asia/Kolkata",
          },
        ],
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Add your first field" }).click();
  await page.getByLabel("Field name", { exact: true }).fill("Moga wheat");
  await page.getByLabel("Crop", { exact: true }).fill("Wheat");
  await page.getByLabel("Find location", { exact: true }).fill("Moga");
  await page.getByRole("button", { name: "Search locations" }).click();
  await page.getByRole("button", { name: /Moga, Punjab, India/ }).click();
  const confirmation = page.getByLabel("I confirm this location");
  await expect(confirmation).not.toBeChecked();
  await page.getByRole("button", { name: "Save field" }).click();
  await expect(page.locator(".field-editor [role=alert]").last()).toContainText(
    "Confirm the selected",
  );
  await confirmation.check();
  await page.getByRole("button", { name: "Save field" }).click();
  await expect(page.getByRole("heading", { name: "Moga wheat" })).toBeVisible();
});

test("leaf concern can be saved as a journal visit", async ({ page }) => {
  await page.request.post("/api/workspace/sample", { data: {} });
  await page.goto("/");
  await page.getByRole("link", { name: "Check leaf symptoms" }).click();
  await page.locator('input[value="white-patches"]').check();
  await page.getByRole("button", { name: "See possible matches" }).click();
  await page
    .getByLabel("Review what you found")
    .fill("White patches on two leaves; inspect again tomorrow.");
  await page
    .getByRole("button", { name: "Save leaf concern to journal" })
    .click();
  await expect(
    page.getByText("Leaf concern saved to your journal.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Return to field journal" }).click();
  await expect(page.locator(".journal li")).toContainText(
    "White patches on two leaves; inspect again tomorrow.",
  );
  await page.reload();
  await expect(page.locator(".journal li")).toContainText(
    "White patches on two leaves; inspect again tomorrow.",
  );
});

test("photo upload rejection keeps the visit note and saved photos compare after reload", async ({
  page,
}) => {
  await page.request.post("/api/workspace/sample", { data: {} });
  await page.goto("/");
  await page
    .getByLabel("Observation", { exact: true })
    .fill("Note remains when an upload is rejected");
  await page.getByRole("button", { name: "Save observation" }).click();
  const firstVisit = page
    .locator(".journal li")
    .filter({ hasText: "Note remains when an upload is rejected" });
  await firstVisit.getByText("Add a visit photo").click();
  await firstVisit
    .getByLabel("Photo")
    .setInputFiles({
      name: "bad.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not an image"),
    });
  await expect(firstVisit.getByRole("alert")).toContainText(
    /JPEG, PNG, or WebP/,
  );
  await expect(
    firstVisit.getByText("Note remains when an upload is rejected"),
  ).toBeVisible();

  const photo = resolve("src/assets/field-studio-wheat.webp");
  await firstVisit.getByLabel("Photo").setInputFiles(photo);
  await firstVisit.getByLabel("Description").fill("North leaf close-up");
  await firstVisit.getByRole("button", { name: "Save photo" }).click();
  await expect(firstVisit.getByRole("alert")).toHaveCount(0);
  await expect(
    firstVisit.locator("img[alt='North leaf close-up']"),
  ).toBeVisible();

  await page
    .getByLabel("Observation", { exact: true })
    .fill("Second visit photo");
  await page.getByRole("button", { name: "Save observation" }).click();
  const secondVisit = page
    .locator(".journal li")
    .filter({ hasText: "Second visit photo" });
  await secondVisit.getByText("Add a visit photo").click();
  await secondVisit.getByLabel("Photo").setInputFiles(photo);
  await secondVisit.getByLabel("Description").fill("North leaf one week later");
  await secondVisit.getByRole("button", { name: "Save photo" }).click();
  await page.reload();
  await expect(
    page.getByRole("img", { name: "North leaf close-up" }).first(),
  ).toBeVisible();
  await page.getByText("Compare visit photos (2)").click();
  await expect(page.getByLabel("First visit")).toBeVisible();
  await expect(page.getByLabel("Second visit")).toBeVisible();
  await expect(
    page.locator(".photo-comparison").getByRole("img", { name: "North leaf one week later" }),
  ).toBeVisible();
});

test("expanded field, task, and symptom controls have no automated accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add your first field" }).click();
  let scan = await new AxeBuilder({ page })
    .include(".field-app")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
  await page.request.post("/api/workspace/sample", { data: {} });
  await page.goto("/");
  await page.getByRole("button", { name: "Add follow-up" }).click();
  scan = await new AxeBuilder({ page })
    .include(".field-app")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
  await page.getByRole("link", { name: "Check leaf symptoms" }).click();
  scan = await new AxeBuilder({ page })
    .include(".field-app")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
});
