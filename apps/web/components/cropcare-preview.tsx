"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  CloudSun,
  Home,
  Languages,
  Leaf,
  MapPin,
  MoreHorizontal,
  Plus,
  ScanLine,
  Sprout,
  Wheat,
  X,
} from "lucide-react";
import en from "../messages/en.json";
import hi from "../messages/hi.json";
import { useWorkspaceLocale } from "../lib/use-workspace-locale";
import { initialPreviewTasks, PreviewJournal, PreviewPlanner, type PreviewTask } from "./preview-notebook";
import styles from "./preview-notebook.module.css";

type Messages = typeof en;
type View = "today" | "fields" | "concerns" | "more";
const destinations = [
  { id: "today", Icon: Home },
  { id: "fields", Icon: Sprout },
  { id: "concerns", Icon: ScanLine },
  { id: "more", Icon: MoreHorizontal },
] as const;

export default function CropCarePreview() {
  const [locale, setLocale] = useWorkspaceLocale();
  const [view, setView] = useState<View>("today");
  const [selected, setSelected] = useState(0);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [tasks, setTasks] = useState<PreviewTask[]>(() => initialPreviewTasks("en"));
  const heading = useRef<HTMLHeadingElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const t: Messages = locale === "en" ? en : hi;
  const fields = [t.northField, t.canalField, t.homeField];
  function navigate(next: View) {
    setView(next);
    requestAnimationFrame(() => heading.current?.focus());
  }
  function openWriting() {
    setWriting(true);
    requestAnimationFrame(() => textarea.current?.focus());
  }
  function closeWriting() {
    setWriting(false);
    requestAnimationFrame(() => addButton.current?.focus());
  }
  function navigation(mobile: boolean) {
    return (
      <nav
        className={mobile ? "mobile-nav" : "desktop-nav"}
        aria-label={t.navigation}
      >
        {destinations.map(({ id, Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={view === id ? "page" : undefined}
            onClick={() => navigate(id)}
          >
            <Icon size={21} aria-hidden="true" />
            <span>{t[id]}</span>
          </button>
        ))}
      </nav>
    );
  }
  function fieldList() {
    return (
      <div className="field-list">
        {fields.map((name, index) => (
          <button
            className="field-row"
            key={name}
            type="button"
            aria-pressed={selected === index}
            onClick={() => setSelected(index)}
          >
            <span className="field-icon">
              <Wheat size={23} aria-hidden="true" />
            </span>
            <span className="field-description">
              <strong>{name}</strong>
              <span>
                {t.wheat} · {t.sampleSeason}
              </span>
            </span>
            <span className="field-selection">
              {selected === index ? (
                <>
                  <Check size={17} aria-hidden="true" />
                  {t.selected}
                </>
              ) : (
                t.selectField
              )}
            </span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {t.skip}
      </a>
      <header className="topbar">
        <Link className="brand" href="/" aria-label={t.homeLabel} onClick={() => navigate("today")}>
          <span className="brand-mark">
            <Sprout size={25} aria-hidden="true" />
          </span>
          CropCare
        </Link>
        <div className="header-tools">
          <span className="preview-tag">{t.preview}</span>
          <button
            className="language-button"
            type="button"
            aria-label={t.languageToggle}
            onClick={() => setLocale(locale === "en" ? "hi" : "en")}
          >
            <Languages size={19} aria-hidden="true" />
            <span>{t.otherLanguage}</span>
          </button>
        </div>
      </header>
      <div className="app-layout">
        <aside className="rail">
          {navigation(false)}
          <div className="rail-note">
            <Leaf size={23} aria-hidden="true" />
            <p>{t.railNote}</p>
          </div>
          <p className="rail-version">{t.foundation}</p>
        </aside>
        <main id="main" className="main" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {t[(view + "Title") as keyof Messages]}
              </h1>
              <p>{t[(view + "Intro") as keyof Messages]}</p>
            </div>
            {view === "today" && (
              <span className="sample-date">{t.sampleDate}</span>
            )}
          </div>
          {view === "today" && (
            <>
              <section className="observation-action">
                <div>
                  <span className="action-icon">
                    <BookOpen size={23} aria-hidden="true" />
                  </span>
                  <div>
                    <h2>{t.observationTitle}</h2>
                    <p>{t.observationIntro}</p>
                  </div>
                </div>
                <button
                  ref={addButton}
                  className="primary-button"
                  type="button"
                  aria-expanded={writing}
                  aria-controls={writing ? "observation-preview" : undefined}
                  onClick={openWriting}
                >
                  <Plus size={21} aria-hidden="true" />
                  {t.addObservation}
                </button>
              </section>
              {writing && (
                <section
                  id="observation-preview"
                  className="writing-preview"
                  aria-labelledby="writing-title"
                >
                  <div className="section-heading">
                    <h2 id="writing-title">{t.writingTitle}</h2>
                    <button
                      className="icon-button"
                      type="button"
                      onClick={closeWriting}
                      aria-label={t.close}
                    >
                      <X size={22} aria-hidden="true" />
                    </button>
                  </div>
                  <p id="writing-description">{t.writingDisclaimer}</p>
                  <label htmlFor="preview-note">
                    {t.observationLabel} · {fields[selected]}
                  </label>
                  <textarea
                    ref={textarea}
                    id="preview-note"
                    rows={3}
                    maxLength={2000}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    aria-describedby="writing-description"
                  />
                  <div className="writing-actions">
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => {
                        setDraft("");
                        textarea.current?.focus();
                      }}
                    >
                      {t.clearPreview}
                    </button>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={closeWriting}
                    >
                      {t.close}
                    </button>
                  </div>
                </section>
              )}
              <div className="today-layout">
                <div className="daily-work">
                  <div className="section-heading">
                    <h2>{t.nextVisits}</h2>
                    <span className="count">2</span>
                  </div>
                  <div className="task-list">
                    <article className="task-row">
                      <span className="task-icon">
                        <ScanLine size={22} aria-hidden="true" />
                      </span>
                      <div>
                        <span className="due-label">{t.overdue}</span>
                        <h3>{t.taskOne}</h3>
                        <p>
                          {fields[selected]} · {t.sampleTask}
                        </p>
                      </div>
                    </article>
                    <article className="task-row">
                      <span className="task-icon">
                        <ClipboardList size={22} aria-hidden="true" />
                      </span>
                      <div>
                        <span className="due-label today-label">{t.today}</span>
                        <h3>{t.taskTwo}</h3>
                        <p>
                          {t.canalField} · {t.sampleTask}
                        </p>
                      </div>
                    </article>
                  </div>
                  <div className="section-heading concern-heading">
                    <h2>{t.openConcerns}</h2>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => navigate("concerns")}
                    >
                      {t.viewConcerns}
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <article className="concern-summary">
                    <span className="status-label">{t.monitoring}</span>
                    <h3>{t.concernName}</h3>
                    <p>
                      {fields[selected]} · {t.concernNote}
                    </p>
                  </article>
                </div>
                <div className="field-context">
                  <section className="selected-field">
                    <div className={styles.landscape} aria-hidden="true" />
                    <span className="field-context-icon">
                      <Wheat size={33} aria-hidden="true" />
                    </span>
                    <h2>{fields[selected]}</h2>
                    <p>
                      <MapPin size={15} aria-hidden="true" />
                      {t.sampleLocation}
                    </p>
                    <div className="field-context-bottom">
                      <span>
                        {t.wheat} · {t.sampleStage}
                      </span>
                      <button type="button" onClick={() => navigate("fields")}>
                        {t.changeField}
                        <ChevronDown size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                  <section className="weather-preview">
                    <div className="weather-heading">
                      <h2>{t.weather}</h2>
                      <CloudSun size={28} aria-hidden="true" />
                    </div>
                    <p className="weather-value">
                      22°<span>{t.weatherCondition}</span>
                    </p>
                    <p className="weather-meta">{t.weatherDisclaimer}</p>
                  </section>
                </div>
              </div>
              <PreviewPlanner locale={locale} fields={fields} selected={selected} tasks={tasks} setTasks={setTasks} />
            </>
          )}
          {view === "fields" && (
            <>
              <section className="panel" aria-labelledby="field-list-title">
                <div className="section-heading">
                  <h2 id="field-list-title">{t.sampleFields}</h2>
                  <span className="count">3</span>
                </div>
                {fieldList()}
                <p className="section-note">{t.selectionNote}</p>
              </section>
              <div className="information-note">
                <CircleHelp size={23} aria-hidden="true" />
                <p>{t.fieldAvailability}</p>
              </div>
              <PreviewJournal locale={locale} fields={fields} selected={selected} />
            </>
          )}
          {view === "concerns" && (
            <section className="panel">
              <div className="section-heading">
                <h2>{t.sampleConcern}</h2>
                <span className="status-label">{t.monitoring}</span>
              </div>
              <h3 className="concern-detail-title">{t.concernName}</h3>
              <p className="detail-field">
                <Wheat size={18} aria-hidden="true" />
                {fields[selected]} · {t.wheat}
              </p>
              <ol className="timeline">
                <li>
                  <span>{t.firstVisit}</span>
                  <strong>{t.concernName}</strong>
                  <p>{t.firstVisitNote}</p>
                </li>
                <li>
                  <span>{t.nextVisit}</span>
                  <strong>{t.taskOne}</strong>
                  <p>{t.nextVisitNote}</p>
                </li>
              </ol>
              <p className="section-note">{t.concernAvailability}</p>
            </section>
          )}
          {view === "more" && (
            <div className="more-layout">
              <section className="panel">
                <Languages size={27} aria-hidden="true" />
                <h2>{t.language}</h2>
                <p>{t.languageDescription}</p>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setLocale(locale === "en" ? "hi" : "en")}
                >
                  {t.otherLanguage}
                </button>
              </section>
              <section className="panel">
                <Link className="secondary-button" href="/account">{t.accountRecords}</Link>
                <CircleHelp size={27} aria-hidden="true" />
                <h2>{t.about}</h2>
                <p>{t.aboutText}</p>
                <p className="section-note">{t.notAvailable}</p>
              </section>
            </div>
          )}
          <footer className="preview-footer">
            <span className="footer-dot" aria-hidden="true" />
            <p>{t.sampleNotice}</p>
          </footer>
        </main>
      </div>
      {navigation(true)}
    </div>
  );
}
