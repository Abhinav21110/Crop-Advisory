import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../../server/db";
import {
  createRecord,
  updateRecord,
  deleteRecord,
  lockOwner,
} from "../../server/services/core";
import {
  pushOperations,
  pullChanges,
  type Operation,
} from "../../server/sync/service";
const owners: string[] = [randomUUID(), randomUUID()];
const a = owners[0]!,
  b = owners[1]!;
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
  await prisma.user.deleteMany({ where: { id: { in: owners } } });
  await prisma.$disconnect();
});
const create = (name: string): Operation => ({
  operationId: randomUUID(),
  entity: "field",
  recordId: randomUUID(),
  action: "create",
  baseVersion: null,
  changes: { name },
});
const edit = (
  id: string,
  base: number,
  changes: Record<string, unknown>,
): Operation => ({
  operationId: randomUUID(),
  entity: "field",
  recordId: id,
  action: "update",
  baseVersion: base,
  changes,
});
async function boot(owner: string, limit = 100) {
  let result = await pullChanges(owner, undefined, limit);
  const rows = [...result.changes];
  while (result.hasMore) {
    result = await pullChanges(owner, result.cursor, limit);
    rows.push(...result.changes);
  }
  return { rows, cursor: result.cursor };
}
describe("durable owner-scoped sync with real Postgres", () => {
  it("retries a committed operation and rejects reuse with different content", async () => {
    const op = create("Exactly once");
    const first = await pushOperations(a, [op]);
    const repeated = await pushOperations(a, [op]);
    expect(repeated).toEqual(first);
    expect(await prisma.field.count({ where: { id: op.recordId } })).toBe(1);
    expect(
      await prisma.syncReceipt.count({
        where: { ownerId: a, operationId: op.operationId },
      }),
    ).toBe(1);
    await expect(
      pushOperations(a, [{ ...op, changes: { name: "Reused" } }]),
    ).rejects.toThrow("operation_id_reused");
  });
  it("merges disjoint edits and exposes overlapping values without overwriting", async () => {
    const field = await createRecord("field", a, {
      name: "Base",
      crop: "Wheat",
    });
    await updateRecord("field", a, field.id, 1, { crop: "Rice" });
    const merged = (
      await pushOperations(a, [edit(field.id, 1, { name: "Local name" })])
    )[0]!;
    expect(merged.status).toBe("applied");
    expect(merged.record).toMatchObject({
      name: "Local name",
      crop: "Rice",
      version: 3,
    });
    await updateRecord("field", a, field.id, 3, { name: "Remote name" });
    const clash = (
      await pushOperations(a, [edit(field.id, 3, { name: "Second local" })])
    )[0]!;
    expect(clash.status).toBe("conflict");
    expect(clash.conflictingFields).toEqual(["name"]);
    expect(clash.serverRecord?.name).toBe("Remote name");
    expect(
      (await prisma.field.findUniqueOrThrow({ where: { id: field.id } })).name,
    ).toBe("Remote name");
  });
  it("isolates owners, parent references and opaque cursors", async () => {
    const field = await createRecord("field", a, { name: "Private" });
    const denied = (
      await pushOperations(b, [edit(field.id, 1, { name: "Stolen" })])
    )[0]!;
    expect(denied).toMatchObject({
      status: "blocked",
      reason: "record_unavailable",
    });
    expect(denied.serverRecord).toBeUndefined();
    const child: Operation = {
      operationId: randomUUID(),
      entity: "observation",
      recordId: randomUUID(),
      action: "create",
      baseVersion: null,
      changes: { fieldId: field.id, note: "Foreign" },
    };
    expect((await pushOperations(b, [child]))[0]?.status).toBe("blocked");
    const page = await boot(a);
    await expect(pullChanges(b, page.cursor)).rejects.toThrow("invalid_cursor");
    expect((await boot(b)).rows.every((row) => row.record.ownerId === b)).toBe(
      true,
    );
  });
  it("includes direct CRUD and deletion tombstones in paginated pulls", async () => {
    const previous = await boot(a);
    const field = await createRecord("field", a, { name: "Feed" });
    let page = await pullChanges(a, previous.cursor, 1);
    expect(page.changes).toHaveLength(1);
    expect(page.changes[0]?.recordId).toBe(field.id);
    const cursor = page.cursor;
    await deleteRecord("field", a, field.id, 1);
    page = await pullChanges(a, cursor, 1);
    expect(page.changes[0]?.record.deletedAt).toBeTruthy();
    const full = await boot(a, 1);
    expect(
      full.rows.some(
        (row) => row.recordId === field.id && row.record.deletedAt,
      ),
    ).toBe(true);
  });
  it("blocks edited/deleted and closed-season records, retaining receipts", async () => {
    const field = await createRecord("field", a, { name: "Closed season" });
    const season = await createRecord("season", a, {
      fieldId: field.id,
      crop: "Wheat",
    });
    const visit = await createRecord("observation", a, {
      fieldId: field.id,
      seasonId: season.id,
      note: "Before closure",
    });
    await updateRecord("season", a, season.id, 1, { status: "closed" });
    const op: Operation = {
      operationId: randomUUID(),
      entity: "observation",
      recordId: visit.id,
      action: "update",
      baseVersion: 1,
      changes: { note: "Offline edit" },
    };
    expect((await pushOperations(a, [op]))[0]).toMatchObject({
      status: "blocked",
      reason: "closed_season",
    });
    await deleteRecord("field", a, field.id, 1);
    expect(
      (await pushOperations(a, [edit(field.id, 1, { name: "Resurrect" })]))[0],
    ).toMatchObject({ status: "conflict", reason: "record_deleted" });
  });
  it("invalidates an expired cursor and can bootstrap the current records again", async () => {
    const before = await boot(b);
    await prisma.syncState.update({
      where: { ownerId: b },
      data: { epoch: randomUUID() },
    });
    await expect(pullChanges(b, before.cursor)).rejects.toThrow(
      "cursor_expired",
    );
    expect((await boot(b, 1)).cursor).toBeTruthy();
  });
  it("serializes feed visibility so a later commit never bypasses an earlier change", async () => {
    const before = await boot(a);
    const firstId = randomUUID(),
      secondId = randomUUID();
    let release!: () => void;
    let inserted!: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      inserted = resolve;
    });
    const one = prisma.$transaction(async (tx) => {
      await lockOwner(tx, a);
      await tx.field.create({
        data: { id: firstId, ownerId: a, name: "First commit" },
      });
      inserted();
      await hold;
    });
    await ready;
    const two = createRecord("field", a, {
      id: secondId,
      name: "Second commit",
    });
    expect(
      await prisma.syncChange.count({
        where: { ownerId: a, recordId: firstId },
      }),
    ).toBe(0);
    release();
    await Promise.all([one, two]);
    const rows = (await pullChanges(a, before.cursor)).changes;
    const first = rows.findIndex((row) => row.recordId === firstId),
      second = rows.findIndex((row) => row.recordId === secondId);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(second).toBeGreaterThan(first);
  });
  it("replays concurrent inserts sorting before a bootstrap page boundary", async () => {
    const owner = await prisma.user.create({ data: { isGuest: true } });
    owners.push(owner.id);
    await createRecord("field", owner.id, {
      id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      name: "First page",
    });
    await createRecord("field", owner.id, {
      id: "ffffffff-ffff-4fff-8fff-fffffffffffe",
      name: "Another page",
    });
    let page = await pullChanges(owner.id, undefined, 1);
    const rows = [...page.changes];
    const inserted = await createRecord("field", owner.id, {
      id: "00000000-0000-4000-8000-000000000001",
      name: "Inserted before cursor",
    });
    while (page.hasMore) {
      page = await pullChanges(owner.id, page.cursor, 1);
      rows.push(...page.changes);
    }
    expect(
      rows.some(
        (row) =>
          row.recordId === inserted.id &&
          row.record.name === "Inserted before cursor",
      ),
    ).toBe(true);
  });
});
