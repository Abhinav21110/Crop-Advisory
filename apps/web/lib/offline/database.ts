import Dexie, { type Table } from "dexie";
import type {
  ConflictSnapshot,
  LocalMedia,
  LocalRecord,
  OutboxEntry,
} from "./types";

export class OwnerDatabase extends Dexie {
  records!: Table<LocalRecord, [string, string]>;
  outbox!: Table<OutboxEntry, string>;
  media!: Table<LocalMedia, [string, string]>;
  conflicts!: Table<ConflictSnapshot, [string, string]>;
  metadata!: Table<{ key: string; value: unknown }, string>;

  constructor(ownerId: string) {
    super(`cropcare-local-${encodeURIComponent(ownerId)}`);
    this.version(1).stores({
      records: "[entity+id],ownerId,[ownerId+syncState]",
      outbox: "operationId,ownerId,[ownerId+status],recordId",
      media: "[ownerId+id],createdAt",
      conflicts: "[ownerId+recordId]",
      metadata: "key",
    });
    this.version(2)
      .stores({
        records: "[entity+id],ownerId,[ownerId+syncState]",
        outbox: "operationId,ownerId,[ownerId+status],recordId",
        media: "[ownerId+id],createdAt",
        conflicts: "[ownerId+recordId]",
        metadata: "key",
      })
      .upgrade(async (tx) => {
        await tx.table("metadata").put({ key: "schemaVersion", value: 2 });
      });
    this.version(3)
      .stores({
        records: "[entity+id],ownerId,[ownerId+syncState]",
        outbox: "operationId,ownerId,[ownerId+status],recordId",
        media: "[ownerId+id],createdAt",
        conflicts: "[ownerId+recordId]",
        issues: "[entity+recordId]",
        metadata: "key",
      })
      .upgrade(async (tx) => {
        const old = await tx.table("conflicts").toArray();
        await tx.table("issues").bulkPut(old);
        await tx.table("outbox").toCollection().modify({ attempted: true });
        await tx.table("metadata").put({ key: "schemaVersion", value: 3 });
      });
    this.conflicts = this.table("issues");
    this.on("populate", () =>
      this.metadata
        .put({ key: "schemaVersion", value: 3 })
        .then(() => undefined),
    );
  }
}
const databases = new Map<string, OwnerDatabase>();
export function localDatabase(ownerId: string): OwnerDatabase {
  if (!ownerId) throw new Error("An owner is required for local storage");
  let db = databases.get(ownerId);
  if (!db) {
    db = new OwnerDatabase(ownerId);
    databases.set(ownerId, db);
  }
  return db;
}
