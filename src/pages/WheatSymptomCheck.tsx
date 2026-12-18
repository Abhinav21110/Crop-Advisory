import { FormEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  checkWheatSymptoms,
  wheatSymptoms,
  type WheatSymptom,
} from "@/data/wheatSymptoms";

type Props = { mainRef: React.Ref<HTMLElement> };

export default function WheatSymptomCheck({ mainRef }: Props) {
  const [selected, setSelected] = useState<WheatSymptom[]>([]);
  const [result, setResult] = useState<
    ReturnType<typeof checkWheatSymptoms> | null
  >(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);

  const toggle = (id: WheatSymptom) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
    setResult(null);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = checkWheatSymptoms(selected);
    setResult(next);
    requestAnimationFrame(() => resultHeading.current?.focus());
  };

  return (
    <main
      ref={mainRef}
      className="field-main wheat-check-screen"
      id="main-content"
      tabIndex={-1}
    >
      <Link className="wheat-back-link" to="/">
        <ArrowLeft size={17} aria-hidden="true" /> Back to Today and journal
      </Link>
      <h1>Check wheat leaf symptoms</h1>
      <p className="lead">
        Select the signs you can see on one wheat plant. Use any match as a
        clue for what to check next.
      </p>

      <form className="wheat-check-form" onSubmit={submit}>
        <fieldset>
          <legend>What do you see on the leaves?</legend>
          <div className="wheat-symptom-list">
            {wheatSymptoms.map((symptom) => (
              <label className="wheat-symptom-option" key={symptom.id}>
                <input
                  type="checkbox"
                  name="wheat-symptoms"
                  value={symptom.id}
                  checked={selected.includes(symptom.id)}
                  onChange={() => toggle(symptom.id)}
                />
                <span>{symptom.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button className="field-button" type="submit">
          See possible matches
        </Button>
      </form>

      {result && (
        <section className="wheat-result">
          {result.kind === "match" ? (
            <>
              <h2 ref={resultHeading} tabIndex={-1}>
                Possible match
                <span className="wheat-visually-hidden">
                  {" — "}{result.match.name}
                </span>
              </h2>
              <p className="wheat-candidate">{result.match.name}</p>
              <p>
                <strong>Why it may fit</strong><br />
                {result.match.evidence}
              </p>
              <p>
                <strong>What to look for</strong><br />
                {result.match.lookFor}
              </p>
              <a
                href={result.match.source.url}
                target="_blank"
                rel="noreferrer"
              >
                {result.match.source.label} (opens in a new tab)
              </a>
            </>
          ) : (
            <>
              <h2 ref={resultHeading} tabIndex={-1}>
                Unsure
              </h2>
              <p>{result.reason}</p>
              <p>
                <strong>Next check</strong><br />
                {result.lookFor}
              </p>
            </>
          )}
        </section>
      )}
    </main>
  );
}
