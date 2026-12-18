import { FormEvent, useEffect, useRef } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Leaf,
  MapPin,
  ArrowRight,
  Sprout,
  CalendarDays,
  PanelsTopLeft,
  ExternalLink,
  NotebookPen,
  CheckCircle2,
  ArrowDown,
  CloudSun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import wheatImage from "@/assets/field-studio-wheat.webp";
import { useFieldDraft } from "@/hooks/useFieldDraft";
import WheatSymptomCheck from "./WheatSymptomCheck";
import "./field-experience.css";

type Field = {
  id: string;
  name: string;
  location: string;
  crop: string;
  stage: string;
};
type Observation = { id: string; note: string; createdAt: string };
type Workspace = { field: Field; observations: Observation[] };
type Weather = {
  location: string;
  source: string;
  sourceUrl: string;
  updatedAt: string;
  timezone: string;
  temperatureC: number;
  precipitationChance: number;
  forecastDate: string;
};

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

function useWeather() {
  return useQuery({
    queryKey: ["workspace-weather"],
    queryFn: async () => {
      const data = await request<Weather>("/api/workspace/weather");
      const dateParts =
        typeof data?.forecastDate === "string"
          ? data.forecastDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
          : null;
      const parsedForecastDate = dateParts
        ? new Date(
            Date.UTC(
              Number(dateParts[1]),
              Number(dateParts[2]) - 1,
              Number(dateParts[3]),
            ),
          )
        : null;
      const isValidForecastDate = Boolean(
        dateParts &&
        parsedForecastDate?.toISOString().slice(0, 10) === data?.forecastDate,
      );
      if (
        !data ||
        typeof data.location !== "string" ||
        typeof data.source !== "string" ||
        typeof data.sourceUrl !== "string" ||
        typeof data.updatedAt !== "string" ||
        typeof data.timezone !== "string" ||
        !Number.isFinite(data.temperatureC) ||
        !Number.isFinite(data.precipitationChance) ||
        !isValidForecastDate ||
        !Number.isFinite(Date.parse(data.updatedAt)) ||
        data.precipitationChance < 0 ||
        data.precipitationChance > 100
      ) {
        throw new Error(
          "The weather service returned incomplete forecast details.",
        );
      }
      try {
        new Intl.DateTimeFormat(undefined, { timeZone: data.timezone });
        if (new URL(data.sourceUrl).protocol !== "https:") {
          throw new Error("Source URL must use HTTPS.");
        }
      } catch {
        throw new Error(
          "The weather service returned invalid location or source details.",
        );
      }
      return data;
    },
    retry: false,
    refetchOnWindowFocus: true,
  });
}

function WeatherPanel() {
  const weather = useWeather();
  const forecastDate = weather.data?.forecastDate;
  const formattedForecastDate = forecastDate
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(`${forecastDate}T12:00:00Z`))
    : null;
  const updated = weather.data
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: weather.data.timezone,
        timeZoneName: "short",
      }).format(new Date(weather.data.updatedAt))
    : null;
  return (
    <section
      className="weather-panel"
      aria-labelledby="weather-heading"
      aria-busy={weather.isPending}
    >
      <div className="weather-heading-row">
        <div>
          <h3 id="weather-heading">
            <CloudSun size={23} aria-hidden="true" /> Weather
          </h3>
        </div>
        {weather.data && (
          <p className="weather-place">
            <MapPin size={15} aria-hidden="true" />
            {weather.data.location}
          </p>
        )}
      </div>
      {weather.isPending ? (
        <p className="weather-state" role="status">
          Loading local forecast…
        </p>
      ) : weather.isError ? (
        <div className="weather-state" role="status">
          <span>Weather is unavailable right now.</span>
          <Button
            className="weather-retry"
            type="button"
            onClick={() => weather.refetch()}
            disabled={weather.isFetching}
          >
            {weather.isFetching ? "Trying again…" : "Try again"}
          </Button>
        </div>
      ) : weather.data ? (
        <>
          <div className="weather-values">
            <div>
              <span>Current temperature</span>
              <strong>{weather.data.temperatureC}°C</strong>
            </div>
            <div>
              <span>Peak precipitation chance · {formattedForecastDate}</span>
              <strong>{weather.data.precipitationChance}%</strong>
            </div>
          </div>
          <div className="weather-meta">
            <span>
              Forecast retrieved{" "}
              <time dateTime={weather.data.updatedAt}>{updated}</time> (
              {weather.data.timezone})
            </span>
            <span>
              Source:{" "}
              <a href={weather.data.sourceUrl} target="_blank" rel="noreferrer">
                {weather.data.source}
              </a>
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="field-app">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="field-header">
        <Link to="/" className="field-brand">
          <span className="field-mark">
            <Leaf size={22} aria-hidden="true" />
          </span>
          <span>CropCare</span>
        </Link>
        <p className="workspace-label">
          <NotebookPen size={16} aria-hidden="true" /> Field journal
        </p>
        <nav aria-label="Main navigation">
          <NavLink to="/" end>
            <CalendarDays size={19} aria-hidden="true" /> Today
          </NavLink>
          <NavLink to="/fields">
            <PanelsTopLeft size={19} aria-hidden="true" /> Fields
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <p>One field. A clearer next step.</p>
          <Link to="/dashboard" className="legacy-link">
            <span>
              More tools<small>Account required</small>
            </span>
            <ExternalLink size={15} aria-hidden="true" />
          </Link>
        </div>
      </header>
      <div className="field-workspace-bar">
        <span>Your field workspace</span>
        <span className="guest-label">
          Guest demo · notes saved in this browser
        </span>
      </div>
      {children}
      <footer className="field-mobile-footer">
        <Link to="/dashboard">More tools · account required</Link>
      </footer>
    </div>
  );
}

function EmptyField({ mainRef }: { mainRef: React.Ref<HTMLElement> }) {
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
    <main
      ref={mainRef}
      className="field-main empty-screen"
      id="main-content"
      tabIndex={-1}
    >
      <Card className="empty-copy">
        <Sprout className="empty-sprout" size={38} aria-hidden="true" />
        <h1>Start with one field.</h1>
        <p className="lead">
          Keep your next check and your own field observations together.
        </p>
        <Button
          className="field-button"
          type="button"
          onClick={() => openSample.mutate()}
          disabled={openSample.isPending}
        >
          {openSample.isPending ? "Opening sample field…" : "Open sample field"}
          <ArrowRight size={18} aria-hidden="true" />
        </Button>
        {openSample.isError && (
          <p className="field-error" role="alert">
            {openSample.error.message}{" "}
            <Button className="text-button" onClick={() => openSample.mutate()}>
              Try again
            </Button>
          </p>
        )}
      </Card>
    </main>
  );
}

function FieldSummary({ field }: { field: Field }) {
  return (
    <Card className="field-context" role="region" aria-label="Field context">
      <div className="field-context-copy">
        <div className="field-context-title">
          <h2>{field.name}</h2>
        </div>
        <p className="field-location">
          <MapPin size={16} aria-hidden="true" />
          {field.location}
        </p>
        <div className="field-crop">
          <span>
            <Sprout size={17} aria-hidden="true" />
            {field.crop}
          </span>
          <span>{field.stage}</span>
        </div>
      </div>
      <div className="field-photo">
        <img
          src={wheatImage}
          alt=""
          width="1600"
          height="533"
          fetchPriority="high"
        />
        <span>Illustrative wheat field</span>
      </div>
    </Card>
  );
}

function Today({
  workspace,
  mainRef,
}: {
  workspace: Workspace;
  mainRef: React.Ref<HTMLElement>;
}) {
  const [note, setNote] = useFieldDraft(workspace.field.id);
  const observationRef = useRef<HTMLTextAreaElement>(null);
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
      if (result) {
        setNote((current) =>
          current.trim() === result.observation.note ? "" : current,
        );
      }
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!save.isPending && note.trim()) save.mutate(note.trim());
  };
  const { field, observations } = workspace;
  return (
    <main
      ref={mainRef}
      className="field-main today-screen"
      id="main-content"
      tabIndex={-1}
    >
      <FieldSummary field={field} />
      <div className="today-intro">
        <h1>Today’s field check</h1>
        <p className="lead">
          Check soil moisture before watering, then record what you find.
        </p>
      </div>
      <div className="today-grid">
        <Card className="suggested-check">
          <p className="check-label">
            <Sprout size={17} aria-hidden="true" /> Suggested check
          </p>
          <h2>Check the soil before watering</h2>
          <p className="reason">
            Note which spots still feel damp before you water.
          </p>
          <Button
            type="button"
            className="record-link"
            onClick={() => {
              observationRef.current?.focus();
              observationRef.current?.scrollIntoView({
                block: "center",
                behavior: "instant",
              });
            }}
          >
            Record what you find <ArrowDown size={16} aria-hidden="true" />
          </Button>
        </Card>
        <form className="observation-form" onSubmit={submit}>
          <label htmlFor="observation">Observation</label>
          <Textarea
            ref={observationRef}
            id="observation"
            aria-describedby="observation-help"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (!save.isPending && (save.isSuccess || save.isError))
                save.reset();
            }}
            placeholder="What do you see in the field?"
            rows={4}
            required
            maxLength={600}
          />
          <p id="observation-help" className="form-help">
            <span>Up to 600 characters.</span>
            <span>
              {note.trim()
                ? "Draft · not saved"
                : "Saved notes stay in this browser."}
            </span>
          </p>
          <Button
            className="field-button"
            type="submit"
            aria-disabled={!note.trim() || save.isPending}
            aria-busy={save.isPending}
          >
            {save.isPending ? "Saving…" : "Save observation"}
          </Button>
          {save.isPending && (
            <p className="field-success" role="status">
              Saving observation…
            </p>
          )}
          {save.isError && (
            <p role="alert" className="field-error">
              {save.error.message}{" "}
              <Button
                type="button"
                className="text-button"
                onClick={() => note.trim() && save.mutate(note.trim())}
              >
                Try again
              </Button>
            </p>
          )}
          {save.isSuccess && (
            <p className="field-success" role="status">
              <CheckCircle2 size={17} aria-hidden="true" />{" "}
              {note.trim()
                ? "Observation saved. Your new draft is not saved yet."
                : "Observation saved to your journal."}
            </p>
          )}
        </form>
        <WeatherPanel />
        <section className="journal">
          <div className="journal-heading">
            <h2>
              <NotebookPen size={20} aria-hidden="true" /> Field journal
            </h2>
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
        {field.crop.trim().toLowerCase() === "wheat" && (
          <Link
            className="wheat-check-link"
            to="/disease-check"
            aria-label="Check leaf symptoms"
            aria-describedby="leaf-check-description"
          >
            <Leaf size={20} aria-hidden="true" />
            <span>
              <strong>Check leaf symptoms</strong>
              <small id="leaf-check-description">
                A quick checklist for wheat
              </small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        )}
      </div>
    </main>
  );
}

function Fields({
  workspace,
  mainRef,
}: {
  workspace: Workspace;
  mainRef: React.Ref<HTMLElement>;
}) {
  const { field } = workspace;
  return (
    <main
      ref={mainRef}
      className="field-main fields-screen"
      id="main-content"
      tabIndex={-1}
    >
      <h1>Fields</h1>
      <p className="lead">
        Open {field.name} to see its latest check and notes.
      </p>
      <Link className="saved-field" to="/">
        <img
          className="saved-field-image"
          src={wheatImage}
          alt=""
          width="1600"
          height="533"
        />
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
  const location = useLocation();
  const mainRef = useRef<HTMLElement | null>(null);
  const priorWorkspace = useRef(query.data);
  const priorPath = useRef(location.pathname);
  const isFields = location.pathname.replace(/\/$/, "").endsWith("/fields");
  const isDiseaseCheck =
    location.pathname.replace(/\/$/, "") === "/disease-check";
  useEffect(() => {
    const routeChanged = priorPath.current !== location.pathname;
    const sampleOpened = priorWorkspace.current === null && Boolean(query.data);
    priorPath.current = location.pathname;
    priorWorkspace.current = query.data;
    if (routeChanged || sampleOpened) mainRef.current?.focus();
  }, [location.pathname, query.data]);
  return (
    <Shell>
      {query.isPending ? (
        <main
          ref={mainRef}
          className="field-main state-screen"
          id="main-content"
          tabIndex={-1}
        >
          Loading your field…
        </main>
      ) : query.isError ? (
        <LoadError
          message={query.error.message}
          retry={() => query.refetch()}
          mainRef={mainRef}
        />
      ) : query.data ? (
        isDiseaseCheck ? (
          query.data.field.crop.trim().toLowerCase() === "wheat" ? (
            <WheatSymptomCheck
              key={query.data.field.id}
              mainRef={mainRef}
              fieldId={query.data.field.id}
              fieldName={query.data.field.name}
            />
          ) : (
            <main
              ref={mainRef}
              className="field-main state-screen"
              id="main-content"
              tabIndex={-1}
            >
              <h1>Leaf check unavailable</h1>
              <p>This quick checklist is for wheat only.</p>
              <Link className="wheat-back-link" to="/">
                Back to Today and journal
              </Link>
            </main>
          )
        ) : isFields ? (
          <Fields workspace={query.data} mainRef={mainRef} />
        ) : (
          <Today
            key={query.data.field.id}
            workspace={query.data}
            mainRef={mainRef}
          />
        )
      ) : (
        <EmptyField mainRef={mainRef} />
      )}
    </Shell>
  );
}

function LoadError({
  message,
  retry,
  mainRef,
}: {
  message: string;
  retry: () => void;
  mainRef: React.Ref<HTMLElement>;
}) {
  return (
    <main
      ref={mainRef}
      className="field-main state-screen"
      id="main-content"
      tabIndex={-1}
    >
      <h1>Your field didn’t load.</h1>
      <p role="alert">{message}</p>
      <Button className="field-button" onClick={retry}>
        Try again
      </Button>
    </main>
  );
}
