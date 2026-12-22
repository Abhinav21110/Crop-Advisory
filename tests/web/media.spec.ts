import { test, expect } from "@playwright/test";
import sharp from "sharp";
const origin = "http://127.0.0.1:3000",
  headers = { Origin: origin };
test("real HTTP media upload and private retrieval preserve the owned observation", async ({
  playwright,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "HTTP byte-transfer checks are viewport-independent",
  );
  const owner = await playwright.request.newContext({ baseURL: origin }),
    other = await playwright.request.newContext({ baseURL: origin });
  try {
    for (const client of [owner, other])
      expect((await client.post("/api/auth/guest", { headers })).ok()).toBe(
        true,
      );
    const field = await (
      await owner.post("/api/fields", {
        headers,
        data: { name: "Private photo field" },
      })
    ).json();
    const bytes = await sharp({
      create: { width: 30, height: 20, channels: 3, background: "green" },
    })
      .png()
      .toBuffer();
    const asset = await (
      await owner.post("/api/media/upload-url", {
        headers,
        data: { contentType: "image/png", sizeBytes: bytes.length },
      })
    ).json();
    expect(asset.uploadUrl).toMatch(/^\/api\/media\//);
    expect(
      (
        await other.put(asset.uploadUrl, {
          headers: { ...headers, "Content-Type": "image/png" },
          data: bytes,
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await owner.put(asset.uploadUrl, {
          headers: { ...headers, "Content-Type": "image/png" },
          data: bytes,
        })
      ).ok(),
    ).toBe(true);
    expect((await owner.get(`/api/media/${asset.id}`)).status()).toBe(404);
    const finalized = await owner.post(`/api/media/${asset.id}/finalize`, {
      headers,
      data: {},
    });
    expect(finalized.ok()).toBe(true);
    expect(
      (
        await owner.post(`/api/media/${asset.id}/finalize`, {
          headers,
          data: {},
        })
      ).ok(),
    ).toBe(true);
    const visit = await owner.post("/api/observations", {
      headers,
      data: { fieldId: field.id, mediaId: asset.id },
    });
    expect(visit.status()).toBe(201);
    const image = await owner.get(`/api/media/${asset.id}`);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/jpeg");
    expect(image.headers()["cache-control"]).toContain("no-store");
    expect(image.headers()["x-content-type-options"]).toBe("nosniff");
    expect((await sharp(await image.body()).metadata()).width).toBe(30);
    expect((await other.get(`/api/media/${asset.id}`)).status()).toBe(404);
    expect(
      (
        await owner.put(asset.uploadUrl, {
          headers: { ...headers, "Content-Type": "image/png" },
          data: bytes,
        })
      ).status(),
    ).toBe(410);
  } finally {
    await owner.dispose();
    await other.dispose();
  }
});
