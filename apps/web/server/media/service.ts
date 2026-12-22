import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "../db";
import { lockOwner } from "../services/core";
import {
  readPrivate,
  putPrivate,
  signedUpload,
  deletePrivate,
} from "./storage";
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const mediaRequest = z
  .object({
    contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    sizeBytes: z.number().int().min(1).max(MAX_IMAGE_BYTES),
    observationId: z.uuid().optional(),
  })
  .strict();
export async function allocateMedia(ownerId: string, input: unknown) {
  const data = mediaRequest.parse(input);
  return prisma.$transaction(async (tx) => {
    await lockOwner(tx, ownerId);
    if (data.observationId) {
      const observation = await tx.observation.findFirst({
        where: { id: data.observationId, ownerId, deletedAt: null },
        include: { season: true },
      });
      if (!observation || observation.season?.status === "closed")
        throw new Error("not_found");
    }
    // Allocation is bounded independently of login throttling.
    const pending = await tx.mediaAsset.count({
      where: {
        ownerId,
        status: "pending",
        createdAt: { gt: new Date(Date.now() - 3_600_000) },
      },
    });
    if (pending >= 50) throw new Error("rate_limited");
    const id = randomUUID();
    return tx.mediaAsset.create({
      data: {
        id,
        ownerId,
        ...data,
        storageKey: `${ownerId}/${id}`,
        expiresAt: new Date(Date.now() + 300_000),
      },
    });
  });
}
export async function ownedMedia(ownerId: string, id: string) {
  const asset = await prisma.mediaAsset.findFirst({
    where: { id: z.uuid().parse(id), ownerId, deletedAt: null },
  });
  if (!asset) throw new Error("not_found");
  if (
    asset.observationId &&
    !(await prisma.observation.findFirst({
      where: { id: asset.observationId, ownerId, deletedAt: null },
    }))
  )
    throw new Error("not_found");
  return asset;
}
export async function uploadMedia(
  ownerId: string,
  id: string,
  request: Request,
) {
  const asset = await ownedMedia(ownerId, id);
  if (
    asset.status !== "pending" ||
    !asset.expiresAt ||
    asset.expiresAt < new Date()
  )
    throw new Error("expired_upload");
  if (request.headers.get("content-type")?.split(";")[0] !== asset.contentType)
    throw new Error("invalid_media");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("invalid_media");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    length += next.value.byteLength;
    if (length > asset.sizeBytes || length > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error("invalid_media");
    }
    chunks.push(next.value);
  }
  if (length !== asset.sizeBytes) throw new Error("invalid_media");
  const bytes = Buffer.concat(chunks);
  // The upstream signed URL never leaves this same-origin, owner-checked proxy.
  await prisma.$transaction(
    async (tx) => {
      await lockOwner(tx, ownerId);
      const current = await tx.mediaAsset.findFirst({
        where: {
          id,
          ownerId,
          status: "pending",
          deletedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!current) throw new Error("expired_upload");
      const url = await signedUpload(
        current.storageKey + ".pending",
        current.contentType,
        bytes,
      );
      const result = await fetch(url, {
        method: "PUT",
        headers: {
          "content-type": current.contentType,
          "content-length": String(length),
        },
        body: bytes,
        signal: AbortSignal.timeout(20000),
      });
      if (!result.ok) throw new Error("storage_unavailable");
    },
    { timeout: 30000 },
  );
}
export async function validateImage(bytes: Uint8Array, contentType: string) {
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES)
    throw new Error("invalid_media");
  const image = sharp(bytes, { limitInputPixels: 40_000_000, animated: false });
  const metadata = await image.metadata();
  const actual = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }[
    metadata.format as "jpeg" | "png" | "webp"
  ];
  if (
    !actual ||
    actual !== contentType ||
    !metadata.width ||
    !metadata.height ||
    (metadata.pages ?? 1) > 1
  )
    throw new Error("invalid_media");
  // Re-encoding decodes content and strips metadata, including GPS/EXIF.
  return image
    .rotate()
    .resize({
      width: 1600,
      height: 1600,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85 })
    .toBuffer();
}
export async function finalizeMedia(ownerId: string, id: string) {
  await ownedMedia(ownerId, id);
  const ready = await prisma.$transaction(
    async (tx) => {
      await lockOwner(tx, ownerId);
      const asset = await tx.mediaAsset.findFirst({
        where: { id, ownerId, deletedAt: null },
      });
      if (!asset) throw new Error("not_found");
      if (asset.status === "ready") return asset;
      if (!asset.expiresAt || asset.expiresAt < new Date())
        throw new Error("expired_upload");
      if (asset.observationId) {
        const observation = await tx.observation.findFirst({
          where: { id: asset.observationId, ownerId, deletedAt: null },
          include: { season: true },
        });
        if (!observation || observation.season?.status === "closed")
          throw new Error("not_found");
      }
      const bytes = await readPrivate(asset.storageKey + ".pending");
      if (bytes.length !== asset.sizeBytes) throw new Error("invalid_media");
      const sanitized = await validateImage(bytes, asset.contentType);
      await putPrivate(asset.storageKey, sanitized, "image/jpeg");
      if (asset.observationId)
        await tx.observation.update({
          where: { id: asset.observationId },
          data: { photoPending: false, version: { increment: 1 } },
        });
      return tx.mediaAsset.update({
        where: { id },
        data: {
          status: "ready",
          contentType: "image/jpeg",
          sizeBytes: sanitized.length,
          version: { increment: 1 },
        },
      });
    },
    { timeout: 30000 },
  );
  await deletePrivate(ready.storageKey + ".pending").catch(() => undefined);
  return ready;
}
