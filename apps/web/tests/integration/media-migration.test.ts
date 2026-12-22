import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "../../server/db";
import {
  allocateMedia,
  finalizeMedia,
  ownedMedia,
  uploadMedia,
} from "../../server/media/service";
import { deletePrivate, readPrivate } from "../../server/media/storage";
import { createRecord } from "../../server/services/core";
import {
  importSnapshot,
  type Snapshot,
} from "../../../../scripts/import-legacy";
const owners = [randomUUID(), randomUUID()];
const keys: string[] = [];
beforeAll(async () => {
  for (const id of owners)
    await prisma.user.create({ data: { id, isGuest: true } });
});
afterAll(async () => {
  await Promise.allSettled(keys.map(deletePrivate));
  const where = { ownerId: { in: owners } };
  await prisma.mediaAsset.deleteMany({ where });
  await prisma.timelineEntry.deleteMany({ where });
  await prisma.task.deleteMany({ where });
  await prisma.concern.deleteMany({ where });
  await prisma.observation.deleteMany({ where });
  await prisma.season.deleteMany({ where });
  await prisma.field.deleteMany({ where });
  await prisma.legacyImportReceipt.deleteMany({ where });
  await prisma.user.deleteMany({ where: { id: { in: owners } } });
  await prisma.$disconnect();
});
const a = owners[0]!,
  b = owners[1]!;
async function uploaded(bytes: Buffer, type: string) {
  const asset = await allocateMedia(a, {
    contentType: type,
    sizeBytes: bytes.length,
  });
  keys.push(asset.storageKey, asset.storageKey + ".pending");
  await uploadMedia(
    a,
    asset.id,
    new Request("http://localhost/upload", {
      method: "PUT",
      headers: { "content-type": type },
      body: bytes,
    }),
  );
  return asset;
}
describe("real private S3 and migration", () => {
  it("stores uploads privately, decodes images and enforces owner boundaries", async () => {
    const bytes = await sharp({
      create: { width: 2000, height: 1000, channels: 3, background: "green" },
    })
      .png()
      .toBuffer();
    const asset = await uploaded(bytes, "image/png");
    await expect(ownedMedia(b, asset.id)).rejects.toThrow("not_found");
    await expect(finalizeMedia(b, asset.id)).rejects.toThrow("not_found");
    const ready = await finalizeMedia(a, asset.id);
    expect(ready.status).toBe("ready");
    const image = await readPrivate(ready.storageKey);
    const meta = await sharp(image).metadata();
    expect(meta.width).toBe(1600);
    expect(meta.exif).toBeUndefined();
    const field = await createRecord("field", a, { name: "Photo only" });
    const observation = await createRecord("observation", a, {
      fieldId: field.id,
      mediaId: asset.id,
    });
    expect(observation.note).toBeNull();
    await expect(
      createRecord("observation", a, { fieldId: field.id, mediaId: asset.id }),
    ).rejects.toThrow("invalid_reference");
    const anonymous = await fetch(
      `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}/${asset.storageKey}`,
    );
    expect(anonymous.status).toBe(403);
  });
  it("rejects invalid bytes, declared sizes and expired allocations", async () => {
    await expect(
      allocateMedia(a, { contentType: "image/svg+xml", sizeBytes: 12 }),
    ).rejects.toThrow();
    await expect(
      allocateMedia(a, {
        contentType: "image/png",
        sizeBytes: 9 * 1024 * 1024,
      }),
    ).rejects.toThrow();
    const asset = await uploaded(Buffer.from("not an image"), "image/png");
    await expect(finalizeMedia(a, asset.id)).rejects.toThrow();
    await prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { expiresAt: new Date(0) },
    });
    await expect(
      uploadMedia(
        a,
        asset.id,
        new Request("http://localhost/upload", {
          method: "PUT",
          headers: { "content-type": "image/png" },
          body: Buffer.from("not an image"),
        }),
      ),
    ).rejects.toThrow("expired_upload");
  });
  it("dry-runs and repeat-imports Unicode records without duplicating or overwriting edits", async () => {
    const snapshot: Snapshot = {
      workspaceId: randomUUID(),
      schemaVersion: 0,
      fields: [
        {
          id: "f",
          data: JSON.stringify({
            name: "दक्षिण खेत",
            crop: "Wheat",
            sowingDate: "2026-11-01",
          }),
        },
      ],
      seasons: [],
      observations: [
        {
          id: "o",
          note: "पत्तियों को फिर से देखें।",
          created_at: "2026-12-21T07:30:00Z",
        },
      ],
      tasks: [],
      photos: [],
    };
    const before = await prisma.field.count({ where: { ownerId: a } });
    const dry = await importSnapshot(snapshot, a, false);
    expect(dry.dryRun).toBe(true);
    expect(await prisma.field.count({ where: { ownerId: a } })).toBe(before);
    const first = await importSnapshot(snapshot, a, true);
    expect(first.counts.created).toBe(3);
    const field = await prisma.field.findFirstOrThrow({
      where: { ownerId: a, name: "दक्षिण खेत" },
    });
    await prisma.field.update({
      where: { id: field.id },
      data: { name: "Farmer edited" },
    });
    const second = await importSnapshot(snapshot, a, true);
    expect(second.counts.created).toBe(0);
    expect(second.counts.skipped).toBe(3);
    expect(
      (await prisma.field.findUniqueOrThrow({ where: { id: field.id } })).name,
    ).toBe("Farmer edited");
    expect(
      await prisma.observation.count({
        where: { ownerId: a, note: "पत्तियों को फिर से देखें।" },
      }),
    ).toBe(1);
  });
  it("preserves exact invalid photo bytes in a discoverable private archive", async () => {
    const snapshot: Snapshot = {
      workspaceId: randomUUID(),
      schemaVersion: 0,
      fields: [{ id: "f", data: JSON.stringify({ name: "Archived photo" }) }],
      seasons: [],
      observations: [
        { id: "o", note: "Old photo", created_at: "2026-12-21T07:30:00Z" },
      ],
      tasks: [],
      photos: [
        {
          observation_id: "o",
          imageBase64: Buffer.from([0, 1, 2, 3, 255]).toString("base64"),
          created_at: "2026-12-21T07:30:00Z",
        },
      ],
    };
    const result = await importSnapshot(snapshot, a, true);
    expect(result.counts.archivedPhotos).toBe(1);
    const receipt = await prisma.legacyImportReceipt.findFirstOrThrow({
      where: {
        ownerId: a,
        namespace: `sqlite:${snapshot.workspaceId}`,
        recordKey: "photo:o",
      },
    });
    const payload = receipt.payload as { archiveKey: string; status: string };
    keys.push(payload.archiveKey);
    expect(payload.status).toBe("archived");
    expect(Buffer.from(await readPrivate(payload.archiveKey))).toEqual(
      Buffer.from([0, 1, 2, 3, 255]),
    );
    const again = await importSnapshot(snapshot, a, true);
    expect(again.counts.created).toBe(0);
  });
  it("CLI requires a backup, keeps SQLite byte-for-byte and repeat-imports safely", async () => {
    const directory = mkdtempSync(join(tmpdir(), "cropcare-import-"));
    const source = join(directory, "source.sqlite3");
    try {
      execFileSync("python3", [
        "-c",
        "import sqlite3,sys; db=sqlite3.connect(sys.argv[1]); db.executescript(open('tests/fixtures/legacy-v0.sql').read()); db.close()",
        source,
      ]);
      const before = readFileSync(source);
      const args = [
        "--env-file=.env",
        "--import",
        "tsx",
        "scripts/import-legacy.ts",
        "--source",
        source,
        "--workspace",
        "owner-b",
        "--owner",
        a,
      ];
      const run = (extra: string[] = []) =>
        JSON.parse(
          execFileSync("node", [...args, ...extra], { encoding: "utf8" }),
        );
      expect(run().dryRun).toBe(true);
      expect(() =>
        execFileSync("node", [...args, "--apply"], { stdio: "pipe" }),
      ).toThrow();
      const first = run([
        "--apply",
        "--backup",
        join(directory, "backup.sqlite3"),
      ]);
      expect(first.counts.created).toBe(3);
      expect(readFileSync(source)).toEqual(before);
      const dump = (path: string) =>
        execFileSync(
          "python3",
          [
            "-c",
            "import sqlite3,sys;db=sqlite3.connect(sys.argv[1]);print('\\n'.join(db.iterdump()))",
            path,
          ],
          { encoding: "utf8" },
        );
      expect(dump(join(directory, "backup.sqlite3"))).toEqual(dump(source));
      const again = run([
        "--apply",
        "--backup",
        join(directory, "backup2.sqlite3"),
      ]);
      expect(again.counts.created).toBe(0);
      expect(again.counts.skipped).toBe(3);
      expect(readFileSync(source)).toEqual(before);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("preserves current and historical seasons, archive flags and source links", async () => {
    const snapshot: Snapshot = {
      workspaceId: randomUUID(),
      schemaVersion: 1,
      fields: [
        {
          id: "f",
          data: JSON.stringify({
            name: "Archived history",
            archived: true,
            seasonId: "current",
          }),
        },
      ],
      seasons: [
        {
          id: "past",
          field_id: "f",
          data: JSON.stringify({ crop: "Wheat", sowingDate: "2025-11-01" }),
        },
        {
          id: "current",
          field_id: "f",
          data: JSON.stringify({ crop: "Wheat", sowingDate: "2026-11-01" }),
        },
      ],
      observations: [
        {
          id: "old",
          field_id: "f",
          season_id: "past",
          note: "Past crop",
          created_at: "2025-12-21T07:30:00Z",
        },
        {
          id: "new",
          field_id: "f",
          season_id: "current",
          note: "Current crop",
          created_at: "2026-12-21T07:30:00Z",
        },
      ],
      tasks: [],
      photos: [],
    };
    await importSnapshot(snapshot, a, true);
    const field = await prisma.field.findFirstOrThrow({
      where: { ownerId: a, name: "Archived history" },
    });
    expect(field.deletedAt).not.toBeNull();
    const seasons = await prisma.season.findMany({
      where: { ownerId: a, fieldId: field.id },
    });
    expect(seasons.filter((s) => s.status === "active")).toHaveLength(1);
    expect(seasons.filter((s) => s.status === "closed")).toHaveLength(1);
    const old = await prisma.observation.findFirstOrThrow({
      where: { ownerId: a, fieldId: field.id, note: "Past crop" },
    });
    expect(seasons.find((s) => s.id === old.seasonId)?.status).toBe("closed");
    expect((await importSnapshot(snapshot, a, true)).counts.created).toBe(0);
  });

  it("keeps stable import mappings after guest records move to another account", async () => {
    const snapshot: Snapshot = {
      workspaceId: randomUUID(),
      schemaVersion: 0,
      fields: [
        {
          id: "f",
          data: JSON.stringify({ name: "Transferred import", crop: "Wheat" }),
        },
      ],
      seasons: [],
      observations: [
        {
          id: "o1",
          note: "Before account import",
          created_at: "2026-12-21T07:30:00Z",
        },
      ],
      tasks: [],
      photos: [],
    };
    await importSnapshot(snapshot, a, true);
    const field = await prisma.field.findFirstOrThrow({
      where: { ownerId: a, name: "Transferred import" },
    });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET CONSTRAINTS ALL DEFERRED`;
      await tx.observation.updateMany({
        where: { fieldId: field.id, ownerId: a },
        data: { ownerId: b },
      });
      await tx.season.updateMany({
        where: { fieldId: field.id, ownerId: a },
        data: { ownerId: b },
      });
      await tx.field.update({ where: { id: field.id }, data: { ownerId: b } });
      await tx.legacyImportReceipt.updateMany({
        where: { ownerId: a, namespace: `sqlite:${snapshot.workspaceId}` },
        data: { ownerId: b },
      });
    });
    snapshot.observations.push({
      id: "o2",
      note: "Added later in source",
      created_at: "2026-12-22T07:30:00Z",
    });
    const result = await importSnapshot(snapshot, b, true);
    expect(result.counts.created).toBe(1);
    expect(result.counts.skipped).toBe(3);
    expect(
      await prisma.observation.count({
        where: { ownerId: b, fieldId: field.id },
      }),
    ).toBe(2);
    expect((await importSnapshot(snapshot, b, true)).counts.created).toBe(0);
  });
});
