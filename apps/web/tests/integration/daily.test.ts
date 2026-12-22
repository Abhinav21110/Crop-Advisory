import { afterAll, beforeAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../../server/db";
import {
  createRecord,
  updateRecord,
  getRecord,
  deleteRecord,
} from "../../server/services/core";
import { pushOperations } from "../../server/sync/service";
const owners = [randomUUID(), randomUUID()];
const owner = owners[0]!;
beforeAll(async () => {
  for (const id of owners)
    await prisma.user.create({ data: { id, isGuest: true } });
});
afterAll(async () => {
  const where = { ownerId: { in: owners } };
  await prisma.mediaAsset.deleteMany({ where });
  await prisma.timelineEntry.deleteMany({ where });
  await prisma.task.updateMany({ where, data: { predecessorId: null } });
  await prisma.task.deleteMany({ where });
  await prisma.observation.deleteMany({ where });
  await prisma.concern.deleteMany({ where });
  await prisma.season.deleteMany({ where });
  await prisma.field.deleteMany({ where });
  await prisma.user.deleteMany({ where: { id: { in: owners } } });
  await prisma.$disconnect();
});
it("archives without deleting history and restores for new visits", async () => {
  const field = await createRecord("field", owner, {
    name: "Canal",
    latitude: 30,
    longitude: 75,
    locationLabel: "Ludhiana",
  });
  await createRecord("observation", owner, {
    fieldId: field.id,
    note: "Retain history",
  });
  await updateRecord("field", owner, field.id, 1, { archived: true });
  await expect(
    createRecord("observation", owner, { fieldId: field.id, note: "Blocked" }),
  ).rejects.toThrow("archived_field");
  await updateRecord("field", owner, field.id, 2, { archived: false });
  await expect(
    createRecord("observation", owner, { fieldId: field.id, note: "Restored" }),
  ).resolves.toBeDefined();
  const task = await createRecord("task", owner, {
    fieldId: field.id,
    title: "Cancel visit",
  });
  await deleteRecord("task", owner, task.id, 1);
  expect(
    await prisma.timelineEntry.count({
      where: { ownerId: owner, fieldId: field.id, kind: "task_cancelled" },
    }),
  ).toBe(1);
});
it("records concern transitions, treatment and checkups in one timeline, with idempotent recurrence", async () => {
  const field = await createRecord("field", owner, { name: "Workflow" });
  const season = await createRecord("season", owner, {
    fieldId: field.id,
    crop: "Wheat",
    sowingDate: "2026-11-01",
    stageOverride: "Farmer's recorded stage",
  });
  const concern = await createRecord("concern", owner, {
    fieldId: field.id,
    seasonId: season.id,
    title: "Yellow leaves",
  });
  await updateRecord("concern", owner, concern.id, 1, { status: "monitoring" });
  await updateRecord("concern", owner, concern.id, 2, {
    status: "treated",
    treatmentNote: "Farmer recorded removing affected leaves",
  });
  const task = await createRecord("task", owner, {
    fieldId: field.id,
    seasonId: season.id,
    concernId: concern.id,
    title: "Revisit",
    dueDate: "2026-12-22",
    recurrenceDays: 7,
  });
  const op = {
    operationId: randomUUID(),
    entity: "task",
    recordId: task.id,
    action: "update",
    baseVersion: 1,
    changes: {
      completedAt: "2026-12-22T10:00:00Z",
      checkup: "better",
      completionNote: "New leaves look green",
    },
  };
  const first = await pushOperations(owner, [op]);
  expect(first[0]?.status).toBe("applied");
  expect(await pushOperations(owner, [op])).toEqual(first);
  expect(
    await prisma.task.count({
      where: { ownerId: owner, predecessorId: task.id },
    }),
  ).toBe(1);
  const next = await prisma.task.findFirstOrThrow({
    where: { predecessorId: task.id },
  });
  expect(next.dueDate?.toISOString().slice(0, 10)).toBe("2026-12-29");
  expect(
    await prisma.observation.count({
      where: {
        ownerId: owner,
        concernId: concern.id,
        note: { contains: "New leaves look green" },
      },
    }),
  ).toBe(1);
  const events = await prisma.timelineEntry.findMany({
    where: { ownerId: owner, concernId: concern.id },
  });
  expect(events.map((e) => e.kind)).toEqual(
    expect.arrayContaining([
      "concern_opened",
      "concern_status",
      "treatment_recorded",
      "task_completed",
      "task_scheduled",
    ]),
  );
  await expect(
    updateRecord("season", owner, season.id, 1, { status: "closed" }),
  ).rejects.toThrow("unfinished_work");
  await updateRecord("task", owner, next.id, 1, {
    recurrenceDays: null,
    completedAt: new Date().toISOString(),
  });
  await updateRecord("concern", owner, concern.id, 3, { status: "resolved" });
  await updateRecord("season", owner, season.id, 1, {
    status: "closed",
    reflection: "Kept visits",
    yieldKg: 420,
  });
  await expect(
    updateRecord("concern", owner, concern.id, 4, { status: "open" }),
  ).rejects.toThrow("closed_season");
  await expect(
    createRecord("observation", owner, {
      fieldId: field.id,
      seasonId: season.id,
      note: "Late",
    }),
  ).rejects.toThrow("closed_season");
  expect((await getRecord("season", owner, season.id)).reflection).toBe(
    "Kept visits",
  );
});
it("rejects cross-field or cross-season concern links and supports photo-pending visits", async () => {
  const f = await createRecord("field", owner, { name: "Photo" });
  const other = await createRecord("field", owner, { name: "Other" });
  const concern = await createRecord("concern", owner, {
    fieldId: f.id,
    title: "Evidence",
  });
  await expect(
    createRecord("observation", owner, {
      fieldId: other.id,
      concernId: concern.id,
      note: "Wrong field",
    }),
  ).rejects.toThrow("invalid_reference");
  await expect(
    createRecord("observation", owners[1]!, {
      fieldId: f.id,
      concernId: concern.id,
      note: "Wrong owner",
    }),
  ).rejects.toThrow("invalid_reference");
  const photo = await createRecord("observation", owner, {
    fieldId: f.id,
    concernId: concern.id,
    photoPending: true,
  });
  expect(photo.note).toBeNull();
  expect(photo.photoPending).toBe(true);
});
