/** Read-only SQLite extraction, deterministic IDs and additive Postgres import. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { prisma } from "../apps/web/server/db";
import { putPrivate, deletePrivate } from "../apps/web/server/media/storage";
import { validateImage } from "../apps/web/server/media/service";
import { z } from "zod";
import type { Prisma } from "../apps/web/generated/prisma/client";
type LegacyRow = Record<string, unknown> & { id: string };
type Photo = {
  observation_id: string;
  imageBase64: string;
  content_type?: string;
  description?: string;
  created_at: string;
};
export type Snapshot = {
  workspaceId: string;
  schemaVersion: number;
  fields: LegacyRow[];
  seasons: LegacyRow[];
  observations: LegacyRow[];
  tasks: LegacyRow[];
  photos: Photo[];
};
export function stableId(value: string) {
  const bytes = createHash("sha256").update(value).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 15) | 128;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function json(row: LegacyRow): Record<string, unknown> {
  return typeof row.data === "string" ? JSON.parse(row.data) : {};
}
function date(value: unknown): Date | undefined {
  if (typeof value !== "string" || !value) return;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) throw new Error("Invalid legacy date");
  return parsed;
}
export async function importSnapshot(
  snapshot: Snapshot,
  ownerId: string,
  apply: boolean,
) {
  if (!(await prisma.user.findUnique({ where: { id: ownerId } })))
    throw new Error("Destination owner not found");
  const namespace = `sqlite:${snapshot.workspaceId}`;
  const mappings = new Map<string, string>();
  const id = (kind: string, key: string) =>
    mappings.get(`${kind}:${key}`) ??
    stableId(`${namespace}:${ownerId}:${kind}:${key}`);
  const counts = {
    fields: snapshot.fields.length,
    seasons: snapshot.seasons.length,
    observations: snapshot.observations.length,
    tasks: snapshot.tasks.length,
    photos: snapshot.photos.length,
    created: 0,
    skipped: 0,
    archivedPhotos: 0,
  };
  // Validate source references before any write. Never silently attach a missing link elsewhere.
  const fieldKeys = new Set(snapshot.fields.map((field) => field.id));
  for (const observation of snapshot.observations)
    if (observation.field_id && !fieldKeys.has(String(observation.field_id)))
      throw new Error("Observation references an absent field");
  for (const task of snapshot.tasks)
    if (!fieldKeys.has(String(task.field_id)))
      throw new Error("Task references an absent field");
  if (snapshot.observations.length && !snapshot.fields.length)
    throw new Error("Observations have no field");
  for (const field of snapshot.fields) {
    const data = json(field);
    z.string()
      .min(1)
      .max(120)
      .parse(data.name ?? "Imported field");
    if (data.crop) z.string().max(100).parse(data.crop);
    date(data.sowingDate);
  }
  for (const observation of snapshot.observations) {
    z.string()
      .max(2000)
      .parse(observation.note ?? "");
    if (!date(observation.created_at))
      throw new Error("Observation has no valid date");
  }
  for (const task of snapshot.tasks) {
    z.string().min(1).max(160).parse(task.title);
    date(task.due_date);
  }
  const sourceSeasons = new Map(
    snapshot.seasons.map((season) => [season.id, season]),
  );
  for (const season of snapshot.seasons) {
    if (!fieldKeys.has(String(season.field_id)))
      throw new Error("Season references an absent field");
    const data = json(season);
    z.string()
      .min(1)
      .max(100)
      .parse(data.crop ?? "Unspecified");
    date(data.sowingDate);
    const field = json(
      snapshot.fields.find((item) => item.id === String(season.field_id))!,
    );
    if (
      !field.seasonId &&
      snapshot.seasons.filter((item) => item.field_id === season.field_id)
        .length > 1
    )
      throw new Error(
        "Multiple legacy seasons need an explicit current season",
      );
  }
  for (const observation of snapshot.observations) {
    if (!observation.field_id && snapshot.fields.length !== 1)
      throw new Error("Observation has no unambiguous field");
    if (observation.season_id) {
      const season = sourceSeasons.get(String(observation.season_id));
      if (!season || season.field_id !== observation.field_id)
        throw new Error(
          "Observation references an absent or different-field season",
        );
    }
  }
  if (!apply)
    return {
      dryRun: true,
      namespace,
      counts,
      note: "No Postgres or storage records changed. Original JSON and photo bytes are retained on apply; invalid photos are archived privately rather than displayed.",
    };
  const uploadedKeys: string[] = [];
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id=${ownerId}::uuid FOR UPDATE`;
        const receipts = await tx.legacyImportReceipt.findMany({
          where: { ownerId, namespace },
          select: { recordKey: true, payload: true },
        });
        for (const receipt of receipts) {
          const payload = receipt.payload;
          if (
            payload &&
            !Array.isArray(payload) &&
            typeof payload === "object" &&
            typeof payload.targetId === "string"
          )
            mappings.set(receipt.recordKey, z.uuid().parse(payload.targetId));
        }
        const existing = new Set(receipts.map((row) => row.recordKey));
        async function record(
          kind: string,
          key: string,
          payload: unknown,
          create: () => Promise<unknown>,
        ) {
          const recordKey = `${kind}:${key}`;
          if (existing.has(recordKey)) {
            counts.skipped++;
            return;
          }
          await create();
          await tx.legacyImportReceipt.create({
            data: {
              id: id("receipt", recordKey),
              ownerId,
              namespace,
              recordKey,
              payload: {
                ...(payload as Record<string, Prisma.InputJsonValue>),
                targetId: id(kind, key),
              },
            },
          });
          counts.created++;
        }
        const seasonIds = new Map<string, string>();
        const seasonFields = new Map<string, string>();
        for (const field of snapshot.fields) {
          const data = json(field);
          await record("field", field.id, field, () =>
            tx.field.create({
              data: {
                id: id("field", field.id),
                ownerId,
                name: String(data.name ?? "Imported field"),
                crop: typeof data.crop === "string" ? data.crop : undefined,
                locationLabel:
                  typeof data.location === "string" ? data.location : undefined,
                deletedAt: data.archivedAt
                  ? date(data.archivedAt)
                  : data.archived === true
                    ? new Date()
                    : undefined,
              },
            }),
          );
          // v0 fields embed their original crop season. Keep a stable separate season.
          if (
            !snapshot.seasons.some(
              (season) => String(season.field_id) === field.id,
            ) &&
            data.crop
          ) {
            const seasonKey = String(data.seasonId ?? `embedded:${field.id}`);
            seasonIds.set(seasonKey, id("season", seasonKey));
            seasonFields.set(seasonKey, field.id);
            await record("season", seasonKey, data, () =>
              tx.season.create({
                data: {
                  id: id("season", seasonKey),
                  ownerId,
                  fieldId: id("field", field.id),
                  crop: String(data.crop),
                  sowingDate: date(data.sowingDate),
                },
              }),
            );
          }
        }
        for (const season of snapshot.seasons) {
          if (!fieldKeys.has(String(season.field_id)))
            throw new Error("Season references an absent field");
          const data = json(season);
          const fieldData = json(
            snapshot.fields.find(
              (field) => field.id === String(season.field_id),
            )!,
          );
          if (
            !fieldData.seasonId &&
            snapshot.seasons.filter((item) => item.field_id === season.field_id)
              .length > 1
          )
            throw new Error(
              "Multiple legacy seasons need an explicit current season",
            );
          const historical =
            !!data.closedAt ||
            (!!fieldData.seasonId && fieldData.seasonId !== season.id);
          seasonIds.set(season.id, id("season", season.id));
          seasonFields.set(season.id, String(season.field_id));
          await record("season", season.id, season, () =>
            tx.season.create({
              data: {
                id: id("season", season.id),
                ownerId,
                fieldId: id("field", String(season.field_id)),
                crop: String(data.crop ?? "Unspecified"),
                sowingDate: date(data.sowingDate),
                status: historical ? "closed" : "active",
                closedAt: date(data.closedAt),
              },
            }),
          );
        }
        for (const observation of snapshot.observations) {
          const fieldKey = String(
            observation.field_id ?? snapshot.fields[0]!.id,
          );
          const data = json(
            snapshot.fields.find((field) => field.id === fieldKey)!,
          );
          const seasonKey = String(
            observation.season_id ?? data.seasonId ?? `embedded:${fieldKey}`,
          );
          if (
            observation.season_id &&
            (!seasonIds.has(seasonKey) ||
              seasonFields.get(seasonKey) !== fieldKey)
          )
            throw new Error(
              "Observation references an absent or different-field season",
            );
          await record("observation", observation.id, observation, () =>
            tx.observation.create({
              data: {
                id: id("observation", observation.id),
                ownerId,
                fieldId: id("field", fieldKey),
                seasonId: seasonIds.get(seasonKey),
                note: String(observation.note ?? "") || null,
                observedAt: date(observation.created_at)!,
                createdAt: date(observation.created_at)!,
              },
            }),
          );
        }
        for (const task of snapshot.tasks)
          await record("task", task.id, task, () =>
            tx.task.create({
              data: {
                id: id("task", task.id),
                ownerId,
                fieldId: id("field", String(task.field_id)),
                title: String(task.title),
                dueDate: date(task.due_date),
                completedAt: date(task.completed_at),
              },
            }),
          );
        const observationKeys = new Set(
          snapshot.observations.map((row) => row.id),
        );
        for (const photo of snapshot.photos) {
          if (!observationKeys.has(photo.observation_id))
            throw new Error("Photo references an absent observation");
          const { imageBase64, ...metadata } = photo;
          const archiveKey = `${ownerId}/legacy/${id("media", photo.observation_id)}.original`;
          const receipt = {
            ...metadata,
            archiveKey,
            status: "archived",
            sha256: createHash("sha256")
              .update(Buffer.from(imageBase64, "base64"))
              .digest("hex"),
          };
          await record("photo", photo.observation_id, receipt, async () => {
            const bytes = Buffer.from(imageBase64, "base64");
            const key = `${ownerId}/legacy/${id("media", photo.observation_id)}`;
            // Exact originals remain private and referenced by the migration receipt.
            await putPrivate(archiveKey, bytes, "application/octet-stream");
            uploadedKeys.push(archiveKey);
            let sanitized: Buffer;
            const detected =
              bytes[0] === 0xff
                ? "image/jpeg"
                : bytes[0] === 0x89
                  ? "image/png"
                  : "image/webp";
            try {
              sanitized = await validateImage(
                bytes,
                photo.content_type ?? detected,
              );
            } catch {
              counts.archivedPhotos++;
              return;
            }
            await putPrivate(key, sanitized, "image/jpeg");
            uploadedKeys.push(key);
            receipt.status = "ready";
            await tx.mediaAsset.create({
              data: {
                id: id("media", photo.observation_id),
                ownerId,
                observationId: id("observation", photo.observation_id),
                storageKey: key,
                contentType: "image/jpeg",
                sizeBytes: sanitized.length,
                status: "ready",
                createdAt: date(photo.created_at),
              },
            });
          });
        }
        return { dryRun: false, namespace, counts };
      },
      { timeout: 120_000 },
    );
  } catch (error) {
    await Promise.allSettled(uploadedKeys.map(deletePrivate));
    throw error;
  }
}
async function main() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const args = process.argv.slice(2);
  const value = (name: string) => {
    const index = args.indexOf(name);
    return index < 0 ? undefined : args[index + 1];
  };
  const source = value("--source"),
    owner = value("--owner"),
    workspace = value("--workspace"),
    apply = args.includes("--apply"),
    backup = value("--backup");
  if (!source || !owner || !workspace || (apply && !backup))
    throw new Error(
      "Use --source SQLITE --workspace ID --owner UUID [--apply --backup NEW_PATH]",
    );
  if (backup && existsSync(backup))
    throw new Error(
      "Backup must be a new path; existing backups are never overwritten",
    );
  const snapshot: Snapshot = JSON.parse(
    execFileSync(
      "python3",
      [
        resolve("scripts/read-legacy.py"),
        resolve(source),
        workspace,
        ...(apply ? [resolve(backup!)] : []),
      ],
      { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
    ),
  );
  console.log(
    JSON.stringify(await importSnapshot(snapshot, owner, apply), null, 2),
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  main()
    .catch((error) => {
      console.error(error instanceof Error ? error.message : "Import failed");
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
