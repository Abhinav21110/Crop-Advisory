import { v4 as uuid } from "uuid";
import type { LocalStore, SyncResult, LocalEntity } from "../offline";
export class SessionChanged extends Error {
  constructor() {
    super("session_changed");
  }
}
export class SessionExpired extends Error {
  constructor() {
    super("session_expired");
  }
}
const flights = new Map<string, Promise<void>>();
type SyncLease = { id: string; expires: number; browserLocked?: boolean };

async function principal(store: LocalStore, signal?: AbortSignal) {
  const response = await fetch("/api/auth/principal", {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new SessionExpired();
  const data = await response.json();
  if (!data.principal) throw new SessionExpired();
  if (data.principal.ownerId !== store.ownerId) throw new SessionChanged();
  return data.principal;
}
async function lease(store: LocalStore, id: string, browserLocked: boolean) {
  return store.db.transaction("rw", store.db.metadata, async () => {
    const current = (await store.db.metadata.get("syncLease"))
      ?.value as SyncLease | undefined;
    const now = Date.now();
    // Holding the browser lock proves that an earlier browser-locked tab
    // no longer owns it. Older tabs and insecure origins still use the TTL.
    if (
      current &&
      current.expires > now &&
      current.id !== id &&
      !(browserLocked && current.browserLocked)
    )
      return false;
    await store.db.metadata.put({
      key: "syncLease",
      value: { id, expires: now + 30000, browserLocked },
    });
    return true;
  });
}
async function run(
  store: LocalStore,
  browserLocked: boolean,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const id = uuid();
  if (!(await lease(store, id, browserLocked))) return;
  let renewal: Promise<void> | undefined;
  const timer = setInterval(() => {
    renewal ??= lease(store, id, browserLocked)
      .catch(() => false)
      .then(() => {
        renewal = undefined;
      });
  }, 10000);
  try {
    await principal(store, signal);
    await store.recoverInflight();
    for (let count = 0; count < 300; count++) {
      const op = (await store.pending())[0];
      if (!op) break;
      await principal(store, signal);
      await store.markInflight(op.operationId);
      const body = {
        operationId: op.operationId,
        entity: op.entity,
        recordId: op.recordId,
        action: op.action,
        baseVersion: op.baseVersion,
        changes: op.changes,
      };
      const response = await fetch("/api/sync/push", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CropCare-Owner": store.ownerId,
        },
        body: JSON.stringify({ operations: [body] }),
        cache: "no-store",
        signal,
      });
      if (response.status === 401) throw new SessionExpired();
      if (response.status === 409) throw new SessionChanged();
      if (!response.ok) throw new Error("sync_failed");
      const payload = (await response.json()) as { results: SyncResult[] };
      const result = payload.results.find(
        (item) => item.operationId === op.operationId,
      );
      if (!result) throw new Error("invalid_sync_response");
      await store.handleResult(result);
    }
    // Records precede uploads; their text remains useful while a photo retries.
    for (const media of await store.pendingMedia()) {
      if (media.status === "blocked") continue;
      if (media.observationId) {
        const record = await store.get("observation", media.observationId);
        if (record?.syncState !== "synced") continue;
      }
      await principal(store, signal);
      let serverId = media.serverId;
      if (!serverId) {
        const response = await fetch("/api/media/upload-url", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CropCare-Owner": store.ownerId,
          },
          body: JSON.stringify({
            contentType: media.mimeType,
            sizeBytes: media.blob.size,
            ...(media.observationId
              ? { observationId: media.observationId }
              : {}),
          }),
          cache: "no-store",
          signal,
        });
        if (!response.ok) throw new Error("media_sync_failed");
        const allocation = await response.json();
        serverId = String(allocation.id);
        await store.db.media.update([store.ownerId, media.id], { serverId });
      }
      const ready = await fetch(`/api/media/${serverId}`, {
        cache: "no-store",
        signal,
        headers: { "X-CropCare-Owner": store.ownerId },
      });
      if (ready.ok) {
        await ready.body?.cancel();
        await store.db.media.update([store.ownerId, media.id], {
          status: "synced",
          serverId,
        });
        continue;
      }
      if (ready.status === 409) throw new SessionChanged();
      const upload = await fetch(`/api/media/${serverId}/upload`, {
        method: "PUT",
        headers: {
          "Content-Type": media.mimeType,
          "X-CropCare-Owner": store.ownerId,
        },
        body: media.blob,
        cache: "no-store",
        signal,
      });
      if (upload.status === 410) {
        await store.db.media.update([store.ownerId, media.id], {
          serverId: undefined,
        });
        throw new Error("media_retry_required");
      }
      if (!upload.ok) throw new Error("media_sync_failed");
      const finalize = await fetch(`/api/media/${serverId}/finalize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CropCare-Owner": store.ownerId,
        },
        body: "{}",
        cache: "no-store",
        signal,
      });
      if (!finalize.ok) throw new Error("media_sync_failed");
      await store.db.media.update([store.ownerId, media.id], {
        status: "synced",
        serverId,
      });
    }
    let cursor = await store.getCursor();
    let restarted = false;
    for (let page = 0; page < 10000; page++) {
      await principal(store, signal);
      const response = await fetch(
        `/api/sync/pull?limit=100${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
        {
          cache: "no-store",
          signal,
          headers: { "X-CropCare-Owner": store.ownerId },
        },
      );
      if ([400, 410].includes(response.status) && !restarted) {
        await store.resetCursor();
        cursor = undefined;
        restarted = true;
        continue;
      }
      if (response.status === 401) throw new SessionExpired();
      if (response.status === 409) throw new SessionChanged();
      if (!response.ok) throw new Error("sync_failed");
      const data = (await response.json()) as {
        changes: {
          entity: LocalEntity;
          recordId: string;
          record: Record<string, unknown>;
        }[];
        cursor: string;
        hasMore: boolean;
        reset?: boolean;
      };
      await store.applyPull(
        data.changes.map((change) => ({
          entity: change.entity,
          id: change.recordId,
          data: change.record,
          version: Number(change.record.version),
          deleted: !!change.record.deletedAt,
        })),
        data.cursor,
        data.reset,
      );
      cursor = data.cursor;
      if (!data.hasMore) break;
    }
  } finally {
    clearInterval(timer);
    await renewal;
    await store.db.transaction(
      "rw",
      store.db.metadata,
      store.db.outbox,
      async () => {
        const current = (await store.db.metadata.get("syncLease"))
          ?.value as SyncLease | undefined;
        if (current?.id !== id) return;
        await store.recoverInflight();
        await store.db.metadata.delete("syncLease");
      },
    );
  }
}
export async function synchronize(store: LocalStore, signal?: AbortSignal) {
  const existing = flights.get(store.ownerId);
  if (existing) return existing;
  const locks = navigator.locks;
  const work = (
    locks
      ? locks.request(
          `cropcare:sync:${store.ownerId}`,
          { ifAvailable: true },
          async (lock) => {
            if (lock) await run(store, true, signal);
          },
        )
      : run(store, false, signal)
  ).finally(() => flights.delete(store.ownerId));
  flights.set(store.ownerId, work);
  return work;
}
