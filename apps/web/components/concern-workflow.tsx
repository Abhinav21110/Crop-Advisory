"use client";
import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { v4 as uuid, v5 as stableId } from "uuid";
import { displayObservationNote } from "../lib/daily/notes";
import type { LocalRecord, LocalStore, OutboxEntry } from "../lib/offline";
const copy = {
  en: {
    title: "Field concerns",
    openConcern: "Open a concern",
    create: "Open concern",
    select: "Choose concern",
    status: "Concern status",
    saveStatus: "Save status",
    open: "Open",
    monitoring: "Monitoring",
    treated: "Treated",
    resolved: "Resolved",
    treatment: "Treatment you recorded",
    treatmentHelp:
      "Record only what you did. CropCare does not recommend pesticide products or doses.",
    saveTreatment: "Save treatment and mark treated",
    timeline: "Concern timeline",
    noEvents: "Updates and linked visits will appear here.",
    empty:
      "No concerns for this season. Record a concern when something needs another look.",
    error: "Could not save on this phone. Your text is still here; try again.",
    pending: "Waiting to sync",
    synced: "Synced",
    locked: "This history is read only.",
    visit: "Visit",
    concern_opened: "Concern opened",
    concern_status: "Status changed",
    treatment_recorded: "Treatment recorded",
    task_scheduled: "Follow-up planned",
    task_completed: "Follow-up completed",
    task_rescheduled: "Follow-up rescheduled",
    task_cancelled: "Follow-up cancelled",
    update: "Update",
    better: "Better",
    same: "Same",
    worse: "Worse",
    reopen: "Reopen concern",
  },
  hi: {
    title: "खेत की समस्याएँ",
    openConcern: "समस्या दर्ज करें",
    create: "समस्या खोलें",
    select: "समस्या चुनें",
    status: "समस्या की स्थिति",
    saveStatus: "स्थिति सहेजें",
    open: "खुली",
    monitoring: "निगरानी",
    treated: "उपचार दर्ज",
    resolved: "हल",
    treatment: "आपने जो उपचार किया",
    treatmentHelp:
      "सिर्फ अपना किया हुआ काम दर्ज करें। CropCare कीटनाशक या खुराक की सलाह नहीं देता।",
    saveTreatment: "उपचार सहेजें और स्थिति बदलें",
    timeline: "समस्या का क्रम",
    noEvents: "बदलाव और जुड़े दौरे यहाँ दिखेंगे।",
    empty: "इस मौसम में कोई समस्या नहीं। दोबारा देखने की ज़रूरत हो तो समस्या दर्ज करें।",
    error: "इस फ़ोन पर सहेज नहीं सके। आपकी जानकारी यहीं है; फिर कोशिश करें।",
    pending: "सिंक बाकी",
    synced: "सिंक हो गया",
    locked: "यह इतिहास केवल पढ़ने के लिए है।",
    visit: "दौरा",
    concern_opened: "समस्या खोली गई",
    concern_status: "स्थिति बदली",
    treatment_recorded: "उपचार दर्ज",
    task_scheduled: "जाँच की योजना",
    task_completed: "जाँच पूरी",
    task_rescheduled: "जाँच की तारीख बदली",
    task_cancelled: "जाँच रद्द",
    update: "बदलाव",
    better: "बेहतर",
    same: "वैसी ही",
    worse: "खराब",
    reopen: "समस्या फिर खोलें",
  },
};
const statuses = ["open", "monitoring", "treated", "resolved"] as const;
export default function ConcernWorkflow({
  store,
  fieldId,
  seasonId,
  locale,
  onSaved,
  onDirty,
  onConcernChange,
}: {
  store: LocalStore;
  fieldId: string;
  seasonId?: string;
  locale: "en" | "hi";
  onSaved: () => void;
  onDirty?: (dirty: boolean) => void;
  onConcernChange?: (id: string) => void;
}) {
  const t = copy[locale];
  const [rows, setRows] = useState<LocalRecord[]>([]);
  const [operations, setOperations] = useState<OutboxEntry[]>([]);
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [treatment, setTreatment] = useState("");
  const [statusDraft, setStatusDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const sub = liveQuery(async () => ({
      records: await store.list(),
      operations: await store.allOperations(),
    })).subscribe(({ records, operations }) => {
      setRows(records.filter((r) => !r.deleted));
      setOperations(operations);
    });
    return () => sub.unsubscribe();
  }, [store]);
  const concerns = rows.filter(
    (r) =>
      r.entity === "concern" &&
      r.data.fieldId === fieldId &&
      (r.data.seasonId ?? "") === (seasonId ?? ""),
  );
  const concern = concerns.find((r) => r.id === selected) ?? concerns[0];
  const id = concern?.id ?? "";
  const field = rows.find((r) => r.entity === "field" && r.id === fieldId);
  const season = rows.find((r) => r.entity === "season" && r.id === seasonId);
  const locked = !!field?.data.archived || season?.data.status === "closed";
  useEffect(() => {
    onConcernChange?.(id);
  }, [id, onConcernChange]);
  const dirty = !!(title || treatment || statusDraft !== null);
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  const currentStatus = statusDraft ?? String(concern?.data.status ?? "open");
  const checkupVisits = new Set(
    rows
      .filter(
        (r) =>
          r.entity === "task" && r.data.concernId === id && r.data.completedAt,
      )
      .map((r) => stableId("completion-observation", r.id)),
  );
  const events = rows
    .filter(
      (r) =>
        (r.entity === "observation" || r.entity === "timelineEntry") &&
        r.data.fieldId === fieldId &&
        r.data.concernId === id &&
        !checkupVisits.has(r.id),
    )
    .map((r) => ({
      id: r.entity + r.id,
      at: String(r.data.observedAt ?? r.data.createdAt),
      kind: r.entity === "observation" ? "visit" : String(r.data.kind),
      payload: (r.entity === "observation"
        ? { note: r.data.note }
        : (r.data.payload ?? {})) as Record<string, unknown>,
      pending: r.syncState !== "synced",
    }));
  for (const op of operations.filter(
    (op) =>
      op.entity === "concern" &&
      op.recordId === id &&
      op.status !== "blocked" &&
      op.status !== "conflict",
  )) {
    if (op.action === "create")
      events.push({
        id: op.operationId,
        at: new Date(op.createdAt).toISOString(),
        kind: "concern_opened",
        payload: { title: op.changes.title },
        pending: true,
      });
    if (op.changes.status && op.action !== "create")
      events.push({
        id: op.operationId + "status",
        at: new Date(op.createdAt).toISOString(),
        kind: "concern_status",
        payload: { status: op.changes.status },
        pending: true,
      });
    if (op.changes.treatmentNote)
      events.push({
        id: op.operationId + "treatment",
        at: new Date(op.createdAt).toISOString(),
        kind: "treatment_recorded",
        payload: { note: op.changes.treatmentNote },
        pending: true,
      });
  }
  for (const op of operations.filter(
    (op) => op.entity === "task" && !!op.changes.completedAt,
  )) {
    const task = rows.find((r) => r.entity === "task" && r.id === op.recordId);
    if (task?.data.concernId !== id) continue;
    events.push({
      id: op.operationId,
      at: String(op.changes.completedAt),
      kind: "task_completed",
      payload: {
        title: task.data.title,
        checkup: op.changes.checkup,
        note: op.changes.completionNote,
      },
      pending: true,
    });
  }
  events.sort((a, b) => b.at.localeCompare(a.at));
  function label(value: unknown) {
    return typeof value === "string" && value in t
      ? t[value as keyof typeof t]
      : String(value ?? "");
  }
  async function save(changes: Record<string, unknown>, create = false) {
    if (busy || locked) return;
    setBusy(true);
    setError("");
    try {
      const next = await store.save(
        "concern",
        create ? uuid() : id,
        create
          ? {
              fieldId,
              ...(seasonId ? { seasonId } : {}),
              title: title.trim(),
              status: "open",
            }
          : changes,
      );
      setSelected(next.id);
      setStatusDraft(null);
      setTreatment("");
      if (create) setTitle("");
      onSaved();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="panel concern-workflow"
      aria-labelledby="concerns-title"
    >
      <h2 id="concerns-title" tabIndex={-1}>
        {t.title}
      </h2>
      {locked && <p className="notice-banner">{t.locked}</p>}
      {concerns.length > 0 ? (
        <>
          <div className="account-form">
            <label htmlFor="concern-select">{t.select}</label>
            <select
              id="concern-select"
              value={id}
              disabled={dirty || busy}
              onChange={(e) => setSelected(e.target.value)}
            >
              {concerns.map((c) => (
                <option key={c.id} value={c.id}>
                  {String(c.data.title)} · {label(c.data.status)}
                </option>
              ))}
            </select>
          </div>
          <p className="section-note">
            {concern?.syncState === "synced" ? t.synced : t.pending}
          </p>
          <div className="account-form">
            <label htmlFor="concern-status">{t.status}</label>
            <select
              id="concern-status"
              value={currentStatus}
              disabled={locked || busy}
              onChange={(e) => setStatusDraft(e.target.value)}
            >
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {t[s]}
                </option>
              ))}
            </select>
            <button
              className="secondary-button"
              disabled={locked || busy || statusDraft === null}
              onClick={() => void save({ status: currentStatus })}
            >
              {currentStatus === "open" && concern?.data.status === "resolved"
                ? t.reopen
                : t.saveStatus}
            </button>
          </div>
          {!locked && (
            <details className="treatment-entry">
              <summary>{t.treatment}</summary>
              <p className="section-note">{t.treatmentHelp}</p>
              <form
                className="account-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save({
                    status: "treated",
                    treatmentNote: treatment.trim(),
                  });
                }}
              >
                <label htmlFor="concern-treatment">{t.treatment}</label>
                <textarea
                  id="concern-treatment"
                  maxLength={2000}
                  value={treatment}
                  onChange={(e) => setTreatment(e.target.value)}
                  required
                />
                <button
                  className="secondary-button"
                  disabled={busy || !treatment.trim()}
                >
                  {t.saveTreatment}
                </button>
              </form>
            </details>
          )}
          <h3>{t.timeline}</h3>
          {events.length ? (
            <ol className="concern-timeline">
              {events.map((event) => (
                <li key={event.id}>
                  <div className="section-heading">
                    <strong>{label(event.kind)}</strong>
                    {event.pending && (
                      <span className="sync-state">{t.pending}</span>
                    )}
                  </div>
                  <time dateTime={event.at}>
                    {new Date(event.at).toLocaleString(
                      locale === "hi" ? "hi-IN" : "en-IN",
                    )}
                  </time>
                  {event.payload.title ? (
                    <p>{String(event.payload.title)}</p>
                  ) : null}
                  {event.payload.status ? (
                    <p>{label(event.payload.status)}</p>
                  ) : null}
                  {event.payload.checkup ? (
                    <p>{label(event.payload.checkup)}</p>
                  ) : null}
                  {event.payload.note ? (
                    <p>
                      {displayObservationNote(
                        String(event.payload.note),
                        locale,
                      )}
                    </p>
                  ) : null}
                  {event.payload.dueDate ? (
                    <p>{String(event.payload.dueDate).slice(0, 10)}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="section-note">{t.noEvents}</p>
          )}
        </>
      ) : (
        <p className="empty-records">{t.empty}</p>
      )}
      {!locked && (
        <details open={!concerns.length}>
          <summary>{t.openConcern}</summary>
          <form
            className="account-form"
            onSubmit={(e) => {
              e.preventDefault();
              void save({}, true);
            }}
          >
            <label htmlFor="new-concern">{t.openConcern}</label>
            <input
              id="new-concern"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <button className="primary-button" disabled={busy || !title.trim()}>
              {t.create}
            </button>
          </form>
        </details>
      )}
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
    </section>
  );
}
