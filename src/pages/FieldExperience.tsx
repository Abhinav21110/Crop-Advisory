import { FormEvent, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Leaf, MapPin, CloudRain, ArrowRight, Sprout } from "lucide-react";
import "./field-experience.css";

type Field = {
  id: string;
  name: string;
  location: string;
  crop: string;
  stage: string;
  conditions: { temperatureC: number; rainChance: number; period: string };
  suggestion: { title: string; reason: string };
};
type Observation = { id: string; note: string; createdAt: string };
type Workspace = { field: Field; observations: Observation[] };

async function request<T>(
  path: string,
  init?: RequestInit,
  allowNotFound = false,
): Promise<T | null> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  const body = await response.json().catch(() => null);
  if (!body || typeof body !== "object")
    throw new Error(
      "The field service returned an unreadable response. Try again.",
    );
  if (allowNotFound && response.status === 404) return null;
  if (!response.ok)
    throw new Error(body.error || "Could not reach your field. Try again.");
  return body as T;
}

function useWorkspace() {
  return useQuery({
    queryKey: ["workspace"],
    queryFn: () => request<Workspace>("/api/workspace", undefined, true),
  });
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="field-app">
      <header className="field-header">
        <Link to="/" className="field-brand">
          <span className="field-mark">
            <Leaf size={21} aria-hidden="true" />
          </span>
          <span>CropCare</span>
        </Link>
        <nav aria-label="Main navigation">
          <NavLink to="/" end>
            Today
          </NavLink>
          <NavLink to="/fields">Fields</NavLink>
          <Link to="/dashboard" className="legacy-link">
            Advisory dashboard
          </Link>
        </nav>
      </header>
      {children}
      <footer className="field-mobile-footer">
        <Link to="/dashboard">Advisory dashboard</Link>
      </footer>
    </div>
  );
}

function EmptyField() {
  const client = useQueryClient();
  const openSample = useMutation({
    mutationFn: () =>
      request<Workspace>("/api/workspace/sample", {
        method: "POST",
        body: "{}",
      }),
    onSuccess: (data) => client.setQueryData(["workspace"], data),
  });
  return (
    <main className="field-main empty-screen">
      <div className="empty-copy">
        <h1>Start with one field.</h1>
        <p className="lead">
          Keep your next check and your own field observations together.
        </p>
        <button
          className="field-button"
          onClick={() => openSample.mutate()}
          disabled={openSample.isPending}
        >
          {openSample.isPending ? "Opening sample field…" : "Open sample field"}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        {openSample.isError && (
          <p className="field-error" role="alert">
            {openSample.error.message}{" "}
            <button className="text-button" onClick={() => openSample.mutate()}>
              Try again
            </button>
          </p>
        )}
      </div>
    </main>
  );
}

function FieldSummary({ field }: { field: Field }) {
  return (
    <section className="field-context" aria-label="Field context">
      <div className="field-context-title">
        <div>
          <p className="eyebrow">Your field</p>
          <h2>{field.name}</h2>
        </div>
        <Sprout size={25} aria-hidden="true" />
      </div>
      <p className="field-location">
        <MapPin size={16} aria-hidden="true" />
        {field.location}
      </p>
      <div className="field-crop">
        <span>{field.crop}</span>
        <span>{field.stage}</span>
      </div>
    </section>
  );
}

function Today({ workspace }: { workspace: Workspace }) {
  const [note, setNote] = useState("");
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (text: string) =>
      request<{ observation: Observation }>("/api/observations", {
        method: "POST",
        body: JSON.stringify({ note: text }),
      }),
    onSuccess: (result) => {
      if (result)
        client.setQueryData<Workspace>(["workspace"], (current) =>
          current
            ? {
                ...current,
                observations: [result.observation, ...current.observations],
              }
            : current,
        );
      setNote("");
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (note.trim()) save.mutate(note.trim());
  };
  const { field, observations } = workspace;
  return (
    <main className="field-main today-screen">
      <div className="today-intro">
        <h1>Today’s field check</h1>
        <p className="lead">
          A suggested check, grounded in your field and today’s sample forecast.
        </p>
      </div>
      <div className="today-grid">
        <div className="today-primary">
          <FieldSummary field={field} />
          <section className="suggested-check">
            <p className="eyebrow">Suggested check</p>
            <h2>{field.suggestion.title}</h2>
            <p className="reason">{field.suggestion.reason}</p>
            <div className="weather-evidence">
              <CloudRain size={20} aria-hidden="true" />
              <div>
                <strong>
                  {field.conditions.temperatureC}°C ·{" "}
                  {field.conditions.rainChance}% chance of rain
                </strong>
                <span>{field.conditions.period} · sample forecast</span>
              </div>
            </div>
          </section>
        </div>
        <div className="today-secondary">
          <form className="observation-form" onSubmit={submit}>
            <label htmlFor="observation">Observation</label>
            <textarea
              id="observation"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What do you see in the field?"
              rows={4}
              required
              maxLength={600}
              disabled={save.isPending}
            />
            <button
              className="field-button"
              type="submit"
              disabled={!note.trim() || save.isPending}
            >
              {save.isPending ? "Saving…" : "Save observation"}
            </button>
            {save.isError && (
              <p role="alert" className="field-error">
                {save.error.message}{" "}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => note.trim() && save.mutate(note.trim())}
                >
                  Try again
                </button>
              </p>
            )}
            {save.isSuccess && (
              <p className="field-success" role="status">
                Observation saved.
              </p>
            )}
          </form>
          <section className="journal">
            <div className="journal-heading">
              <h2>Field journal</h2>
              <span>
                {observations.length}{" "}
                {observations.length === 1 ? "entry" : "entries"}
              </span>
            </div>
            {observations.length ? (
              <ol>
                {observations.map((item) => (
                  <li key={item.id}>
                    <p>{item.note}</p>
                    <time dateTime={item.createdAt}>
                      {new Intl.DateTimeFormat(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(item.createdAt))}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="journal-empty">
                Your saved observations will appear here.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function Fields({ workspace }: { workspace: Workspace }) {
  const { field } = workspace;
  return (
    <main className="field-main fields-screen">
      <p className="eyebrow">Your workspace</p>
      <h1>Fields</h1>
      <p className="lead">A clear view of the land you’re keeping an eye on.</p>
      <Link className="saved-field" to="/">
        <div className="saved-field-top">
          <Sprout size={22} aria-hidden="true" />
          <span>
            Open today’s check <ArrowRight size={17} aria-hidden="true" />
          </span>
        </div>
        <h2>{field.name}</h2>
        <p>
          <MapPin size={16} aria-hidden="true" />
          {field.location}
        </p>
        <div className="field-crop">
          <span>{field.crop}</span>
          <span>{field.stage}</span>
        </div>
      </Link>
    </main>
  );
}

export default function FieldExperience() {
  const query = useWorkspace();
  const isFields = useLocation()
    .pathname.replace(/\/$/, "")
    .endsWith("/fields");
  return (
    <Shell>
      {query.isPending ? (
        <main className="field-main state-screen">Loading your field…</main>
      ) : query.isError ? (
        <LoadError
          message={query.error.message}
          retry={() => query.refetch()}
        />
      ) : query.data ? (
        isFields ? (
          <Fields workspace={query.data} />
        ) : (
          <Today workspace={query.data} />
        )
      ) : (
        <EmptyField />
      )}
    </Shell>
  );
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <main className="field-main state-screen">
      <h1>Your field didn’t load.</h1>
      <p role="alert">{message}</p>
      <button className="field-button" onClick={retry}>
        Try again
      </button>
    </main>
  );
}
