"use client";
import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import type { ConflictSnapshot, LocalStore } from "../lib/offline";
import en from "../messages/account-en.json";
import hi from "../messages/account-hi.json";
export default function SyncConflicts({
  store,
  locale,
  onResolved,
}: {
  store: LocalStore;
  locale: "en" | "hi";
  onResolved: () => void;
}) {
  const t = locale === "en" ? en : hi;
  const [items, setItems] = useState<ConflictSnapshot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const sub = liveQuery(() => store.db.conflicts.toArray()).subscribe(
      (rows) =>
        setItems(
          rows.filter(
            (item) => item.ownerId === store.ownerId && !item.resolvedAt,
          ),
        ),
    );
    return () => sub.unsubscribe();
  }, [store]);
  async function resolve(item: ConflictSnapshot, choice: "local" | "remote") {
    setBusy(true);
    setError(false);
    try {
      await store.resolveConflict(item.entity, item.recordId, choice);
      onResolved();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (!items.length) return null;
  return (
    <section className="panel sync-conflicts" aria-labelledby="conflicts-title">
      <h2 id="conflicts-title">{t.conflictTitle}</h2>
      <p>{t.conflictHelp}</p>
      {error && <p role="alert">{t.storageError}</p>}
      {items.map((item) => (
        <article className="conflict-item" key={item.entity + item.recordId}>
          <h3>{String(item.local.name ?? item.local.note ?? t.attention)}</h3>
          {item.reason === "record_deleted" && <p>{t.deletedRemote}</p>}
          {item.reason === "closed_season" && <p>{t.closedSeason}</p>}
          {(item.fields.length
            ? item.fields
            : Object.keys(item.changes ?? {})
          ).map((field) => (
            <div className="conflict-values" key={field}>
              <h4>
                {field === "name"
                  ? t.fieldLabel
                  : field === "note"
                    ? t.note
                    : field}
              </h4>
              <dl>
                <div>
                  <dt>{t.localValue}</dt>
                  <dd>{String(item.local[field] ?? "")}</dd>
                </div>
                <div>
                  <dt>{t.remoteValue}</dt>
                  <dd>
                    {item.remote.deletedAt
                      ? t.deletedRemote
                      : String(item.remote[field] ?? "")}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
          <div className="writing-actions">
            {item.reason !== "closed_season" && (
              <button
                className="secondary-button"
                disabled={busy}
                onClick={() => void resolve(item, "local")}
              >
                {t.keepMine}
              </button>
            )}
            <button
              className="primary-button"
              disabled={busy}
              onClick={() => void resolve(item, "remote")}
            >
              {t.useServer}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
