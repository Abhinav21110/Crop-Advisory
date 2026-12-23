"use client";
import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type FormEvent,
} from "react";
import Link from "next/link";
import { liveQuery } from "dexie";
import { LocalStore, type LocalRecord, type SyncState } from "../lib/offline";
import {
  synchronize,
  SessionChanged,
  SessionExpired,
} from "../lib/sync/coordinator";
import SyncConflicts from "./sync-conflicts";
import OfflineInstall from "./offline-install";
import SeasonWorkflow from "./season-workflow";
import ConcernWorkflow from "./concern-workflow";
import TodayWorkflow from "./today-workflow";
import { FieldWeather } from "./field-weather";
import SymptomChecklist from "./symptom-checklist";
import JournalTools from "./journal-tools";
import ObservationInput from "./observation-input";
import ObservationPhoto from "./observation-photo";
import VisitConcern from "./visit-concern";
import { displayObservationNote } from "../lib/daily/notes";
import { useWorkspaceLocale } from "../lib/use-workspace-locale";
import { v4 as newRecordId } from "uuid";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  CircleUserRound,
  Leaf,
  MapPinned,
  NotebookPen,
  Languages,
  LogOut,
  Plus,
  Sprout,
} from "lucide-react";
import en from "../messages/account-en.json";
import hi from "../messages/account-hi.json";

type Field = {
  id: string;
  name: string;
  syncState: SyncState;
  archived?: boolean;
  record: LocalRecord;
};
type Observation = {
  seasonId?: string;
  fieldId: string;
  id: string;
  note: string | null;
  observedAt: string;
  syncState: SyncState;
};
type Principal = {
  ownerId: string;
  kind: "guest" | "user";
  email?: string;
  guestRecords?: number;
};
async function api(path: string, body?: object) {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error ?? "request failed");
  }
  return response.json();
}
export default function AccountWorkspace() {
  const [locale, setLocale] = useWorkspaceLocale();
  const t = locale === "en" ? en : hi;
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<
    "" | "error" | "invalidCode" | "storageError"
  >("");
  const [message, setMessage] = useState<keyof typeof en | "">("");
  const [showSignIn, setShowSignIn] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [fields, setFields] = useState<Field[]>([]);
  const [fieldId, setFieldId] = useState("");
  const [seasonId, setSeasonId] = useState("");
  const [seasonRecord, setSeasonRecord] = useState<LocalRecord>();
  const selectedSeason =
    principal &&
    seasonRecord?.ownerId === principal.ownerId &&
    seasonId &&
    seasonRecord?.id === seasonId &&
    seasonRecord.data.fieldId === fieldId &&
    !seasonRecord.deleted
      ? seasonRecord
      : undefined;
  const activeCrop =
    typeof selectedSeason?.data.crop === "string"
      ? selectedSeason.data.crop
      : "";
  const [concernId, setConcernId] = useState("");
  const [linkConcern, setLinkConcern] = useState(false);
  const closedSeason = selectedSeason?.data.status === "closed";
  const [photoDirty, setPhotoDirty] = useState(false);
  const [seasonDirty, setSeasonDirty] = useState(false);
  const [concernDirty, setConcernDirty] = useState(false);
  const [taskDirty, setTaskDirty] = useState(false);
  const [visitDrafts, setVisitDrafts] = useState<Record<string, boolean>>({});
  const visitDirty = Object.values(visitDrafts).some(Boolean);
  const trackVisitDirty = useCallback(
    (id: string, dirty: boolean) =>
      setVisitDrafts((old) =>
        old[id] === dirty ? old : { ...old, [id]: dirty },
      ),
    [],
  );
  const workflowDirty =
    photoDirty || seasonDirty || concernDirty || taskDirty || visitDirty;
  const [fieldName, setFieldName] = useState("");
  const [note, setNote] = useState("");
  const [observations, setObservations] = useState<Observation[]>([]);

  const [online, setOnline] = useState(true);
  const [store, setStore] = useState<LocalStore | null>(null);
  const storeRef = useRef<LocalStore | null>(null);
  const abortRef = useRef(new AbortController());
  const noteRef = useRef("");
  const [verified, setVerified] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncIssue, setSyncIssue] = useState<
    "" | "sessionExpired" | "accountChanged" | "error"
  >("");
  const [pendingCount, setPendingCount] = useState(0);
  const [attentionCount, setAttentionCount] = useState(0);
  const [guard, setGuard] = useState(false);
  const [exported, setExported] = useState(false);
  const backupSignature = useRef("");
  const pendingSignature = useRef("");
  const [leaveConfirmed, setLeaveConfirmed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editedName, setEditedName] = useState("");
  function cachedPrincipal(): Principal | null {
    try {
      const raw = JSON.parse(
        localStorage.getItem("cropcare.activeOwner") ?? "null",
      );
      return raw &&
        typeof raw.ownerId === "string" &&
        ["user", "guest"].includes(raw.kind)
        ? raw
        : null;
    } catch {
      return null;
    }
  }
  function activate(p: Principal, isVerified: boolean) {
    if (abortRef.current.signal.aborted)
      abortRef.current = new AbortController();
    if (storeRef.current?.ownerId !== p.ownerId) {
      abortRef.current.abort();
      abortRef.current = new AbortController();
      const local = new LocalStore(p.ownerId);
      storeRef.current = local;
      setStore(local);
      setFields([]);
      setObservations([]);
      setPhotoDirty(false);
      setSeasonDirty(false);
      setConcernDirty(false);
      setTaskDirty(false);
      setVisitDrafts({});
      setFieldId("");
      setSeasonId("");
      setConcernId("");
      noteRef.current = "";
      setNote("");
      setGuard(false);
      setExported(false);
      setLeaveConfirmed(false);
    }
    setPrincipal(p);
    setVerified(isVerified);
    localStorage.setItem("cropcare.activeOwner", JSON.stringify(p));
  }
  function lockWorkspace() {
    abortRef.current.abort();
    storeRef.current = null;
    setStore(null);
    setPrincipal(null);
    setVerified(false);
    setFields([]);
    setObservations([]);
    setFieldId("");
    noteRef.current = "";
    setNote("");
    setPhotoDirty(false);
    setSeasonDirty(false);
    setConcernDirty(false);
    setTaskDirty(false);
    setVisitDrafts({});
    setPendingCount(0);
    setAttentionCount(0);
  }
  const refresh = useCallback(async () => {
    if (localStorage.getItem("cropcare.locked") === "yes") {
      lockWorkspace();
      return;
    }
    const cached = cachedPrincipal();
    if (!navigator.onLine) {
      if (cached) activate(cached, false);
      return;
    }
    try {
      const result = await api("/api/auth/principal");
      if (result.principal) {
        activate(result.principal, true);
        setSyncIssue("");
      } else if (cached) {
        activate(cached, false);
        setSyncIssue("sessionExpired");
      } else lockWorkspace();
    } catch {
      if (cached) activate(cached, false);
      else throw new Error("connection_failed");
    }
    // Owner activation is deliberate: no server record reads occur until principal verification.
  }, []);
  async function syncNow(selected = storeRef.current) {
    if (!selected || !navigator.onLine) return;
    if (storeRef.current !== selected) return;
    setSyncing(true);
    try {
      await synchronize(selected, abortRef.current.signal);
      if (storeRef.current === selected) {
        setSyncIssue("");
        setVerified(true);
      }
    } catch (problem) {
      if (storeRef.current !== selected) return;
      if (problem instanceof SessionChanged) {
        localStorage.removeItem("cropcare.activeOwner");
        lockWorkspace();
        setSyncIssue("accountChanged");
        await refresh();
      } else if (problem instanceof SessionExpired) {
        setVerified(false);
        setSyncIssue("sessionExpired");
      } else if (!(
        problem instanceof DOMException && problem.name === "AbortError"
      ))
        setSyncIssue("error");
    } finally {
      if (storeRef.current === selected) setSyncing(false);
    }
  }
  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void syncNow();
    };
    const switched = (event: StorageEvent) => {
      if (
        event.key === "cropcare.locked" ||
        event.key === "cropcare.activeOwner"
      )
        void refresh();
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("storage", switched);
    void Promise.resolve()
      .then(() => {
        setOnline(navigator.onLine);
        return refresh();
      })
      .catch(() => setError("error"))
      .finally(() => setLoaded(true));
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("storage", switched);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);
  useEffect(() => {
    if (!store) return;
    const sub = liveQuery(async () => ({
      records: await store.list(),
      operations: await store.allOperations(),
      media: await store.pendingMedia(),
    })).subscribe(({ records, operations, media }) => {
      if (storeRef.current !== store) return;
      setFields(
        records
          .filter((row) => row.entity === "field" && !row.deleted)
          .map((row) => ({
            id: row.id,
            name: String(row.data.name),
            archived: !!row.data.archived,
            syncState: row.syncState,
            record: row,
          })),
      );
      setObservations(
        records
          .filter((row) => row.entity === "observation" && !row.deleted)
          .map((row) => ({
            id: row.id,
            note: typeof row.data.note === "string" ? row.data.note : null,
            observedAt: String(row.data.observedAt ?? row.data.createdAt),
            syncState: row.syncState,
            fieldId: String(row.data.fieldId),
            seasonId: row.data.seasonId ? String(row.data.seasonId) : undefined,
          })),
      );
      const signature = JSON.stringify([
        operations.map((op) => [op.operationId, op.revision]).sort(),
        media.map((item) => [item.id, item.blob.size]).sort(),
      ]);
      pendingSignature.current = signature;
      setExported(backupSignature.current === signature);
      setPendingCount(operations.length + media.length);
      setAttentionCount(
        operations.filter(
          (op) => op.status === "conflict" || op.status === "blocked",
        ).length + media.filter((item) => item.status === "blocked").length,
      );
      setFieldId((previous) =>
        records.some(
          (row) =>
            row.entity === "field" && row.id === previous && !row.deleted,
        )
          ? previous
          : (records.find((row) => row.entity === "field" && !row.deleted)
              ?.id ?? ""),
      );
    });
    void Promise.resolve().then(() => syncNow(store));
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void syncNow(store);
    }, 10000);
    const focus = () => void syncNow(store);
    window.addEventListener("focus", focus);
    return () => {
      sub.unsubscribe();
      clearInterval(timer);
      window.removeEventListener("focus", focus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);
  useEffect(() => {
    if (!store || !seasonId) return;
    let live = true;
    const sub = liveQuery(() => store.get("season", seasonId)).subscribe(
      (row) => {
        if (live && storeRef.current === store) setSeasonRecord(row);
      },
    );
    return () => {
      live = false;
      sub.unsubscribe();
    };
  }, [store, seasonId]);
  useEffect(() => {
    if (!store || !fieldId) return;
    let live = true;
    store.db.metadata.get("draft:" + fieldId).then((row) => {
      if (
        live &&
        storeRef.current === store &&
        typeof row?.value === "string"
      ) {
        noteRef.current = row.value;
        setNote(row.value);
      }
    });
    return () => {
      live = false;
    };
  }, [store, fieldId]);
  useEffect(() => {
    if (!note.trim() && !fieldName.trim() && !editing && !workflowDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [note, fieldName, editing, workflowDirty]);
  function writeNote(value: string) {
    noteRef.current = value;
    setNote(value);
    if (store && fieldId)
      void store.db.metadata
        .put({ key: "draft:" + fieldId, value })
        .catch(() => setError("storageError"));
  }
  function addSymptomNote(text: string) {
    const previous = noteRef.current;
    const next = previous.trim() ? previous + "\n\n" + text : text;
    if (next.length > 2000) return false;
    writeNote(next);
    return true;
  }
  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (problem) {
      setError(
        problem instanceof Error &&
          problem.message.includes("Invalid or expired code")
          ? "invalidCode"
          : "error",
      );
    } finally {
      setBusy(false);
    }
  }
  function mayChangeAccount(reauth = false) {
    if (note.trim() || fieldName.trim() || editing || workflowDirty) {
      setMessage("unsaved");
      return false;
    }
    if (pendingCount > 0 && !reauth && !(exported && leaveConfirmed)) {
      setGuard(true);
      return false;
    }
    return true;
  }
  async function exportBackup() {
    if (!store) return;
    try {
      const payload = await store.exportPending();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "cropcare-pending-records.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      backupSignature.current = pendingSignature.current;
      setExported(true);
      setMessage("exported");
    } catch {
      setError("storageError");
    }
  }
  function requestCode(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      await api("/api/auth/request-code", { email });
      setSent(true);
    });
  }
  function verifyCode(event: FormEvent) {
    event.preventDefault();
    const reauth =
      principal?.kind === "user" &&
      !verified &&
      principal.email?.toLowerCase() === email.trim().toLowerCase();
    if (!mayChangeAccount(!!reauth)) return;
    void perform(async () => {
      abortRef.current.abort();
      await api("/api/auth/verify-code", { email, code });
      localStorage.removeItem("cropcare.locked");
      setCode("");
      setSent(false);
      setLeaveConfirmed(false);
      await refresh();
    });
  }
  function addField(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    const selected = store;
    setBusy(true);
    setError("");
    void selected
      .save("field", newRecordId(), {
        name: fieldName.trim(),
        timezone: "Asia/Kolkata",
      })
      .then((record) => {
        if (storeRef.current !== selected) return;
        setFieldName("");
        setFieldId(record.id);
        setSeasonId("");
        setConcernId("");
        setLinkConcern(false);
        setSeasonRecord(undefined);
        setMessage("saved");
        setExported(false);
        setLeaveConfirmed(false);
        void syncNow(selected);
      })
      .catch(() => setError("storageError"))
      .finally(() => setBusy(false));
  }
  async function saveFieldName(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    try {
      await store.save("field", fieldId, { name: editedName.trim() });
      setEditing(false);
      setMessage("saved");
      setExported(false);
      void syncNow();
    } catch {
      setError("storageError");
    }
  }
  const selectedField = fields.find((field) => field.id === fieldId);
  const canWriteVisit =
    !!selectedField && !selectedField.archived && !closedSeason;
  const visibleObservations = observations
    .filter(
      (item) => item.fieldId === fieldId && (item.seasonId ?? "") === seasonId,
    )
    .sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  const stateLabel = (state: SyncState) =>
    state === "synced"
      ? t.synced
      : state === "conflict" || state === "blocked"
        ? t.attention
        : t.pending;
  const importPending = !!(
    verified &&
    principal?.kind === "user" &&
    principal.guestRecords
  );
  const accessPanel = (
    <section
      className={principal ? "panel account-access" : "account-entry"}
      aria-labelledby="account-title"
    >
      {principal && (
        <div className="section-heading">
          <h2 id="account-title" tabIndex={-1}>
            {t.account}
          </h2>
          {principal && (
            <span className="status-label">
              {principal.kind === "guest"
                ? t.guestLabel
                : verified
                  ? t.signedIn
                  : t.cachedOwner}
            </span>
          )}
        </div>
      )}
      {principal && !online && (
        <p className="section-note">{t.connectAccounts}</p>
      )}
      {principal?.kind === "user" && verified ? (
        <>
          <p>{principal.email}</p>
          <button
            className="secondary-button"
            disabled={busy || !online}
            onClick={() =>
              void perform(async () => {
                if (!mayChangeAccount()) return;
                abortRef.current.abort();
                await api("/api/auth/logout", {});
                localStorage.setItem("cropcare.locked", "yes");
                localStorage.removeItem("cropcare.activeOwner");
                lockWorkspace();
              })
            }
          >
            <LogOut size={18} aria-hidden="true" />
            {t.signOut}
          </button>
          {!!principal.guestRecords && (
            <div className="import-prompt">
              <h3>{t.importTitle}</h3>
              <p>{t.importInfo}</p>
              <p>
                {principal.guestRecords} {t.count}
              </p>
              <button
                className="primary-button"
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    if (!mayChangeAccount()) return;
                    await api("/api/account/import", { confirm: true });
                    await refresh();
                    await syncNow();
                    setMessage("imported");
                  })
                }
              >
                {t.import}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {!principal && (
            <div className="guest-onboarding">
              <h1 id="account-title">
                {locale === "en" ? (
                  <>
                    Your <span>crop-care</span> plan
                  </>
                ) : (
                  t.title
                )}
              </h1>
              <p className="entry-intro">{t.intro}</p>
              <div className="entry-actions">
                <button
                  className="primary-button guest-start"
                  disabled={busy || !online}
                  onClick={() =>
                    void perform(async () => {
                      await api("/api/auth/guest", {});
                      localStorage.removeItem("cropcare.locked");
                      await refresh();
                    })
                  }
                >
                  {busy ? t.working : t.guest}
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
                <Link href="/preview" className="secondary-button">
                  <BookOpen size={19} aria-hidden="true" /> {t.sample}
                </Link>
              </div>
              <p className="entry-privacy">
                {online ? t.guestHelp : t.firstConnection}
              </p>
              <details className="optional-signin">
                <summary>{t.signInEmail}</summary>
                <form
                  className="account-form"
                  onSubmit={sent ? verifyCode : requestCode}
                >
                  <label htmlFor="email">{t.email}</label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    disabled={busy || sent}
                  />
                  {sent && (
                    <>
                      <p role="status">{t.sent}</p>
                      <label htmlFor="code">{t.code}</label>
                      <input
                        id="code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        minLength={6}
                        maxLength={6}
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                        required
                      />
                    </>
                  )}
                  <div className="writing-actions">
                    <button
                      className="secondary-button"
                      disabled={busy || !online}
                    >
                      {busy ? t.working : sent ? t.verify : t.send}
                    </button>
                    {sent && (
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={busy}
                        onClick={() => {
                          setSent(false);
                          setCode("");
                        }}
                      >
                        {t.cancel}
                      </button>
                    )}
                  </div>
                </form>
                <p className="section-note">
                  {t.mail} {sent && t.codeHelp}
                </p>
              </details>
            </div>
          )}
          {!principal && <div className="entry-landscape" aria-hidden="true" />}
          {principal?.kind === "guest" && (
            <p className="section-note">{t.guestNotice}</p>
          )}
          {principal?.kind === "guest" && !showSignIn && (
            <button
              className="secondary-button"
              onClick={() => setShowSignIn(true)}
            >
              {t.keepRecords}
            </button>
          )}
          {((principal?.kind === "user" && !verified) || showSignIn) && (
            <>
              <form
                className="account-form"
                onSubmit={sent ? verifyCode : requestCode}
              >
                <label htmlFor="email">{t.email}</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  disabled={busy || sent}
                />
                {sent && (
                  <>
                    <p role="status">{t.sent}</p>
                    <label htmlFor="code">{t.code}</label>
                    <input
                      id="code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      minLength={6}
                      maxLength={6}
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      required
                    />
                  </>
                )}
                <div className="writing-actions">
                  <button className="primary-button" disabled={busy || !online}>
                    {busy ? t.working : sent ? t.verify : t.send}
                  </button>
                  {sent && (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={busy}
                      onClick={() => {
                        setSent(false);
                        setCode("");
                      }}
                    >
                      {t.cancel}
                    </button>
                  )}
                </div>
              </form>
              <p className="section-note">
                {t.mail} {sent && t.codeHelp}
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
  return (
    <div className="account-shell">
      <a className="skip-link" href="#account-main">
        {t.skip}
      </a>
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <Sprout aria-hidden="true" />
          </span>
          CropCare
        </Link>
        <button
          className="language-button"
          aria-label={t.language}
          onClick={() => setLocale(locale === "en" ? "hi" : "en")}
        >
          <Languages size={19} aria-hidden="true" />
          {t.other}
        </button>
      </header>
      <main id="account-main" className="account-main" tabIndex={-1}>
        {principal && (
          <div className="page-heading workspace-heading">
            <div>
              <h1>{t.title}</h1>
              {selectedField && (
                <p className="planner-context">
                  <MapPinned size={19} aria-hidden="true" />{" "}
                  <span>
                    {selectedField.name}
                    {activeCrop ? " · " + activeCrop : ""}
                  </span>
                </p>
              )}
            </div>
            <a className="secondary-button" href="#account-title">
              <CircleUserRound size={19} aria-hidden="true" />
              {t.account}
            </a>
          </div>
        )}
        {!online && (
          <p className="notice-banner" role="status">
            {t.offline}
          </p>
        )}
        {error && (
          <div className="error-banner" role="alert">
            <p>{t[error]}</p>
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() => void perform(refresh)}
            >
              {t.retry}
            </button>
          </div>
        )}
        {message && (
          <p className="success-banner" role="status">
            <Check size={18} aria-hidden="true" />
            {t[message]}
          </p>
        )}
        {loaded && principal && store && fields.length > 0 && (
          <nav
            className="workspace-nav"
            aria-label={locale === "hi" ? "खेत के काम" : "Field workflow"}
          >
            <a href="#today-title">
              <CalendarCheck size={19} aria-hidden="true" />
              {locale === "hi" ? "आज" : "Today"}
            </a>
            {selectedField && (
              <>
                <a href="#journal-title">
                  <NotebookPen size={19} aria-hidden="true" />
                  {canWriteVisit ? t.addObservation : t.journal}
                </a>
                <a href="#concerns-title">
                  <Leaf size={19} aria-hidden="true" />
                  {locale === "hi" ? "समस्याएँ" : "Concerns"}
                </a>
              </>
            )}
            <a href="#fields-title">
              <Sprout size={19} aria-hidden="true" />
              {t.fields}
            </a>
          </nav>
        )}
        {store && (
          <section className="sync-banner" aria-live="polite">
            <strong>
              {syncing
                ? t.syncing
                : attentionCount
                  ? t.attention
                  : pendingCount
                    ? `${t.pending} · ${pendingCount}`
                    : t.synced}
            </strong>
            {syncIssue && <p>{t[syncIssue]}</p>}
            <details className="storage-help">
              <summary>
                {locale === "hi"
                  ? "सिंक और इस फ़ोन का स्टोरेज"
                  : "Sync and device storage"}
              </summary>
              <div className="writing-actions">
                <button
                  className="secondary-button"
                  disabled={syncing || !online}
                  onClick={() => void syncNow()}
                >
                  {t.syncNow}
                </button>
                <button
                  className="secondary-button"
                  onClick={() => void exportBackup()}
                >
                  {t.exportPending}
                </button>
              </div>
              <p>{t.storageNotice}</p>
            </details>
            {attentionCount > 0 && <p>{t.blockedHelp}</p>}
          </section>
        )}
        {guard && (
          <section className="notice-banner" role="alert">
            <p>{t.pendingGuard}</p>
            <button
              className="secondary-button"
              disabled={!online || syncing}
              onClick={() => void syncNow()}
            >
              {t.syncNow}
            </button>
            <button
              className="secondary-button"
              onClick={() => void exportBackup()}
            >
              {t.exportPending}
            </button>
            {exported && (
              <label className="pending-confirmation">
                <input
                  type="checkbox"
                  checked={leaveConfirmed}
                  onChange={(event) => setLeaveConfirmed(event.target.checked)}
                />
                {t.keepPending}
              </label>
            )}
          </section>
        )}
        {store && (
          <SyncConflicts
            store={store}
            locale={locale}
            onResolved={() => {
              setMessage("changeSaved");
              void syncNow();
            }}
          />
        )}
        {!loaded ? (
          <p role="status">{t.loading}</p>
        ) : (
          <>
            {(!principal || importPending) && accessPanel}
            {principal && (
              <div
                className={
                  fields.length
                    ? "records-layout"
                    : "records-layout first-field"
                }
              >
                {fields.length > 0 && (
                  <div className="work-column">
                    {store && fields.length > 0 && (
                      <TodayWorkflow
                        key={"today:" + store.ownerId + fieldId + seasonId}
                        store={store}
                        fieldId={fieldId}
                        seasonId={seasonId || undefined}
                        locale={locale}
                        onSaved={() => {
                          setMessage("saved");
                          void syncNow();
                        }}
                        onDirty={setTaskDirty}
                      />
                    )}
                    <section
                      className="panel journal-panel"
                      aria-labelledby="journal-title"
                    >
                      <h2 id="journal-title" tabIndex={-1}>
                        {t.journal}
                      </h2>
                      {fieldId ? (
                        <>
                          <p className="section-note">
                            {fields.find((field) => field.id === fieldId)?.name}
                          </p>
                          {concernId && !closedSeason && (
                            <label className="pending-confirmation">
                              <input
                                type="checkbox"
                                checked={linkConcern}
                                onChange={(e) =>
                                  setLinkConcern(e.target.checked)
                                }
                              />
                              {locale === "hi"
                                ? "इस दौरे को चुनी गई समस्या से जोड़ें"
                                : "Link this visit to the selected concern"}
                            </label>
                          )}
                          {store && canWriteVisit ? (
                            <ObservationInput
                              key={store.ownerId + fieldId + seasonId}
                              ownerId={store.ownerId}
                              fieldId={fieldId}
                              seasonId={seasonId || undefined}
                              concernId={
                                linkConcern ? concernId || undefined : undefined
                              }
                              locale={locale}
                              note={note}
                              onNoteChange={writeNote}
                              onDirty={setPhotoDirty}
                              onSaved={() => {
                                setMessage("saved");
                                setExported(false);
                                void syncNow();
                              }}
                            />
                          ) : (
                            <p className="notice-banner">
                              {locale === "hi"
                                ? "यह इतिहास केवल पढ़ने के लिए है। नया दौरा दर्ज करने के लिए चालू खेत और मौसम चुनें।"
                                : "This history is read only. Choose an active field and season to record a new visit."}
                            </p>
                          )}
                          <SymptomChecklist
                            key={
                              "symptoms:" +
                              principal.ownerId +
                              ":" +
                              fieldId +
                              ":" +
                              seasonId
                            }
                            locale={locale}
                            onUseNote={addSymptomNote}
                            canUseNote={canWriteVisit}
                          />
                          <JournalTools
                            key={JSON.stringify([
                              principal.ownerId,
                              fieldId,
                              seasonId,
                            ])}
                            observations={visibleObservations}
                            fieldName={selectedField?.name ?? ""}
                            crop={activeCrop}
                            locale={locale}
                            renderItem={(observation) => (
                              <li key={observation.id}>
                                <time dateTime={observation.observedAt}>
                                  {new Date(
                                    observation.observedAt,
                                  ).toLocaleString(
                                    locale === "hi" ? "hi-IN" : "en-IN",
                                  )}
                                </time>
                                {observation.note && (
                                  <p>
                                    {displayObservationNote(
                                      observation.note,
                                      locale,
                                    )}
                                  </p>
                                )}
                                {store && (
                                  <ObservationPhoto
                                    store={store}
                                    observationId={observation.id}
                                    locale={locale}
                                    onRetry={() => void syncNow()}
                                  />
                                )}
                                <span className="sync-state">
                                  {stateLabel(observation.syncState)}
                                </span>
                                {store &&
                                  !closedSeason &&
                                  !fields.find((field) => field.id === fieldId)
                                    ?.archived && (
                                    <VisitConcern
                                      store={store}
                                      observationId={observation.id}
                                      locale={locale}
                                      onDirty={trackVisitDirty}
                                      onSaved={() => {
                                        setMessage("saved");
                                        void syncNow();
                                      }}
                                    />
                                  )}
                              </li>
                            )}
                          />
                        </>
                      ) : (
                        <p className="empty-records">{t.empty}</p>
                      )}
                    </section>
                    {store && fieldId && (
                      <div id="daily-concerns">
                        <ConcernWorkflow
                          key={store.ownerId + fieldId + seasonId}
                          store={store}
                          fieldId={fieldId}
                          seasonId={seasonId || undefined}
                          locale={locale}
                          onSaved={() => {
                            setMessage("saved");
                            void syncNow();
                          }}
                          onDirty={setConcernDirty}
                          onConcernChange={setConcernId}
                        />
                      </div>
                    )}
                  </div>
                )}
                <div className="context-column">
                  <section className="panel" aria-labelledby="fields-title">
                    <h2 id="fields-title" tabIndex={-1}>
                      {fields.length ? t.fields : t.newField}
                    </h2>
                    <p className="section-note">{t.notice}</p>

                    <details
                      className="field-create"
                      open={fields.length === 0}
                    >
                      <summary hidden={!fields.length}>
                        {fields.length ? t.anotherField : t.add}
                      </summary>
                      <form className="account-form" onSubmit={addField}>
                        <label htmlFor="field-name">{t.fieldName}</label>
                        <input
                          id="field-name"
                          value={fieldName}
                          maxLength={120}
                          onChange={(event) => setFieldName(event.target.value)}
                          required
                        />
                        <button
                          className="primary-button"
                          disabled={
                            busy ||
                            !fieldName.trim() ||
                            !!note.trim() ||
                            editing ||
                            workflowDirty
                          }
                        >
                          <Plus size={19} aria-hidden="true" />
                          {t.add}
                        </button>
                      </form>
                    </details>
                    {fields.length > 0 && (
                      <div className="account-form">
                        <label htmlFor="field-select">{t.select}</label>
                        <select
                          id="field-select"
                          value={fieldId}
                          onChange={(event) => {
                            setFieldId(event.target.value);
                            setSeasonId("");
                            setSeasonRecord(undefined);
                            setConcernId("");
                            setLinkConcern(false);
                            setNote("");
                            setMessage("");
                          }}
                          disabled={
                            busy || !!note.trim() || editing || workflowDirty
                          }
                        >
                          {fields.map((field) => (
                            <option key={field.id} value={field.id}>
                              {field.name}
                              {field.archived
                                ? locale === "hi"
                                  ? " · संग्रहित"
                                  : " · Archived"
                                : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {fieldId && (
                      <>
                        <button
                          className="secondary-button field-edit-button"
                          disabled={
                            busy ||
                            fields.find((field) => field.id === fieldId)
                              ?.syncState === "conflict" ||
                            fields.find((field) => field.id === fieldId)
                              ?.syncState === "blocked"
                          }
                          onClick={() => {
                            setEditing(true);
                            setEditedName(
                              fields.find((field) => field.id === fieldId)
                                ?.name ?? "",
                            );
                          }}
                        >
                          {t.editField}
                        </button>
                        {editing && (
                          <form
                            className="account-form"
                            onSubmit={(event) => void saveFieldName(event)}
                          >
                            <label htmlFor="edited-field-name">
                              {t.newFieldName}
                            </label>
                            <input
                              id="edited-field-name"
                              value={editedName}
                              maxLength={120}
                              required
                              onChange={(event) =>
                                setEditedName(event.target.value)
                              }
                            />
                            <button
                              className="primary-button"
                              disabled={!editedName.trim()}
                            >
                              {t.saveFieldName}
                            </button>
                            <button
                              className="secondary-button"
                              type="button"
                              onClick={() => setEditing(false)}
                            >
                              {t.cancel}
                            </button>
                          </form>
                        )}
                      </>
                    )}
                  </section>
                  {store && fieldId && (
                    <SeasonWorkflow
                      key={"season:" + store.ownerId + fieldId}
                      store={store}
                      fieldId={fieldId}
                      locale={locale}
                      onSaved={() => {
                        setMessage("saved");
                        void syncNow();
                      }}
                      onDirty={setSeasonDirty}
                      onSeasonChange={setSeasonId}
                      hasUnsavedWork={
                        !!note.trim() ||
                        photoDirty ||
                        concernDirty ||
                        taskDirty ||
                        visitDirty ||
                        editing
                      }
                    />
                  )}
                  {store && selectedField && !selectedField.archived && (
                    <FieldWeather
                      key={store.ownerId + ":" + selectedField.id}
                      field={selectedField.record}
                      language={locale}
                      ownerId={store.ownerId}
                    />
                  )}
                </div>
              </div>
            )}
            {principal && !importPending && accessPanel}
          </>
        )}
        <OfflineInstall
          locale={locale}
          pending={
            pendingCount +
            (note.trim() ? 1 : 0) +
            (fieldName.trim() ? 1 : 0) +
            (editing ? 1 : 0) +
            (workflowDirty ? 1 : 0)
          }
        />
        {principal && (
          <footer className="preview-footer">
            <p>{t.previewNote}</p>
            <Link href="/preview">{t.sample}</Link>
          </footer>
        )}
      </main>
    </div>
  );
}
