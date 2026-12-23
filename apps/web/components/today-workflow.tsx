"use client";
import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { v4 as uuid } from "uuid";
import type { LocalStore, LocalRecord } from "../lib/offline";
import {
  agenda,
  dateInZone,
  fieldTimeZone,
  dueFilters,
  type DueFilter,
} from "../lib/daily/agenda";
import styles from "./agenda.module.css";

const copy = {
  en: {
    today: "Follow-ups",
    all: "All dates",
    filter: "Due date",
    scope: "Show follow-ups for",
    allFields: "All fields",
    selected: "Selected field",
    noMatches: "No follow-ups match these filters.",
    clear: "Show all follow-ups",
    empty: "No follow-ups yet. Add a date to remember your next field visit.",
    add: "Plan a follow-up",
    title: "Follow-up title",
    due: "Follow-up date",
    repeat: "Repeat every (days)",
    repeatHelp:
      "Leave empty for one visit. A new occurrence is created after completion syncs.",
    save: "Save follow-up",
    done: "Done",
    check: "How does the crop look?",
    better: "Better",
    same: "Same",
    worse: "Worse",
    note: "Check-up note (optional)",
    complete: "Save check-up",
    cancel: "Cancel follow-up",
    confirm:
      "Cancel this follow-up? Its previous visits will stay in the journal.",
    snooze: "Tomorrow",
    reschedule: "Reschedule",
    newDate: "New follow-up date",
    apply: "Save new date",
    back: "Keep follow-up",
    error: "Could not save on this device. Try again.",
    pending: "Saved on this phone · waiting to sync",
    synced: "Synced",
    attention: "Needs attention — resolve the sync issue first.",
    choose: "Choose a concern (optional)",
    none: "General field visit",
    stop: "Stop repeating after this check-up",
    overdue: "Overdue",
    upcoming: "Upcoming",
    dueToday: "Due today",
    createHelp: "Select an active field and season to plan a visit.",
    history: "Completed follow-ups",
    completed: "Completed",
    field: "Field",
  },
  hi: {
    today: "दोबारा जाँच के काम",
    all: "सभी तारीखें",
    filter: "काम की तारीख",
    scope: "किस खेत के काम दिखाएँ",
    allFields: "सभी खेत",
    selected: "चुना हुआ खेत",
    noMatches: "इन फ़िल्टर के अनुसार कोई काम नहीं है।",
    clear: "सभी काम दिखाएँ",
    empty: "अभी कोई काम नहीं है। अगले खेत दौरे को याद रखने के लिए तारीख जोड़ें।",
    add: "दोबारा जाँच की योजना",
    title: "काम का नाम",
    due: "जाँच की तारीख",
    repeat: "हर कितने दिन दोहराएँ",
    repeatHelp:
      "एक दौरे के लिए खाली छोड़ें। काम पूरा होने और सिंक के बाद अगला काम बनेगा।",
    save: "काम सहेजें",
    done: "पूरा",
    check: "फसल अब कैसी दिखती है?",
    better: "बेहतर",
    same: "वैसी ही",
    worse: "खराब",
    note: "जाँच का नोट (वैकल्पिक)",
    complete: "जाँच सहेजें",
    cancel: "काम रद्द करें",
    confirm: "यह काम रद्द करें? पिछले दौरे डायरी में रहेंगे।",
    snooze: "कल",
    reschedule: "तारीख बदलें",
    newDate: "जाँच की नई तारीख",
    apply: "नई तारीख सहेजें",
    back: "काम रखें",
    error: "इस डिवाइस पर सहेज नहीं सके। फिर कोशिश करें।",
    pending: "इस फ़ोन पर सहेजा · सिंक बाकी",
    synced: "सिंक हो गया",
    attention: "ध्यान दें — पहले सिंक की समस्या हल करें।",
    choose: "समस्या चुनें (वैकल्पिक)",
    none: "खेत का सामान्य दौरा",
    stop: "इस जाँच के बाद दोहराना बंद करें",
    overdue: "तारीख बीत गई",
    upcoming: "आने वाला",
    dueToday: "आज करना है",
    createHelp: "दौरे की योजना के लिए चालू खेत और मौसम चुनें।",
    history: "पूरे किए गए काम",
    completed: "पूरा हुआ",
    field: "खेत",
  },
};
export default function TodayWorkflow({
  store,
  fieldId,
  seasonId,
  locale,
  onSaved,
  onDirty,
}: {
  store: LocalStore;
  fieldId: string;
  seasonId?: string;
  locale: "en" | "hi";
  onSaved: () => void;
  onDirty?: (dirty: boolean) => void;
}) {
  const t = copy[locale];
  const [records, setRecords] = useState<LocalRecord[]>([]);
  const [filter, setFilter] = useState<DueFilter>("all");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [repeat, setRepeat] = useState("");
  const [concern, setConcern] = useState("");
  const [editing, setEditing] = useState("");
  const [newDate, setNewDate] = useState("");
  const [completing, setCompleting] = useState("");
  useEffect(() => {
    if (editing || completing) return;
    const tick = () => setNow(new Date());
    void Promise.resolve().then(tick);
    const timer = window.setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [editing, completing]);
  const [outcome, setOutcome] = useState("");
  const [note, setNote] = useState("");
  const [stop, setStop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const sub = liveQuery(() => store.list()).subscribe(setRecords);
    return () => sub.unsubscribe();
  }, [store]);
  const dirty = !!(title || due || repeat || concern || editing || completing);
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  const active = records.filter((r) => !r.deleted);
  const fields = active.filter((r) => r.entity === "field");
  const field = fields.find((r) => r.id === fieldId);
  const season = active.find((r) => r.entity === "season" && r.id === seasonId);
  const locked = !!field?.data.archived || season?.data.status === "closed";
  const concerns = active.filter(
    (r) =>
      r.entity === "concern" &&
      r.data.fieldId === fieldId &&
      (r.data.seasonId ?? "") === (seasonId ?? "") &&
      r.data.status !== "resolved",
  );
  const { items, counts, fieldCount } = agenda(
    active,
    selectedOnly ? fieldId : "",
    filter,
    now,
  );
  const filtered = selectedOnly || filter !== "all";
  function resetFilters() {
    setFilter("all");
    setSelectedOnly(false);
  }
  const finished = active.filter(
    (r) =>
      r.entity === "task" &&
      !!r.data.completedAt &&
      r.data.fieldId === fieldId &&
      (r.data.seasonId ?? "") === (seasonId ?? ""),
  );
  async function mutate(
    task: LocalRecord,
    changes: Record<string, unknown>,
    remove = false,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await store.save("task", task.id, changes, remove ? "delete" : undefined);
      setEditing("");
      setCompleting("");
      setOutcome("");
      setNote("");
      setStop(false);
      onSaved();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel today-workflow" aria-labelledby="today-title">
      <h2 id="today-title" tabIndex={-1}>
        {t.today}
      </h2>
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      {(counts.all > 0 || filtered) && (
        <div className={`account-form ${styles.filters}`}>
          <label>
            {t.filter}
            <select
              disabled={busy || !!editing || !!completing}
              value={filter}
              onChange={(e) => setFilter(e.target.value as DueFilter)}
            >
              {dueFilters.map((value) => (
                <option key={value} value={value}>
                  {t[value]} ({counts[value]})
                </option>
              ))}
            </select>
          </label>
          {((fieldCount > 1 && field && !field.data.archived) ||
            selectedOnly) && (
            <label>
              {t.scope}
              <select
                disabled={busy || !!editing || !!completing}
                value={selectedOnly ? "selected" : "all"}
                onChange={(e) => setSelectedOnly(e.target.value === "selected")}
              >
                <option value="all">{t.allFields}</option>
                <option value="selected">
                  {t.selected} · {String(field?.data.name ?? "")}
                </option>
              </select>
            </label>
          )}
        </div>
      )}
      {!items.length && (
        <div className="empty-records" role="status">
          {filtered ? t.noMatches : t.empty}
        </div>
      )}
      {filtered && (
        <button
          disabled={busy || !!editing || !!completing}
          type="button"
          className="text-button"
          onClick={resetFilters}
        >
          {t.clear}
        </button>
      )}
      <ul className="daily-list">
        {items.map(({ task, field: taskField, zone, today, status }) => {
          const disabled =
            busy ||
            (!!editing && editing !== task.id) ||
            (!!completing && completing !== task.id) ||
            ["conflict", "blocked"].includes(task.syncState);
          return (
            <li key={task.id} className="daily-task">
              <div className="section-heading">
                <h3>{String(task.data.title)}</h3>
                <span className="status-label">{t[status]}</span>
              </div>
              <p>
                {String(taskField.data.name ?? t.field)}{" "}
                {task.data.dueDate ? `· ${String(task.data.dueDate)}` : ""}
              </p>
              <p className="section-note">
                {task.syncState === "synced"
                  ? t.synced
                  : ["blocked", "conflict"].includes(task.syncState)
                    ? t.attention
                    : t.pending}
              </p>
              {completing === task.id ? (
                <form
                  className="account-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void mutate(task, {
                      completedAt: new Date().toISOString(),
                      ...(outcome ? { checkup: outcome } : {}),
                      ...(note.trim() ? { completionNote: note.trim() } : {}),
                      ...(stop ? { recurrenceDays: null } : {}),
                    });
                  }}
                >
                  {task.data.concernId ? (
                    <fieldset>
                      <legend>{t.check}</legend>
                      <div className="checkup-options">
                        {(["better", "same", "worse"] as const).map((value) => (
                          <label key={value}>
                            <input
                              type="radio"
                              name="checkup-outcome"
                              value={value}
                              checked={outcome === value}
                              onChange={() => setOutcome(value)}
                              required
                            />
                            {t[value]}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ) : null}
                  <label htmlFor="checkup-note">{t.note}</label>
                  <textarea
                    id="checkup-note"
                    maxLength={2000}
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  {task.data.recurrenceDays ? (
                    <label className="pending-confirmation">
                      <input
                        type="checkbox"
                        checked={stop}
                        onChange={(e) => setStop(e.target.checked)}
                      />
                      {t.stop}
                    </label>
                  ) : null}
                  <div className="writing-actions">
                    <button
                      className="primary-button"
                      disabled={disabled || (!!task.data.concernId && !outcome)}
                    >
                      {t.complete}
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setCompleting("");
                        setOutcome("");
                        setNote("");
                        setStop(false);
                      }}
                    >
                      {t.back}
                    </button>
                  </div>
                </form>
              ) : editing === task.id ? (
                <form
                  className="account-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void mutate(task, { dueDate: newDate });
                  }}
                >
                  <label htmlFor="reschedule-date">{t.newDate}</label>
                  <input
                    id="reschedule-date"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                  />
                  <div className="writing-actions">
                    <button
                      className="primary-button"
                      disabled={disabled || !newDate}
                    >
                      {t.apply}
                    </button>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => setEditing("")}
                    >
                      {t.back}
                    </button>
                  </div>
                </form>
              ) : (
                <div className={`writing-actions ${styles.actions}`}>
                  <button
                    className="primary-button"
                    disabled={disabled}
                    onClick={() => {
                      if (task.data.concernId || task.data.recurrenceDays)
                        setCompleting(task.id);
                      else
                        void mutate(task, {
                          completedAt: new Date().toISOString(),
                        });
                    }}
                  >
                    {t.done}
                  </button>
                  <button
                    className="secondary-button"
                    disabled={disabled}
                    onClick={() =>
                      void mutate(task, { dueDate: dateInZone(zone, 1) })
                    }
                  >
                    {t.snooze}
                  </button>
                  <button
                    className="secondary-button"
                    disabled={disabled}
                    onClick={() => {
                      setEditing(task.id);
                      setNewDate(String(task.data.dueDate ?? today));
                    }}
                  >
                    {t.reschedule}
                  </button>
                  <button
                    className="text-button"
                    disabled={disabled}
                    onClick={() => {
                      if (window.confirm(t.confirm))
                        void mutate(task, {}, true);
                    }}
                  >
                    {t.cancel}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!locked && fieldId ? (
        <details className="daily-create">
          <summary>{t.add}</summary>
          <form
            className="account-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              void store
                .save("task", uuid(), {
                  fieldId,
                  ...(seasonId ? { seasonId } : {}),
                  ...(concern ? { concernId: concern } : {}),
                  title: title.trim(),
                  dueDate: due,
                  timezone: fieldTimeZone(field?.data.timezone),
                  ...(repeat ? { recurrenceDays: Number(repeat) } : {}),
                })
                .then(() => {
                  setFilter("all");
                  setTitle("");
                  setDue("");
                  setRepeat("");
                  setConcern("");
                  onSaved();
                })
                .catch(() => setError(t.error))
                .finally(() => setBusy(false));
            }}
          >
            <label htmlFor="task-title">{t.title}</label>
            <input
              id="task-title"
              value={title}
              maxLength={160}
              required
              onChange={(e) => setTitle(e.target.value)}
            />
            <label htmlFor="task-due">{t.due}</label>
            <input
              id="task-due"
              type="date"
              value={due}
              required
              onChange={(e) => setDue(e.target.value)}
            />
            <label htmlFor="task-concern">{t.choose}</label>
            <select
              id="task-concern"
              value={concern}
              onChange={(e) => setConcern(e.target.value)}
            >
              <option value="">{t.none}</option>
              {concerns.map((c) => (
                <option key={c.id} value={c.id}>
                  {String(c.data.title)}
                </option>
              ))}
            </select>
            <label htmlFor="task-repeat">{t.repeat}</label>
            <input
              id="task-repeat"
              type="number"
              min={1}
              max={365}
              step={1}
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              aria-describedby="task-repeat-help"
            />
            <p id="task-repeat-help" className="section-note">
              {t.repeatHelp}
            </p>
            <button
              className="primary-button"
              disabled={busy || !title.trim() || !due}
            >
              {t.save}
            </button>
          </form>
        </details>
      ) : (
        <p className="section-note">{t.createHelp}</p>
      )}
      {finished.length > 0 && (
        <details>
          <summary>{t.history}</summary>
          <ul className="daily-list">
            {finished.map((task) => (
              <li key={task.id}>
                <strong>{String(task.data.title)}</strong>
                <p>
                  {t.completed} · {String(task.data.completedAt).slice(0, 10)}
                  {task.data.checkup
                    ? ` · ${t[task.data.checkup as "better" | "same" | "worse"]}`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
