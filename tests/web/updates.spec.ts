import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { workerScript } from "../../apps/web/server/pwa/worker";

import { openSyncActions } from "./sync-disclosure";
test("waiting app update protects pending records and preserves them after activation", async ({
  browser,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Worker lifecycle is independent of viewport",
  );
  test.setTimeout(60000);
  let revision = 1,
    pausePush = false;
  // A loopback proxy changes the worker version without modifying source or restarting Next.
  const proxy = createServer(async (request, response) => {
    try {
      if (request.url === "/sw.js") {
        response.writeHead(200, {
          "Content-Type": "application/javascript",
          "Cache-Control": "no-store",
          "Service-Worker-Allowed": "/",
        });
        response.end(workerScript("update-test-" + revision));
        return;
      }
      if (pausePush && request.url === "/api/sync/push") {
        response.writeHead(503, { "Content-Type": "application/json" });
        response.end('{"error":"temporary_test_outage"}');
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers))
        if (
          value &&
          !["connection", "transfer-encoding", "content-length"].includes(key)
        )
          headers.set(key, Array.isArray(value) ? value.join(",") : value);
      // Terminate the proxy origin locally; forward mutations to Next's loopback origin.
      headers.delete("host");
      if (headers.has("origin")) headers.set("origin", "http://127.0.0.1:3000");
      const upstream = await fetch("http://127.0.0.1:3000" + request.url, {
        method: request.method,
        headers,
        redirect: "manual",
        ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
      });
      const out: Record<string, string | string[]> = {};
      upstream.headers.forEach((value, key) => {
        if (
          ![
            "content-encoding",
            "content-length",
            "transfer-encoding",
            "connection",
            "set-cookie",
          ].includes(key)
        )
          out[key] = value;
      });
      if (upstream.headers.getSetCookie().length)
        out["set-cookie"] = upstream.headers.getSetCookie();
      response.writeHead(upstream.status, out);
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      response.writeHead(502);
      response.end();
    }
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const address = proxy.address();
  if (!address || typeof address === "string")
    throw new Error("No proxy address");
  const context = await browser.newContext({
    baseURL: `http://127.0.0.1:${address.port}`,
  });
  context.setDefaultTimeout(15000);
  try {
    const page = await context.newPage();
    await page.goto("/account");
    await page
      .getByRole("button", { name: "Continue as guest", exact: true })
      .click();
    await page
      .getByLabel("Field name", { exact: true })
      .fill("Update safety plot");
    await page.getByRole("button", { name: "Add field", exact: true }).click();
    await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
      timeout: 20000,
    });
    await page.waitForFunction(
      () => !!navigator.serviceWorker.controller,
      undefined,
      { timeout: 20000 },
    );
    pausePush = true;
    await page
      .getByLabel("What did you notice?", { exact: true })
      .fill("Survives worker update");
    await page
      .getByRole("button", { name: "Save observation", exact: true })
      .click();
    await expect(page.locator(".timeline")).toContainText(
      "Survives worker update",
    );
    revision = 2;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
    });
    const update = page.getByRole("button", {
      name: "Update app",
      exact: true,
    });
    await expect(update).toBeVisible({ timeout: 20000 });
    await expect(update).toBeDisabled();
    pausePush = false;
    await openSyncActions(page);
    await page
      .getByRole("button", { name: "Sync now", exact: true })
      .first()
      .click();
    await expect(page.locator(".sync-banner > strong")).toHaveText("Synced", {
      timeout: 20000,
    });
    await expect(update).toBeEnabled();
    await update.click();
    await expect(page.locator(".timeline")).toContainText(
      "Survives worker update",
      { timeout: 20000 },
    );
    await expect
      .poll(() => page.evaluate(() => caches.keys()))
      .toEqual(["cropcare-shell-update-test-2"]);
    expect(
      (await (await page.request.get("/api/observations")).json()).items.filter(
        (item: { note: string }) => item.note === "Survives worker update",
      ),
    ).toHaveLength(1);
  } finally {
    await context.close().catch(() => {});
    proxy.closeAllConnections();
    await new Promise<void>((resolve) => proxy.close(() => resolve()));
  }
});
