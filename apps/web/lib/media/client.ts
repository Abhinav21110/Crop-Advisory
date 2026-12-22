// Keep the encoded upload below Vercel's 4.5 MB function request limit.
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = 1920;
/** Decode/re-encode pixels so stored upload bytes omit source metadata. */
export async function prepareObservationImage(
  file: File,
): Promise<{ blob: Blob; mimeType: string; fileName: string }> {
  if (file.size > 25 * 1024 * 1024) throw new Error("image_too_large");
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file");
  if (typeof createImageBitmap !== "function")
    throw new Error("Image processing is unavailable in this browser");
  const bitmap = await createImageBitmap(file);
  if (bitmap.width * bitmap.height > 40_000_000) {
    bitmap.close();
    throw new Error("image_dimensions_too_large");
  }
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not process image");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const [type, quality] of [
      ["image/jpeg", 0.82],
      ["image/jpeg", 0.68],
      ["image/webp", 0.72],
    ] as const) {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value
              ? resolve(value)
              : reject(new Error("Could not encode image")),
          type,
          quality,
        ),
      );
      if (blob.size <= MAX_BYTES)
        return {
          blob,
          mimeType: blob.type,
          fileName: `observation.${blob.type === "image/webp" ? "webp" : "jpg"}`,
        };
    }
    throw new Error(
      "Image is still too large after compression (maximum 4 MB)",
    );
  } finally {
    bitmap.close();
  }
}
