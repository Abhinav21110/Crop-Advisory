import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../../server/db";
import {
  createRecord,
  getRecord,
  listRecords,
  updateRecord,
  deleteRecord,
} from "../../server/services/core";
const owners = [randomUUID(), randomUUID()];
beforeAll(async () => {
  for (const id of owners)
    await prisma.user.create({ data: { id, isGuest: true } });
});
afterAll(async () => {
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
describe("real Postgres owned repositories", () => {
  it("scopes reads and rejects writes to another owner's records", async () => {
    const field = await createRecord("field", a, { name: "Owner A" });
    expect(await listRecords("field", b)).toEqual([]);
    await expect(getRecord("field", b, field.id)).rejects.toThrow("not_found");
    await expect(
      updateRecord("field", b, field.id, 1, { name: "Stolen" }),
    ).rejects.toThrow("not_found");
    await expect(deleteRecord("field", b, field.id, 1)).rejects.toThrow(
      "not_found",
    );
    await expect(
      createRecord("observation", b, { fieldId: field.id, note: "Foreign" }),
    ).rejects.toThrow("invalid_reference");
  });
  it("rejects owner injection at both filters and input validation", async () => {
    await expect(
      createRecord("field", a, { name: "Injected", ownerId: b }),
    ).rejects.toThrow();
    await expect(listRecords("field", a, { ownerId: b })).rejects.toThrow();
  });
  it("serializes versioned edits and retains tombstones", async () => {
    const field = await createRecord("field", a, { name: "Original" });
    const results = await Promise.allSettled([
      updateRecord("field", a, field.id, 1, { name: "First" }),
      updateRecord("field", a, field.id, 1, { name: "Second" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await getRecord("field", a, field.id)).version).toBe(2);
    const deleted = await deleteRecord("field", a, field.id, 2);
    expect(deleted.version).toBe(3);
    await expect(getRecord("field", a, field.id)).rejects.toThrow("not_found");
    expect(
      (await prisma.field.findUniqueOrThrow({ where: { id: field.id } }))
        .deletedAt,
    ).not.toBeNull();
  });
  it("enforces one active season in the database and rejects wrong-field references", async () => {
    const f1 = await createRecord("field", a, { name: "Plot one" }),
      f2 = await createRecord("field", a, { name: "Plot two" });
    const season = await createRecord("season", a, {
      fieldId: f1.id,
      crop: "Wheat",
    });
    await expect(
      prisma.season.create({
        data: { ownerId: a, fieldId: f1.id, crop: "Wheat" },
      }),
    ).rejects.toThrow();
    await expect(
      createRecord("observation", a, {
        fieldId: f2.id,
        seasonId: season.id,
        note: "Wrong plot",
      }),
    ).rejects.toThrow("invalid_reference");
    await expect(
      prisma.observation.create({
        data: {
          ownerId: b,
          fieldId: f1.id,
          note: "Bypass",
          observedAt: new Date(),
        },
      }),
    ).rejects.toThrow();
  });
  it("keeps closed history read-only and requires unfinished work to be resolved", async () => {
    const field = await createRecord("field", a, { name: "Season history" });
    const season = await createRecord("season", a, {
      fieldId: field.id,
      crop: "Wheat",
      sowingDate: "2026-11-01",
    });
    const visit = await createRecord("observation", a, {
      fieldId: field.id,
      seasonId: season.id,
      note: "Before close",
    });
    const task = await createRecord("task", a, {
      fieldId: field.id,
      seasonId: season.id,
      title: "Check leaves",
      dueDate: "2026-12-25",
    });
    await expect(
      updateRecord("season", a, season.id, 1, { status: "closed" }),
    ).rejects.toThrow("unfinished_work");
    await updateRecord("task", a, task.id, 1, {
      completedAt: new Date().toISOString(),
    });
    await updateRecord("season", a, season.id, 1, { status: "closed" });
    await expect(
      createRecord("observation", a, {
        fieldId: field.id,
        seasonId: season.id,
        note: "After close",
      }),
    ).rejects.toThrow("closed_season");
    await expect(
      updateRecord("observation", a, visit.id, 1, { note: "Rewrite" }),
    ).rejects.toThrow("closed_season");
    await expect(deleteRecord("observation", a, visit.id, 1)).rejects.toThrow(
      "closed_season",
    );
    await expect(
      updateRecord("season", a, season.id, 2, { status: "active" }),
    ).rejects.toThrow("closed_season");
  });
  it("does not move records across fields or change visit time while editing a note", async () => {
    const field = await createRecord("field", a, { name: "Dated notes" });
    const date = "2026-12-20T07:00:00.000Z";
    const visit = await createRecord("observation", a, {
      fieldId: field.id,
      note: "Original",
      observedAt: date,
    });
    const edited = await updateRecord("observation", a, visit.id, 1, {
      note: "Edited",
    });
    expect((edited.observedAt as Date).toISOString()).toBe(date);
    await expect(
      updateRecord("observation", a, visit.id, 2, { fieldId: field.id }),
    ).rejects.toThrow();
  });
});
