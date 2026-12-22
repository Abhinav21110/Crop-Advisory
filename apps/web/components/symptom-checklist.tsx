"use client";
import { useState } from "react";
import {
  checkSymptoms,
  symptoms,
  type Locale,
  type Symptom,
} from "../lib/daily/wheat-symptoms";

const copy = {
  en: {
    title: "Check wheat leaf symptoms",
    help: "Select only signs you can see. Leave uncertain signs unchecked.",
    compare: "Compare symptoms",
    possible: "Possible match",
    unsure: "Unsure",
    caution: "This comparison cannot confirm a diagnosis.",
    source: "Read the reference",
    use: "Use in observation",
    added: "Added to the observation draft. Review it before saving.",
    space:
      "The note is too long to add this result. Shorten your draft and try again.",
    prefix: "Wheat leaf check",
  },
  hi: {
    title: "गेहूँ की पत्तियों के लक्षण जाँचें",
    help: "केवल दिखने वाले लक्षण चुनें। जिनका पता नहीं है उन्हें खाली छोड़ें।",
    compare: "लक्षणों की तुलना करें",
    possible: "संभावित मेल",
    unsure: "अनिश्चित",
    caution: "इस तुलना से रोग की पुष्टि नहीं होती।",
    source: "संदर्भ पढ़ें",
    use: "अवलोकन में जोड़ें",
    added: "अवलोकन के मसौदे में जोड़ा गया। सहेजने से पहले जाँचें।",
    space: "परिणाम जोड़ने के लिए नोट छोटा करें और फिर कोशिश करें।",
    prefix: "गेहूँ की पत्ती की जाँच",
  },
};

export default function SymptomChecklist({
  locale,
  onUseNote,
  canUseNote = true,
}: {
  locale: Locale;
  onUseNote: (note: string) => boolean;
  canUseNote?: boolean;
}) {
  const [selected, setSelected] = useState<Symptom[]>([]);
  const [checked, setChecked] = useState(false);
  const [tooLong, setTooLong] = useState(false);
  const [added, setAdded] = useState(false);
  const t = copy[locale];
  const result = checkSymptoms(selected, locale);
  const resultLabel =
    result.kind === "possible" ? t.possible + ": " + result.name : t.unsure;
  function toggle(id: Symptom) {
    setSelected((old) =>
      old.includes(id) ? old.filter((s) => s !== id) : [...old, id],
    );
    setChecked(false);
    setAdded(false);
    setTooLong(false);
  }
  function useNote() {
    const signs = symptoms
      .filter((s) => selected.includes(s.id))
      .map((s) => s[locale]);
    const note = [
      t.prefix + " — " + resultLabel,
      ...signs,
      result.explanation,
      t.caution,
    ].join("\n");
    const success = onUseNote(note);
    setTooLong(!success);
    setAdded(success);
  }
  return (
    <details className="symptom-checklist">
      <summary id="symptom-title">{t.title}</summary>
      <p>{t.help}</p>
      <fieldset>
        <legend className="sr-only">{t.title}</legend>
        {symptoms.map((s) => (
          <label key={s.id} className="symptom-option">
            <input
              type="checkbox"
              checked={selected.includes(s.id)}
              onChange={() => toggle(s.id)}
            />
            <span>{s[locale]}</span>
          </label>
        ))}
      </fieldset>
      <button
        className="secondary-button"
        type="button"
        onClick={() => {
          setChecked(true);
          setTooLong(false);
        }}
      >
        {t.compare}
      </button>
      {checked && (
        <div role="status">
          <h3>{resultLabel}</h3>
          <p>{result.explanation}</p>
          <p>{t.caution}</p>
          {result.kind === "possible" && (
            <a href={result.source} target="_blank" rel="noreferrer">
              {t.source}
            </a>
          )}
          {canUseNote && (
            <button
              className="secondary-button"
              type="button"
              disabled={added}
              onClick={useNote}
            >
              {t.use}
            </button>
          )}
          {tooLong && <p>{t.space}</p>}
          {added && <p>{t.added}</p>}
        </div>
      )}
    </details>
  );
}
