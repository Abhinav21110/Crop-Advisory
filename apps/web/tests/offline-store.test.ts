import "fake-indexeddb/auto";
import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { OwnerDatabase } from "../lib/offline/database";
import { LocalStore } from "../lib/offline/store";

const fresh = (owner: string) =>
  new LocalStore(owner, new OwnerDatabase(`${owner}-${crypto.randomUUID()}`));

describe("owner-scoped offline store", () => {
  it("isolates records and media by owner database", async () => {
    const a = fresh("a");
    const b = fresh("b");
    await a.save("field", "f1", { name: "A" });
    await a.putMedia({
      id: "m1",
      blob: new Blob(["a"]),
      mimeType: "text/plain",
      fileName: "a.txt",
    });
    expect(await b.get("field", "f1")).toBeUndefined();
    expect(await b.getMedia("m1")).toBeUndefined();
    await a.db.delete();
    await b.db.delete();
  });

  it("rolls back record and outbox together", async () => {
    const s = fresh("rollback");
    await expect(
      s.db.transaction("rw", s.db.records, s.db.outbox, async () => {
        await s.db.records.put({
          entity: "field",
          id: "f",
          ownerId: s.ownerId,
          data: {},
          syncState: "pending",
          serverVersion: 0,
          localRevision: 1,
          updatedAt: Date.now(),
        });
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");
    expect(await s.get("field", "f")).toBeUndefined();
    expect(await s.pending()).toEqual([]);
    await s.db.delete();
  });

  it("does not clobber a later local edit when an earlier operation is acknowledged", async () => {
    const s = fresh("ack");
    const first = await s.save("field", "f", { name: "old" });
    const op = (await s.pending())[0];
    await s.markInflight(op.operationId);
    await s.save("field", "f", { name: "new" });
    await s.acknowledge(op.operationId, 1);
    const current = await s.get("field", "f");
    expect(current?.data.name).toBe("new");
    expect(current?.syncState).toBe("pending");
    expect(current?.localRevision).toBe(first.localRevision + 1);
    await s.db.delete();
  });

  it("ignores stale pull versions and preserves pending tombstones", async () => {
    const s = fresh("pull");
    await s.applyPull(
      [{ entity: "field", id: "f", data: { name: "server2" }, version: 2 }],
      "c2",
    );
    await s.applyPull(
      [{ entity: "field", id: "f", data: { name: "server1" }, version: 1 }],
      "c1",
    );
    expect((await s.get("field", "f"))?.data.name).toBe("server2");
    await s.save("field", "f", { name: "local" }, "delete");
    await s.applyPull(
      [{ entity: "field", id: "f", data: { name: "remote" }, version: 3 }],
      "c3",
    );
    const rec = await s.get("field", "f");
    expect(rec?.deleted).toBe(true);
    expect(rec?.syncState).toBe("conflict");
    await s.db.delete();
  });

  it("upgrades v1 to v3 without losing pending records or media", async () => {
    const owner = `upgrade-${crypto.randomUUID()}`;
    const name = `cropcare-local-${encodeURIComponent(owner)}`;
    const old = new Dexie(name);
    old.version(1).stores({
      records: "[entity+id],ownerId,[ownerId+syncState]",
      outbox: "operationId,ownerId,[ownerId+status],recordId",
      media: "[ownerId+id],createdAt",
      conflicts: "[ownerId+recordId]",
      metadata: "key",
    });
    await old.open();
    await old.table("records").put({
      entity: "field",
      id: "f",
      ownerId: owner,
      data: { name: "pending" },
      syncState: "pending",
      serverVersion: 0,
      localRevision: 1,
      updatedAt: Date.now(),
    });
    await old.table("outbox").put({
      operationId: "op",
      entity: "field",
      recordId: "f",
      ownerId: owner,
      action: "create",
      baseVersion: null,
      changes: { name: "pending" },
      revision: 1,
      createdAt: Date.now(),
      status: "pending",
    });
    await old.table("media").put({
      id: "m",
      ownerId: owner,
      blob: new Blob(["bytes"]),
      mimeType: "text/plain",
      fileName: "m.txt",
      createdAt: Date.now(),
    });
    expect(await old.table("records").count()).toBe(1);
    expect(await old.table("outbox").count()).toBe(1);
    expect(await old.table("media").count()).toBe(1);
    old.close();
    const upgraded = new OwnerDatabase(owner);
    await upgraded.open();
    expect((await upgraded.records.get(["field", "f"]))?.data.name).toBe(
      "pending",
    );
    expect(await (await upgraded.media.get([owner, "m"]))?.blob.text()).toBe(
      "bytes",
    );
    expect((await upgraded.metadata.get("schemaVersion"))?.value).toBe(3);
    await upgraded.delete();
  });
  it("rolls back the real save when an outbox write fails", async () => {
    const store = fresh("quota");
    store.db.outbox.hook("creating", () => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    await expect(
      store.save("field", "f", { name: "Retain text" }),
    ).rejects.toThrow();
    expect(await store.get("field", "f")).toBeUndefined();
    expect(await store.pending()).toEqual([]);
    await store.db.delete();
  });
  it("keeps attempted payloads immutable and rebases a later edit after acknowledgement", async () => {
    const store = fresh("retry");
    await store.applyPull(
      [
        {
          entity: "field",
          id: "f",
          data: { name: "Old", crop: "Wheat" },
          version: 1,
        },
      ],
      "cursor",
    );
    await store.save("field", "f", { name: "First" });
    const first = (await store.pending())[0];
    await store.markInflight(first.operationId);
    await store.recoverInflight();
    await store.save("field", "f", { name: "Second" });
    const queued = await store.pending();
    expect(queued[0].operationId).toBe(first.operationId);
    expect(queued[0].changes.name).toBe("First");
    expect(queued).toHaveLength(2);
    await store.acknowledge(first.operationId, 2, {
      name: "First",
      crop: "Rice",
      version: 2,
    });
    expect((await store.get("field", "f"))?.data).toMatchObject({
      name: "Second",
      crop: "Rice",
    });
    expect((await store.pending())[0].baseVersion).toBe(2);
    await store.db.delete();
  });
  it("rebootstraps without erasing pending records and includes blobs in a private export", async () => {
    const store = fresh("bootstrap");
    await store.applyPull(
      [{ entity: "field", id: "server", data: { name: "Server" }, version: 1 }],
      "old",
    );
    await store.save("field", "local", { name: "Local" });
    await store.putMedia({
      id: "photo",
      blob: new Blob(["original"]),
      mimeType: "image/png",
      fileName: "photo.png",
    });
    await store.applyPull([], "fresh", true);
    expect((await store.get("field", "local"))?.data.name).toBe("Local");
    expect(await store.get("field", "server")).toBeUndefined();
    const backup = await store.exportPending();
    expect(backup.outbox).toHaveLength(1);
    expect(backup.media[0].base64).toBe(btoa("original"));
    await store.db.delete();
  });
  it("retains every intended change when resolving an overlap and archives the decision", async () => {
    const store = fresh("choice");
    await store.applyPull(
      [
        {
          entity: "field",
          id: "f",
          data: { name: "Base", crop: "Wheat", version: 1 },
          version: 1,
        },
      ],
      "one",
    );
    await store.save("field", "f", { name: "Mine", crop: "Rice" });
    const op = (await store.pending())[0];
    await store.handleResult({
      operationId: op.operationId,
      status: "conflict",
      serverRecord: { id: "f", name: "Theirs", crop: "Wheat", version: 2 },
      conflictingFields: ["name"],
    });
    await store.resolveConflict("field", "f", "local");
    expect((await store.pending())[0].changes).toMatchObject({
      name: "Mine",
      crop: "Rice",
    });
    expect((await store.pending())[0].baseVersion).toBe(2);
    expect((await store.db.conflicts.toArray())[0].resolvedAt).toBeTruthy();
    await store.db.delete();
  });
  it("atomically saves photo-only observations and rolls back both media and outbox", async () => {
    const s = fresh("photo-atomic");
    await expect(
      s.saveObservationWithPhoto({ id: "empty", fieldId: "f" }),
    ).rejects.toThrow("observation_content_required");
    const record = await s.saveObservationWithPhoto({
      id: "photo",
      fieldId: "f",
      media: {
        id: "m",
        blob: new Blob(["pixels"]),
        mimeType: "image/jpeg",
        fileName: "observation.jpg",
      },
    });
    expect(record.data.photoPending).toBe(true);
    expect((await s.getMedia("m"))?.observationId).toBe("photo");
    const original = s.putMedia.bind(s);
    s.putMedia = async () => {
      throw new Error("media write failed");
    };
    await expect(
      s.saveObservationWithPhoto({
        id: "failed",
        fieldId: "f",
        note: "leaf spots",
        media: {
          id: "bad",
          blob: new Blob(["x"]),
          mimeType: "image/jpeg",
          fileName: "x.jpg",
        },
      }),
    ).rejects.toThrow("media write failed");
    expect(await s.get("observation", "failed")).toBeUndefined();
    expect((await s.pending()).some((op) => op.recordId === "failed")).toBe(
      false,
    );
    s.putMedia = original;
    await s.db.delete();
  });
  it("preserves every offline concern transition and orders season closure after its work", async () => {
    const s = fresh("daily-order");
    await s.save("field", "f", { name: "Plot" });
    await s.save("season", "s", {
      fieldId: "f",
      crop: "Wheat",
      status: "active",
    });
    await s.save("concern", "c", {
      fieldId: "f",
      seasonId: "s",
      title: "Leaves",
      status: "open",
    });
    await s.save("concern", "c", { status: "monitoring" });
    await s.save("concern", "c", {
      status: "treated",
      treatmentNote: "Recorded action",
    });
    await s.save("concern", "c", { status: "resolved" });
    await s.save("task", "t", {
      fieldId: "f",
      seasonId: "s",
      concernId: "c",
      title: "Visit",
    });
    await s.save("task", "t", {
      completedAt: new Date().toISOString(),
      checkup: "better",
    });
    await s.save("season", "s", { status: "closed" });
    const ops = await s.pending();
    expect(
      ops
        .filter((op) => op.entity === "concern")
        .map((op) => op.changes.status),
    ).toEqual(["open", "monitoring", "treated", "resolved"]);
    expect(ops.at(-1)?.changes.status).toBe("closed");
    expect(ops.filter((op) => op.entity === "season")).toHaveLength(2);
    const create = ops.find((op) => op.entity === "season")!;
    await s.acknowledge(create.operationId, 1, {
      id: "s",
      fieldId: "f",
      crop: "Wheat",
      status: "active",
      version: 1,
    });
    expect((await s.pending()).at(-1)?.baseVersion).toBe(1);
    await s.db.delete();
  });
  it("orders close-to-next-season and archive causally across parent records", async () => {
    const s = fresh("daily-parents");
    await s.save("field", "f", { name: "Plot", archived: false });
    await s.save("season", "old", {
      fieldId: "f",
      crop: "Wheat",
      status: "active",
    });
    await s.save("observation", "visit", {
      fieldId: "f",
      seasonId: "old",
      note: "Keep",
    });
    await s.save("season", "old", { status: "closed" });
    await s.save("season", "next", {
      fieldId: "f",
      crop: "Rice",
      status: "active",
    });
    await s.save("observation", "next-visit", {
      fieldId: "f",
      seasonId: "next",
      note: "New crop",
    });
    await s.save("field", "f", { archived: true });
    await s.save("field", "f", { archived: false });
    const ops = await s.pending();
    const index = (id: string, status?: string) =>
      ops.findIndex(
        (op) => op.recordId === id && (!status || op.changes.status === status),
      );
    expect(index("old", "closed")).toBeGreaterThan(index("visit"));
    expect(index("next")).toBeGreaterThan(index("old", "closed"));
    expect(index("next-visit")).toBeGreaterThan(index("next"));
    expect(ops.at(-2)?.changes.archived).toBe(true);
    expect(ops.at(-1)?.changes.archived).toBe(false);
    await s.db.delete();
  });
});
