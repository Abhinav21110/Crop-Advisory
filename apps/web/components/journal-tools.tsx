"use client";

import { cloneElement, isValidElement, useState, type ReactElement, type ReactNode } from "react";
import { Download, Search } from "lucide-react";
import {
  emptyJournalFilters,
  filterJournal,
  journalCsv,
  type JournalFilters,
  type JournalObservation,
} from "../lib/daily/journal";
import styles from "./journal-tools.module.css";

const copy = {
  en: {
    search: "Search journal", placeholder: "Search notes", type: "Entry type",
    all: "All entries", observation: "Field observation", checkup: "Check-up",
    from: "From date", to: "To date", clear: "Clear filters", export: "Export CSV",
    empty: "No observations yet.", noMatch: "No entries match these filters.",
    results: "entries shown",
  },
  hi: {
    search: "जर्नल में खोजें", placeholder: "नोट खोजें", type: "प्रविष्टि का प्रकार",
    all: "सभी प्रविष्टियाँ", observation: "खेत का अवलोकन", checkup: "दोबारा जाँच",
    from: "इस तारीख से", to: "इस तारीख तक", clear: "फ़िल्टर हटाएँ", export: "CSV निर्यात करें",
    empty: "अभी कोई अवलोकन नहीं है।", noMatch: "इन फ़िल्टर से कोई प्रविष्टि नहीं मिली।",
    results: "प्रविष्टियाँ दिखाई गईं",
  },
};

export default function JournalTools<T extends JournalObservation>({
  observations, fieldName, crop, locale, renderItem,
}: {
  observations: T[];
  fieldName: string;
  crop: string;
  locale: "en" | "hi";
  renderItem: (observation: T) => ReactNode;
}) {
  const t = copy[locale];
  const [filters, setFilters] = useState<JournalFilters>(emptyJournalFilters);
  const filtered = filterJournal(observations, filters, locale);
  const visibleIds = new Set(filtered.map((item) => item.id));
  const active = Boolean(filters.query || filters.from || filters.to || filters.type !== "all");
  function update<K extends keyof JournalFilters>(key: K, value: JournalFilters[K]) {
    setFilters((previous) => ({ ...previous, [key]: value }));
  }
  function download() {
    const blob = new Blob(["\ufeff", journalCsv(filtered, fieldName, crop, locale)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "field-journal.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (!observations.length) return <p className="empty-records">{t.empty}</p>;
  return (
    <>
      <div className={styles.controls}>
        <label className={styles.search}>
          {t.search}
          <span className={styles.searchInput}>
            <Search size={17} aria-hidden="true" />
            <input type="search" value={filters.query} placeholder={t.placeholder} onChange={(e) => update("query", e.target.value)} />
          </span>
        </label>
        <label>
          {t.type}
          <select value={filters.type} onChange={(e) => update("type", e.target.value as JournalFilters["type"])}>
            <option value="all">{t.all}</option>
            <option value="observation">{t.observation}</option>
            <option value="checkup">{t.checkup}</option>
          </select>
        </label>
        <label>
          {t.from}
          <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => update("from", e.target.value)} />
        </label>
        <label>
          {t.to}
          <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => update("to", e.target.value)} />
        </label>
      </div>
      <div className={styles.actions}>
        <span role="status">{filtered.length} {t.results}</span>
        <div>
          {active && <button type="button" onClick={() => setFilters(emptyJournalFilters)}>{t.clear}</button>}
          <button type="button" onClick={download} disabled={!filtered.length}>
            <Download size={16} aria-hidden="true" /> {t.export}
          </button>
        </div>
      </div>
      {/* Keep entry forms mounted when filtering so an unfinished draft survives. */}
      <ol className="timeline" style={filtered.length ? undefined : { display: "none" }}>
        {observations.map((item) => {
          const entry = renderItem(item);
          return isValidElement(entry)
            ? cloneElement(entry as ReactElement<{ hidden?: boolean }>, { key: item.id, hidden: !visibleIds.has(item.id) })
            : entry;
        })}
      </ol>
      {!filtered.length && <p className="empty-records">{t.noMatch}</p>}
    </>
  );
}
