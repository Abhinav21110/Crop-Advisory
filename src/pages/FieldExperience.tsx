import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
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
  ArrowDown,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import wheatImage from "@/assets/field-studio-wheat.webp";
import WheatSymptomCheck from "./WheatSymptomCheck";
import {
  fieldRequest,
  selectedFieldPath,
  type Workspace,
  type Field,
} from "@/services/fieldWorkspace";
import { FieldManager } from "@/components/fields/FieldManager";
import FollowUpPanel from "@/components/fields/FollowUpPanel";
import WeatherPanel from "@/components/fields/WeatherPanel";
import {
  ObservationForm,
  VisitJournal,
} from "@/components/fields/VisitJournal";
import "./field-experience.css";

function Shell({
  children,
  fieldId,
}: {
  children: React.ReactNode;
  fieldId?: string;
}) {
  const suffix = fieldId ? `?fieldId=${encodeURIComponent(fieldId)}` : "";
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
        <Link to={`/${suffix}`} className="field-brand">
          <span className="field-mark">
            <Leaf size={22} aria-hidden="true" />
          </span>
          <span>CropCare</span>
        </Link>
        <p className="workspace-label">
          <NotebookPen size={16} aria-hidden="true" />
          Field journal
        </p>
        <nav aria-label="Main navigation">
          <NavLink to={`/${suffix}`} end>
            <CalendarDays size={19} aria-hidden="true" />
            Today
          </NavLink>
          <NavLink to={`/fields${suffix}`}>
            <PanelsTopLeft size={19} aria-hidden="true" />
            Fields
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <p>Your fields. Your next visit.</p>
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
          Guest workspace · keep this browser’s cookies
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
  const [add, setAdd] = useState(false);
  const openSample = useMutation({
    mutationFn: () =>
      fieldRequest<Workspace>("/api/workspace/sample", {
        method: "POST",
        body: "{}",
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["workspace"] });
    },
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
        <h1>Keep your fields moving.</h1>
        <p className="lead">
          Record a visit, remember the next check, and keep a history of each
          field.
        </p>
        <div className="empty-actions">
          <Button
            className="field-button"
            onClick={() => setAdd(!add)}
            aria-expanded={add}
          >
            Add your first field
            <ArrowRight size={18} aria-hidden="true" />
          </Button>
          <Button
            className="secondary-button"
            onClick={() => openSample.mutate()}
            disabled={openSample.isPending}
          >
            {openSample.isPending
              ? "Opening sample field…"
              : "Open sample field"}
          </Button>
        </div>
        <p className="form-help">
          Try the sample without an account. Saved records use this browser’s
          guest cookie; export a copy to keep a backup.
        </p>
        {openSample.isError && (
          <p className="field-error" role="alert">
            {openSample.error.message}
          </p>
        )}
      </Card>
      {add && <FieldManager fields={[]} initialOpen />}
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
          <span>{field.stage || "Stage not recorded"}</span>
          {field.area && (
            <span>
              {field.area} {field.unit || "acres"}
            </span>
          )}
        </div>
        {field.sowingDate && (
          <p className="field-sowing">Sown {field.sowingDate}</p>
        )}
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
  field,
  mainRef,
}: {
  workspace: Workspace;
  field: Field;
  mainRef: React.Ref<HTMLElement>;
}) {
  const navigate = useNavigate();
  const observationRef = useRef<HTMLTextAreaElement>(null);
  const activeFields = workspace.fields.filter((item) => !item.archived);
  const recordVisit = () => {
    observationRef.current?.focus();
    observationRef.current?.scrollIntoView({
      block: "center",
      behavior: "instant",
    });
  };
  return (
    <main
      ref={mainRef}
      className="field-main today-screen"
      id="main-content"
      tabIndex={-1}
    >
      <div className="workspace-toolbar">
        <label htmlFor="field-switcher">
          Working field
          <select
            id="field-switcher"
            value={field.id}
            onChange={(event) =>
              navigate(selectedFieldPath("/", event.target.value))
            }
          >
            {activeFields.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.crop}
              </option>
            ))}
          </select>
        </label>
        <div className="toolbar-actions">
          <Button className="field-button" type="button" onClick={recordVisit}>
            <NotebookPen size={18} aria-hidden="true" />
            Record visit
          </Button>
          <a
            className="export-link"
            href={`/api/workspace/export?fieldId=${encodeURIComponent(field.id)}`}
            download
          >
            <Download size={18} aria-hidden="true" />
            Export records
          </a>
        </div>
      </div>
      <FieldSummary field={field} />
      <div className="today-intro">
        <h1>Today’s field check</h1>
        <p className="lead">
          Your next visit, the latest forecast, and everything you noticed last
          time.
        </p>
      </div>
      <FollowUpPanel field={field} tasks={workspace.tasks || []} />
      <div className="today-grid">
        <Card className="suggested-check">
          <h2>Make a note while you’re here</h2>
          <p className="reason">
            Record what changed, where you noticed it, and anything you want to
            check again.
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
            Record what you find
            <ArrowDown size={16} aria-hidden="true" />
          </Button>
        </Card>
        <ObservationForm field={field} textareaRef={observationRef} />
        <WeatherPanel fieldId={field.id} />
        <VisitJournal
          field={field}
          observations={workspace.observations}
          seasons={workspace.seasons || []}
        />
        {field.crop.trim().toLowerCase() === "wheat" && (
          <Link
            className="wheat-check-link"
            to={selectedFieldPath("/disease-check", field.id)}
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

export default function FieldExperience() {
  const location = useLocation();
  const fieldId = new URLSearchParams(location.search).get("fieldId");
  const mainRef = useRef<HTMLElement | null>(null);
  const query = useQuery({
    queryKey: ["workspace", fieldId],
    queryFn: () =>
      fieldRequest<Workspace | null>(
        `/api/workspace${fieldId ? `?fieldId=${encodeURIComponent(fieldId)}` : ""}`,
        undefined,
        !fieldId,
      ),
    retry: false,
  });
  const isFields = location.pathname.replace(/\/$/, "") === "/fields";
  const isDiseaseCheck =
    location.pathname.replace(/\/$/, "") === "/disease-check";
  const priorPath = useRef(location.pathname + location.search);
  const priorWorkspace = useRef(query.data);
  useEffect(() => {
    const currentPath = location.pathname + location.search;
    if (
      priorPath.current !== currentPath ||
      (priorWorkspace.current === null && query.data)
    )
      mainRef.current?.focus();
    priorPath.current = currentPath;
    priorWorkspace.current = query.data;
  }, [location.pathname, location.search, query.data]);
  const workspace = query.data;
  const field = workspace?.field;
  return (
    <Shell fieldId={field?.id || fieldId || undefined}>
      {query.isPending ? (
        <main
          ref={mainRef}
          className="field-main state-screen"
          id="main-content"
          tabIndex={-1}
          role="status"
        >
          Loading your fields…
        </main>
      ) : query.isError ? (
        <main
          ref={mainRef}
          className="field-main state-screen"
          id="main-content"
          tabIndex={-1}
        >
          <h1>Your field didn’t load.</h1>
          <p role="alert">{query.error.message}</p>
          <Button className="field-button" onClick={() => query.refetch()}>
            Try again
          </Button>
          <Link className="wheat-back-link" to="/fields">
            See all fields
          </Link>
        </main>
      ) : !workspace ? (
        <EmptyField mainRef={mainRef} />
      ) : isFields || !field || field.archived ? (
        <main
          ref={mainRef}
          className="field-main fields-screen"
          id="main-content"
          tabIndex={-1}
        >
          <h1>Fields</h1>
          <p className="lead">
            A separate history and next step for every field.
          </p>
          <FieldManager
            fields={workspace.fields}
            seasons={workspace.seasons || []}
          />
        </main>
      ) : isDiseaseCheck ? (
        field.crop.trim().toLowerCase() === "wheat" ? (
          <WheatSymptomCheck
            key={field.id}
            mainRef={mainRef}
            fieldId={field.id}
            fieldName={field.name}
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
            <Link
              className="wheat-back-link"
              to={selectedFieldPath("/", field.id)}
            >
              Back to Today and journal
            </Link>
          </main>
        )
      ) : (
        <Today
          key={field.id}
          workspace={workspace}
          field={field}
          mainRef={mainRef}
        />
      )}
    </Shell>
  );
}
