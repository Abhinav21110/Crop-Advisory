"use client";
import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { v4 as uuid } from "uuid";
import type { LocalRecord, LocalStore } from "../lib/offline";
export default function VisitConcern({
  store,
  observationId,
  locale,
  onSaved,
  onDirty,
}: {
  store: LocalStore;
  observationId: string;
  locale: "en" | "hi";
  onSaved: () => void;
  onDirty?: (id: string, dirty: boolean) => void;
}) {
  const [visit, setVisit] = useState<LocalRecord>();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const hi = locale === "hi";
  useEffect(() => {
    onDirty?.(observationId, !!title.trim());
    return () => onDirty?.(observationId, false);
  }, [title, observationId, onDirty]);
  useEffect(() => {
    const sub = liveQuery(() =>
      store.get("observation", observationId),
    ).subscribe(setVisit);
    return () => sub.unsubscribe();
  }, [store, observationId]);
  if (!visit || visit.data.concernId) return null;
  return (
    <details>
      <summary>
        {hi ? "इस दौरे से समस्या दर्ज करें" : "Track a concern from this visit"}
      </summary>
      <form
        className="account-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setError(false);
          void store.db
            .transaction(
              "rw",
              store.db.records,
              store.db.outbox,
              store.db.metadata,
              async () => {
                const id = uuid();
                await store.save("concern", id, {
                  fieldId: visit.data.fieldId,
                  ...(visit.data.seasonId
                    ? { seasonId: visit.data.seasonId }
                    : {}),
                  title: title.trim(),
                  status: "open",
                });
                await store.save("observation", visit.id, { concernId: id });
              },
            )
            .then(() => {
              setTitle("");
              onSaved();
            })
            .catch(() => setError(true))
            .finally(() => setBusy(false));
        }}
      >
        <label htmlFor={"visit-concern-" + observationId}>
          {hi ? "इस दौरे की समस्या" : "Concern from this visit"}
        </label>
        <input
          id={"visit-concern-" + observationId}
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <button
          className="secondary-button"
          disabled={
            busy ||
            !title.trim() ||
            visit.syncState === "conflict" ||
            visit.syncState === "blocked"
          }
        >
          {hi ? "समस्या से जोड़ें" : "Save and link concern"}
        </button>
        {error && (
          <p role="alert">
            {hi ? "सहेज नहीं सके। फिर कोशिश करें।" : "Could not save. Try again."}
          </p>
        )}
      </form>
    </details>
  );
}
