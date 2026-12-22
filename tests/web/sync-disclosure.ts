import { type Page } from "@playwright/test";

export async function openSyncActions(page: Page) {
  const details = page.locator("details.storage-help");
  if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await details.locator("summary").click();
  }
}
