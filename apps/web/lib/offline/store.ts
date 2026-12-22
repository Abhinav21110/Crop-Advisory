import { v4 as uuid } from "uuid";
import { localDatabase } from "./database";
import type {
  CoreEntity,
  LocalEntity,
  LocalMedia,
  LocalRecord,
  PullRecord,
  SyncOperation,
  SyncResult,
} from "./types";
const core = new Set<LocalEntity>([
  "field",
  "season",
  "observation",
  "concern",
  "task",
]);
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const userData = (data: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(data).filter(
      ([key]) =>
        ![
          "id",
          "ownerId",
          "version",
          "createdAt",
          "updatedAt",
          "deletedAt",
        ].includes(key),
    ),
  );
export class LocalStore {
  readonly db: ReturnType<typeof localDatabase>;
  constructor(
    readonly ownerId: string,
    db = localDatabase(ownerId),
  ) {
    if (!ownerId) throw new Error("owner_required");
    this.db = db;
  }
  async get(entity: LocalEntity, id: string) {
    const record = await this.db.records.get([entity, id]);
    return record?.ownerId === this.ownerId ? record : undefined;
  }
  async list(entity?: LocalEntity) {
    return (await this.db.records.toArray()).filter(
      (row) =>
        row.ownerId === this.ownerId && (!entity || row.entity === entity),
    );
  }
  async allOperations() {
    return (await this.db.outbox.toArray()).filter(
      (row) => row.ownerId === this.ownerId,
    );
  }
  async save(
    entity: LocalEntity,
    id: string,
    input: Record<string, unknown>,
    action?: SyncOperation["action"],
  ): Promise<LocalRecord> {
    if (!core.has(entity)) throw new Error("read_only_entity");
    const changes = userData(input);
    return this.db.transaction(
      "rw",
      this.db.records,
      this.db.outbox,
      this.db.metadata,
      async () => {
        const old = await this.get(entity, id);
        if (
          old &&
          (old.syncState === "conflict" || old.syncState === "blocked")
        )
          throw new Error("resolve_before_editing");
        const revision = (old?.localRevision ?? 0) + 1;
        const now = Date.now();
        const previousOrder = Number(
          (await this.db.metadata.get("operationOrder"))?.value ?? 0,
        );
        const order = Math.max(now, previousOrder + 1);
        await this.db.metadata.put({ key: "operationOrder", value: order });
        const kind = action ?? (old ? "update" : "create");
        const rec: LocalRecord = {
          entity,
          id,
          ownerId: this.ownerId,
          data: {
            ...old?.data,
            ...changes,
            id,
            ownerId: this.ownerId,
            version: old?.serverVersion ?? 0,
            createdAt: old?.data.createdAt ?? new Date(now).toISOString(),
            updatedAt: new Date(now).toISOString(),
          },
          serverData: old?.serverData,
          syncState: "pending",
          serverVersion: old?.serverVersion ?? 0,
          localRevision: revision,
          deleted: kind === "delete",
          updatedAt: now,
        };
        await this.db.records.put(rec);
        const queued = (await this.allOperations())
          .filter(
            (op) =>
              op.entity === entity &&
              op.recordId === id &&
              !op.attempted &&
              op.status === "pending",
          )
          .sort((a, b) => a.createdAt - b.createdAt);
        const last = queued.at(-1);
        const eventful =
          (entity === "field" && "archived" in changes) ||
          (entity === "season" && changes.status === "closed") ||
          (entity === "concern" &&
            ("status" in changes || "treatmentNote" in changes)) ||
          (entity === "task" &&
            ("completedAt" in changes || "dueDate" in changes));
        if (last && !eventful && kind !== "delete" && last.action !== "delete")
          await this.db.outbox.put({
            ...last,
            changes: { ...last.changes, ...changes },
            revision,
          });
        else
          await this.db.outbox.put({
            operationId: uuid(),
            entity: entity as CoreEntity,
            recordId: id,
            action: kind,
            baseVersion: kind === "create" ? null : old?.serverVersion || null,
            changes: kind === "delete" ? {} : changes,
            ownerId: this.ownerId,
            revision,
            createdAt: order,
            status: "pending",
            attempted: false,
          });
        return rec;
      },
    );
  }
  async enqueue(operation: SyncOperation) {
    await this.db.outbox.put({
      ...operation,
      ownerId: this.ownerId,
      revision:
        (await this.get(operation.entity, operation.recordId))?.localRevision ??
        0,
      createdAt: Date.now(),
      status: "pending",
      attempted: false,
    });
  }
  async pending() {
    const all = await this.allOperations();
    const blocked = new Set(
      all
        .filter((op) => op.status === "conflict" || op.status === "blocked")
        .map((op) => op.entity + ":" + op.recordId),
    );
    const rank: Record<string, number> = {
      field: 0,
      season: 1,
      concern: 2,
      observation: 3,
      task: 4,
    };
    const records = await this.list();
    const dataFor = (op: (typeof all)[number]) => ({
      ...records.find((r) => r.entity === op.entity && r.id === op.recordId)
        ?.data,
      ...op.changes,
    });
    const fieldFor = (op: (typeof all)[number]) =>
      op.entity === "field" ? op.recordId : dataFor(op).fieldId;
    const waiting = all.filter(
      (op) =>
        op.status === "pending" && !blocked.has(op.entity + ":" + op.recordId),
    );
    const ordered: typeof all = [];
    while (waiting.length) {
      const eligible = waiting.filter(
        (op) =>
          !waiting.some((other) => {
            if (other === op) return false;
            const references = dataFor(op);
            if (
              other.action === "create" &&
              [
                references.fieldId,
                references.seasonId,
                references.concernId,
              ].includes(other.recordId)
            )
              return true;
            if (
              other.entity === op.entity &&
              other.recordId === op.recordId &&
              other.createdAt < op.createdAt
            )
              return true;
            // Close only after all edits made in that season have reached the server.
            if (
              op.entity === "season" &&
              op.changes.status === "closed" &&
              dataFor(other).seasonId === op.recordId
            )
              return true;
            // A new season for the same field follows its earlier queued closure.
            if (
              op.entity === "season" &&
              op.action === "create" &&
              other.entity === "season" &&
              other.changes.status === "closed" &&
              fieldFor(op) === fieldFor(other) &&
              other.createdAt < op.createdAt
            )
              return true;
            // Archiving never strands visits saved before the archive action.
            return (
              op.entity === "field" &&
              op.changes.archived === true &&
              fieldFor(other) === op.recordId &&
              other.createdAt < op.createdAt
            );
          }),
      );
      if (!eligible.length) break;
      eligible.sort((a, b) => {
        const priority = (op: typeof a) =>
          op.entity === "field" && op.changes.archived === true
            ? 10
            : op.entity === "season" && op.changes.status === "closed"
              ? 9
              : rank[op.entity];
        return priority(a) - priority(b) || a.createdAt - b.createdAt;
      });
      const next = eligible[0]!;
      ordered.push(next);
      waiting.splice(waiting.indexOf(next), 1);
    }
    return ordered;
  }

  async markInflight(operationId: string) {
    const op = await this.db.outbox.get(operationId);
    if (op?.ownerId === this.ownerId)
      await this.db.outbox.update(operationId, {
        status: "inflight",
        attempted: true,
      });
  }
  async recoverInflight() {
    await this.db.outbox
      .where("ownerId")
      .equals(this.ownerId)
      .filter((op) => op.status === "inflight")
      .modify({ status: "pending" });
  }
  async acknowledge(
    operationId: string,
    version: number,
    serverRecord?: Record<string, unknown>,
  ) {
    await this.db.transaction(
      "rw",
      this.db.records,
      this.db.outbox,
      async () => {
        const op = await this.db.outbox.get(operationId);
        if (!op || op.ownerId !== this.ownerId) return;
        const rec = await this.get(op.entity, op.recordId);
        await this.db.outbox.delete(operationId);
        const remaining = (await this.allOperations())
          .filter(
            (item) =>
              item.entity === op.entity && item.recordId === op.recordId,
          )
          .sort((a, b) => a.createdAt - b.createdAt);
        for (const later of remaining)
          if (!later.attempted)
            await this.db.outbox.update(later.operationId, {
              baseVersion: version,
            });
        if (rec) {
          const changed =
            rec.localRevision > op.revision || remaining.length > 0;
          const remote = serverRecord ?? { ...rec.data, version };
          const data = changed
            ? Object.assign(
                {},
                remote,
                ...remaining.map((item) => item.changes),
                { version },
              )
            : remote;
          await this.db.records.put({
            ...rec,
            data,
            serverData: remote,
            serverVersion: version,
            syncState: changed ? "pending" : "synced",
            deleted: changed ? rec.deleted : !!remote.deletedAt,
          });
        }
      },
    );
  }
  async handleResult(result: SyncResult) {
    if (result.status === "applied") {
      await this.acknowledge(
        result.operationId,
        Number(result.record?.version ?? 1),
        result.record,
      );
      return;
    }
    await this.db.transaction(
      "rw",
      this.db.records,
      this.db.outbox,
      this.db.conflicts,
      async () => {
        const op = await this.db.outbox.get(result.operationId);
        if (!op || op.ownerId !== this.ownerId) return;
        const issueStatus =
          result.status === "conflict"
            ? ("conflict" as const)
            : ("blocked" as const);
        await this.db.outbox.update(op.operationId, {
          status: issueStatus,
          reason: result.reason,
        });
        const local = await this.get(op.entity, op.recordId);
        if (!local) return;
        await this.db.records.update([op.entity, op.recordId], {
          syncState: result.status === "conflict" ? "conflict" : "blocked",
        });
        if (result.serverRecord)
          await this.db.conflicts.put({
            ownerId: this.ownerId,
            entity: op.entity,
            recordId: op.recordId,
            base: local.serverData ?? {},
            local: local.data,
            remote: result.serverRecord,
            changes: Object.assign(
              {},
              ...(await this.allOperations())
                .filter(
                  (item) =>
                    item.entity === op.entity && item.recordId === op.recordId,
                )
                .sort((a, b) => a.createdAt - b.createdAt)
                .map((item) => item.changes),
            ),
            fields: result.conflictingFields?.length
              ? result.conflictingFields
              : Object.keys(op.changes),
            reason: result.reason,
          });
      },
    );
  }
  async applyPull(records: PullRecord[], cursor: string, reset = false) {
    await this.db.transaction(
      "rw",
      this.db.records,
      this.db.outbox,
      this.db.conflicts,
      this.db.metadata,
      async () => {
        if (reset)
          await this.db.records
            .where("ownerId")
            .equals(this.ownerId)
            .filter((row) => row.syncState === "synced")
            .delete();
        for (const remote of records) {
          if (remote.data.ownerId && remote.data.ownerId !== this.ownerId)
            throw new Error("owner_mismatch");
          const local = await this.get(remote.entity, remote.id);
          if (local && remote.version < local.serverVersion) continue;
          if (!local || local.syncState === "synced") {
            await this.db.records.put({
              entity: remote.entity,
              id: remote.id,
              ownerId: this.ownerId,
              data: remote.data,
              serverData: remote.data,
              syncState: "synced",
              serverVersion: remote.version,
              localRevision: local?.localRevision ?? 0,
              deleted: remote.deleted ?? !!remote.data.deletedAt,
              updatedAt: Date.now(),
            });
            continue;
          }
          if (remote.version <= local.serverVersion) continue;
          const operations = (await this.allOperations()).filter(
            (op) => op.entity === remote.entity && op.recordId === remote.id,
          );
          const changed = Object.keys(remote.data).filter(
            (key) => !equal(local.serverData?.[key], remote.data[key]),
          );
          const edited = new Set(
            operations.flatMap((op) => Object.keys(op.changes)),
          );
          const overlaps = changed.filter(
            (key) =>
              edited.has(key) && !equal(local.data[key], remote.data[key]),
          );
          if (
            remote.deleted ||
            remote.data.deletedAt ||
            operations.some((op) => op.action === "delete") ||
            overlaps.length
          ) {
            await this.db.conflicts.put({
              ownerId: this.ownerId,
              entity: remote.entity,
              recordId: remote.id,
              base: local.serverData ?? {},
              local: local.data,
              remote: remote.data,
              fields: overlaps.length ? overlaps : ["name"],
              changes: Object.assign({}, ...operations.map((op) => op.changes)),
              reason:
                remote.deleted || remote.data.deletedAt
                  ? "record_deleted"
                  : "overlapping_changes",
            });
            await this.db.records.update([local.entity, local.id], {
              syncState: "conflict",
            });
            for (const op of operations)
              await this.db.outbox.update(op.operationId, {
                status: "conflict",
              });
          }
        }
        await this.db.metadata.put({ key: "cursor", value: cursor });
      },
    );
  }
  async getCursor() {
    return (await this.db.metadata.get("cursor"))?.value as string | undefined;
  }
  async resetCursor() {
    await this.db.metadata.delete("cursor");
  }
  async resolveConflict(
    entity: LocalEntity,
    recordId: string,
    choice: "local" | "remote",
  ) {
    await this.db.transaction(
      "rw",
      this.db.records,
      this.db.outbox,
      this.db.conflicts,
      this.db.metadata,
      async () => {
        const conflict = await this.db.conflicts.get([entity, recordId]);
        if (
          !conflict ||
          conflict.ownerId !== this.ownerId ||
          conflict.resolvedAt
        )
          return;
        const old = await this.get(entity, recordId);
        if (!old) return;
        for (const op of await this.allOperations())
          if (op.entity === entity && op.recordId === recordId)
            await this.db.outbox.delete(op.operationId);
        await this.db.conflicts.put({ ...conflict, resolvedAt: Date.now() });
        const version = Number(conflict.remote.version ?? old.serverVersion);
        await this.db.records.put({
          ...old,
          data: conflict.remote,
          serverData: conflict.remote,
          serverVersion: version,
          deleted: !!conflict.remote.deletedAt,
          syncState: "synced",
        });
        if (choice === "local") {
          const changes =
            conflict.changes ??
            Object.fromEntries(
              conflict.fields
                .filter((key) => Object.hasOwn(userData(conflict.local), key))
                .map((key) => [key, conflict.local[key]]),
            );
          const keys = Object.keys(changes);
          if (conflict.remote.deletedAt)
            await this.save(entity, uuid(), userData(conflict.local), "create");
          else if (keys.length)
            await this.save(entity, recordId, changes, "update");
        }
      },
    );
  }
  async saveObservationWithPhoto(input: {
    id: string;
    fieldId: string;
    seasonId?: string;
    concernId?: string;
    note?: string;
    observedAt?: string;
    media?: Omit<LocalMedia, "ownerId" | "createdAt" | "observationId">;
  }) {
    const note = input.note?.trim() ?? "";
    if (!note && !input.media) throw new Error("observation_content_required");
    return this.db.transaction(
      "rw",
      this.db.records,
      this.db.outbox,
      this.db.metadata,
      this.db.media,
      async () => {
        const record = await this.save("observation", input.id, {
          fieldId: input.fieldId,
          seasonId: input.seasonId,
          concernId: input.concernId,
          ...(note ? { note } : {}),
          observedAt: input.observedAt ?? new Date().toISOString(),
          ...(input.media ? { photoPending: true } : {}),
        });
        if (input.media)
          await this.putMedia({ ...input.media, observationId: input.id });
        return record;
      },
    );
  }
  async putMedia(media: Omit<LocalMedia, "ownerId" | "createdAt">) {
    await this.db.media.put({
      ...media,
      ownerId: this.ownerId,
      createdAt: Date.now(),
      status: media.status ?? "pending",
    });
  }
  async getMedia(id: string) {
    const media = await this.db.media.get([this.ownerId, id]);
    return media?.ownerId === this.ownerId ? media : undefined;
  }
  async pendingMedia() {
    return (await this.db.media.toArray()).filter(
      (media) => media.ownerId === this.ownerId && media.status !== "synced",
    );
  }
  async exportPending() {
    const records = (await this.list()).filter(
      (row) => row.syncState !== "synced",
    );
    const outbox = await this.allOperations();
    const conflicts = (await this.db.conflicts.toArray()).filter(
      (row) => row.ownerId === this.ownerId,
    );
    const media = (await this.db.media.toArray()).filter(
      (row) => row.ownerId === this.ownerId,
    );
    return {
      format: "cropcare-local-export-v1",
      ownerId: this.ownerId,
      records,
      outbox,
      conflicts,
      media: await Promise.all(
        media.map(async (row) => ({
          ...row,
          blob: undefined,
          base64: await blobToBase64(row.blob),
        })),
      ),
    };
  }
}
async function blobToBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
