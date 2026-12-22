"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { v4 as newRecordId } from "uuid";
import {
  ArrowLeft,
  Check,
  Languages,
  LogOut,
  Plus,
  Sprout,
} from "lucide-react";
import en from "../messages/account-en.json";
import hi from "../messages/account-hi.json";

type Field = { id: string; name: string };
type Observation = { id: string; note: string | null; observedAt: string };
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
  const [locale, setLocale] = useState<"en" | "hi">("en");
  const t = locale === "en" ? en : hi;
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"" | "error" | "invalidCode">("");
  const [message, setMessage] = useState<keyof typeof en | "">("");
  const [showSignIn, setShowSignIn] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [fields, setFields] = useState<Field[]>([]);
  const [fieldId, setFieldId] = useState("");
  const [fieldName, setFieldName] = useState("");
  const [note, setNote] = useState("");
  const [observations, setObservations] = useState<Observation[]>([]);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    if (!note.trim()) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [note]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const refresh = useCallback(async () => {
    const p = await api("/api/auth/principal");
    setPrincipal(p.principal ?? null);
    if (p.principal) {
      const f = await api("/api/fields");
      const items: Field[] = f.items ?? f;
      setFields(items);
      setFieldId((previous) =>
        items.some((item) => item.id === previous)
          ? previous
          : (items[0]?.id ?? ""),
      );
    } else {
      setFields([]);
      setFieldId("");
      setObservations([]);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve()
      .then(refresh)
      .catch(() => setError("error"))
      .finally(() => setLoaded(true));
  }, [refresh]);
  useEffect(() => {
    let active = true;
    if (!fieldId) return;
    api(`/api/observations?fieldId=${encodeURIComponent(fieldId)}`)
      .then((result) => {
        if (active) setObservations(result.items ?? result);
      })
      .catch(() => {
        if (active) setError("error");
      });
    return () => {
      active = false;
    };
  }, [fieldId]);
  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (error) {
      setError(
        error instanceof Error &&
          error.message.includes("Invalid or expired code")
          ? "invalidCode"
          : "error",
      );
    } finally {
      setBusy(false);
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
    if (note.trim()) {
      setMessage("unsaved");
      return;
    }
    void perform(async () => {
      await api("/api/auth/verify-code", { email, code });
      setCode("");
      setSent(false);
      await refresh();
    });
  }
  function addField(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      await api("/api/fields", {
        id: newRecordId(),
        name: fieldName.trim(),
      });
      setFieldName("");
      await refresh();
      setMessage("saved");
    });
  }
  function saveNote(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      await api("/api/observations", {
        id: newRecordId(),
        fieldId,
        note: note.trim(),
        observedAt: new Date().toISOString(),
      });
      setNote("");
      const result = await api(
        `/api/observations?fieldId=${encodeURIComponent(fieldId)}`,
      );
      setObservations(result.items ?? result);
      setMessage("saved");
    });
  }
  const importPending = !!(
    principal?.kind === "user" && principal.guestRecords
  );
  const accessPanel = (
    <section className="panel account-access" aria-labelledby="account-title">
      <div className="section-heading">
        <h2 id="account-title" tabIndex={-1}>
          {t.account}
        </h2>
        {principal && (
          <span className="status-label">
            {principal.kind === "guest" ? t.guestLabel : t.signedIn}
          </span>
        )}
      </div>
      {principal?.kind === "user" ? (
        <>
          <p>{principal.email}</p>
          <button
            className="secondary-button"
            disabled={busy}
            onClick={() =>
              void perform(async () => {
                if (note.trim()) {
                  setMessage("unsaved");
                  return;
                }
                await api("/api/auth/logout", {});
                await refresh();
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
                    await api("/api/account/import", { confirm: true });
                    await refresh();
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
          {(!principal || showSignIn) && (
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
          {!principal && (
            <button
              className="secondary-button guest-start"
              disabled={busy || !online}
              onClick={() =>
                void perform(async () => {
                  await api("/api/auth/guest", {});
                  await refresh();
                })
              }
            >
              {t.guest}
            </button>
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
        <Link href="/" className="account-back">
          <ArrowLeft size={18} aria-hidden="true" />
          {t.back}
        </Link>
        <div className="page-heading">
          <div>
            <h1>{t.title}</h1>
            <p>{principal ? t.connectedIntro : t.intro}</p>
          </div>
          {principal && (
            <a className="secondary-button" href="#account-title">
              {t.account}
            </a>
          )}
        </div>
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
        {!loaded ? (
          <p role="status">{t.loading}</p>
        ) : (
          <>
            {(!principal || importPending) && accessPanel}
            {principal && (
              <div className="records-layout">
                <section className="panel" aria-labelledby="fields-title">
                  <h2 id="fields-title">{t.fields}</h2>
                  <p className="section-note">{t.notice}</p>
                  {fields.length === 0 && (
                    <p className="empty-records">{t.empty}</p>
                  )}
                  <details className="field-create" open={fields.length === 0}>
                    <summary>{fields.length ? t.anotherField : t.add}</summary>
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
                        disabled={busy || !online || !fieldName.trim()}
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
                          setObservations([]);
                          setMessage("");
                        }}
                        disabled={busy || !!note.trim()}
                      >
                        {fields.map((field) => (
                          <option key={field.id} value={field.id}>
                            {field.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </section>
                <section className="panel" aria-labelledby="journal-title">
                  <h2 id="journal-title">{t.journal}</h2>
                  {fieldId ? (
                    <>
                      <p className="section-note">
                        {fields.find((field) => field.id === fieldId)?.name}
                      </p>
                      <form className="account-form" onSubmit={saveNote}>
                        <label htmlFor="record-note">{t.note}</label>
                        <textarea
                          aria-describedby="draft-notice"
                          id="record-note"
                          value={note}
                          maxLength={2000}
                          onChange={(event) => setNote(event.target.value)}
                          required
                          rows={3}
                        />
                        <p id="draft-notice">{t.draftNotice}</p>
                        <button
                          className="primary-button"
                          disabled={busy || !online || !note.trim()}
                        >
                          {busy ? t.working : t.save}
                        </button>
                      </form>
                      {observations.length === 0 ? (
                        <p className="empty-records">{t.noVisits}</p>
                      ) : (
                        <ol className="timeline">
                          {observations.map((observation) => (
                            <li key={observation.id}>
                              <time dateTime={observation.observedAt}>
                                {new Date(
                                  observation.observedAt,
                                ).toLocaleString(
                                  locale === "hi" ? "hi-IN" : "en-IN",
                                )}
                              </time>
                              <p>{observation.note}</p>
                            </li>
                          ))}
                        </ol>
                      )}
                    </>
                  ) : (
                    <p className="empty-records">{t.empty}</p>
                  )}
                </section>
              </div>
            )}
            {principal && !importPending && accessPanel}
          </>
        )}
        <footer className="preview-footer">
          <p>{t.previewNote}</p>
        </footer>
      </main>
    </div>
  );
}
