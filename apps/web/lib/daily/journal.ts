import type { SyncState } from "../offline/types";
import { displayObservationNote } from "./notes";

export type JournalObservation = {
  id: string;
  note: string | null;
  observedAt: string;
  syncState: SyncState;
};

export type JournalType = "observation" | "checkup";
export type JournalFilters = {
  query: string;
  type: "all" | JournalType;
  from: string;
  to: string;
};

export const emptyJournalFilters: JournalFilters = {
  query: "",
  type: "all",
  from: "",
  to: "",
};

export function journalType(note: string | null): JournalType {
  return /^Check-up: (better|same|worse)(?:$|\s|·)/.test(note ?? "")
    ? "checkup"
    : "observation";
}

/** Use the device's calendar day, matching the dates shown in the journal. */
export function journalDay(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function filterJournal<T extends JournalObservation>(
  observations: T[],
  filters: JournalFilters,
  locale: "en" | "hi" = "en",
): T[] {
  const query = filters.query.trim().toLocaleLowerCase();
  return observations.filter((item) => {
    const day = journalDay(item.observedAt);
    return (
      (filters.type === "all" || journalType(item.note) === filters.type) &&
      (!filters.from || (!!day && day >= filters.from)) &&
      (!filters.to || (!!day && day <= filters.to)) &&
      (!query || (item.note ?? "").toLocaleLowerCase().includes(query) ||
        (displayObservationNote(item.note, locale) ?? "").toLocaleLowerCase().includes(query))
    );
  });
}

/** Quote every cell and prevent spreadsheet applications from executing formulas. */
export function csvCell(value: string): string {
  const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value)
    ? "'" + value
    : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function journalCsv(
  observations: JournalObservation[],
  fieldName: string,
  crop: string,
  locale: "en" | "hi" = "en",
): string {
  const labels = locale === "hi" ? {
    header: ["अवलोकन का समय", "खेत", "फसल", "प्रकार", "नोट", "सिंक स्थिति"],
    observation: "खेत का अवलोकन", checkup: "दोबारा जाँच",
    synced: "सिंक हो गया", pending: "सिंक बाकी", conflict: "टकराव", blocked: "रुका हुआ",
  } : {
    header: ["Observed at", "Field", "Crop", "Type", "Note", "Sync status"],
    observation: "observation", checkup: "checkup",
    synced: "synced", pending: "pending", conflict: "conflict", blocked: "blocked",
  };
  const rows = [
    labels.header,
    ...observations.map((item) => [
      item.observedAt, fieldName, crop, labels[journalType(item.note)],
      displayObservationNote(item.note, locale) ?? "", labels[item.syncState],
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
