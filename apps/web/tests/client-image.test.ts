import { afterEach, expect, it, vi } from "vitest";
import { prepareObservationImage } from "../lib/media/client";
afterEach(() => vi.unstubAllGlobals());
it("rejects non-images and oversized input before decoding", async () => {
  const decode = vi.fn();
  vi.stubGlobal("createImageBitmap", decode);
  await expect(
    prepareObservationImage(
      new File(["text"], "x.txt", { type: "text/plain" }),
    ),
  ).rejects.toThrow();
  await expect(
    prepareObservationImage({
      size: 26 * 1024 * 1024,
      type: "image/jpeg",
    } as File),
  ).rejects.toThrow("image_too_large");
  expect(decode).not.toHaveBeenCalled();
});
it("bounds decoded pixels and closes the bitmap", async () => {
  const close = vi.fn();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({ width: 10000, height: 5000, close }),
  );
  await expect(
    prepareObservationImage(new File(["x"], "x.jpg", { type: "image/jpeg" })),
  ).rejects.toThrow("image_dimensions_too_large");
  expect(close).toHaveBeenCalledOnce();
});
it("re-encodes only decoded pixels into a scaled image and closes resources", async () => {
  const close = vi.fn(),
    drawImage = vi.fn();
  const bitmap = { width: 4000, height: 2000, close };
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
  const output = new Blob(["sanitized pixels"], { type: "image/jpeg" });
  const encode = vi.fn((callback: (blob: Blob) => void) => callback(output));
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage }),
    toBlob: encode,
  };
  vi.stubGlobal("document", { createElement: () => canvas });
  const result = await prepareObservationImage(
    new File(["source EXIF GPS"], "private-name.jpg", { type: "image/jpeg" }),
  );
  expect(canvas.width).toBe(1920);
  expect(canvas.height).toBe(960);
  expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1920, 960);
  expect(result.fileName).toBe("observation.jpg");
  expect(await result.blob.text()).toBe("sanitized pixels");
  expect(encode).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.82);
  expect(close).toHaveBeenCalledOnce();
});
