"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { CalendarDays, Plus } from "lucide-react";
import JournalTools from "./journal-tools";
import { displayObservationNote } from "../lib/daily/notes";
import type { JournalObservation } from "../lib/daily/journal";
import styles from "./preview-notebook.module.css";

const copy = {
  en: {
    planner: "Sample follow-up planner",
    journal: "Sample field journal",
    notice: "Example data only. Changes stay in this preview until you reload.",
    field: "Field",
    title: "Follow-up title",
    date: "Follow-up date",
    add: "Add sample follow-up",
    remove: "Remove",
    empty: "No sample follow-ups planned.",
    crop: "Wheat",
    notes: [
      "Lower leaves look yellow.",
      "Check-up: same · Lower leaves look similar.",
      "Soil looks moist.",
    ],
    initial: "Recheck the lower leaves",
  },
  hi: {
    planner: "नमूना जाँच योजना",
    journal: "नमूना खेत डायरी",
    notice: "केवल उदाहरण। बदलाव पेज दोबारा खोलने तक इस पूर्वावलोकन में रहेंगे।",
    field: "खेत",
    title: "जाँच का नाम",
    date: "जाँच की तारीख",
    add: "नमूना जाँच जोड़ें",
    remove: "हटाएँ",
    empty: "अभी कोई नमूना जाँच तय नहीं है।",
    crop: "गेहूँ",
    notes: [
      "नीचे की पत्तियाँ पीली दिखती हैं।",
      "Check-up: same · नीचे की पत्तियाँ वैसी ही दिखती हैं।",
      "मिट्टी नम दिखती है।",
    ],
    initial: "नीचे की पत्तियाँ फिर देखें",
  },
};

export type PreviewTask = {
  id: string;
  field: number;
  title: string;
  date: string;
};
type PreviewProps = { locale: "en" | "hi"; fields: string[] };

export function PreviewPlanner({
  locale,
  fields,
  selected,
  tasks,
  setTasks,
}: PreviewProps & {
  selected: number;
  tasks: PreviewTask[];
  setTasks: Dispatch<SetStateAction<PreviewTask[]>>;
}) {
  const t = copy[locale];
  const [field, setField] = useState(selected);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  return (
    <section
      className={`panel ${styles.panel}`}
      aria-labelledby="sample-planner-title"
    >
      <h2 id="sample-planner-title">
        <CalendarDays size={21} aria-hidden="true" /> {t.planner}
      </h2>
      <p className={styles.notice}>{t.notice}</p>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim() || !date) return;
          setTasks((previous) => [
            ...previous,
            { id: crypto.randomUUID(), field, title: title.trim(), date },
          ]);
          setTitle("");
          setDate("");
        }}
      >
        <label>
          {t.field}
          <select
            value={field}
            onChange={(event) => setField(Number(event.target.value))}
          >
            {fields.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.title}
          <input
            required
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          {t.date}
          <input
            required
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <button type="submit" className="secondary-button">
          <Plus size={17} aria-hidden="true" /> {t.add}
        </button>
      </form>
      {tasks.length ? (
        <ul className={styles.tasks}>
          {tasks.map((task) => (
            <li key={task.id}>
              <span>
                <strong>
                  {task.id === "example" ? t.initial : task.title}
                </strong>
                <small>
                  {fields[task.field]} ·{" "}
                  <time dateTime={task.date}>{task.date}</time>
                </small>
              </span>
              <button
                type="button"
                onClick={() =>
                  setTasks((previous) =>
                    previous.filter((item) => item.id !== task.id),
                  )
                }
                aria-label={`${t.remove}: ${task.id === "example" ? t.initial : task.title}`}
              >
                {t.remove}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.notice}>{t.empty}</p>
      )}
    </section>
  );
}

export function PreviewJournal({
  locale,
  fields,
  selected,
}: PreviewProps & { selected: number }) {
  const t = copy[locale];
  const observations: JournalObservation[] = (
    selected === 0 ? [0, 1] : [2]
  ).map((index) => ({
    id: String(index),
    note: t.notes[index]!,
    observedAt: `2026-12-${index === 0 ? "19" : "22"}T12:00:00`,
    syncState: "synced",
  }));
  return (
    <section
      className={`panel ${styles.panel}`}
      aria-labelledby="sample-journal-title"
    >
      <h2 id="sample-journal-title">
        {t.journal} · {fields[selected]}
      </h2>
      <p className={styles.notice}>{t.notice}</p>
      <JournalTools
        key={selected}
        observations={observations}
        fieldName={fields[selected]!}
        crop={t.crop}
        locale={locale}
        renderItem={(item) => (
          <li key={item.id}>
            <time dateTime={item.observedAt}>
              {new Date(item.observedAt).toLocaleDateString(
                locale === "hi" ? "hi-IN" : "en-IN",
              )}
            </time>
            <p>{displayObservationNote(item.note, locale)}</p>
          </li>
        )}
      />
    </section>
  );
}

export function initialPreviewTasks(locale: "en" | "hi"): PreviewTask[] {
  return [
    {
      id: "example",
      field: 0,
      title: copy[locale].initial,
      date: "2026-12-22",
    },
  ];
}
