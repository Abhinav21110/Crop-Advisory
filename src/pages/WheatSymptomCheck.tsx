import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fieldRequest } from "@/services/fieldWorkspace";
import {
  checkWheatSymptoms,
  wheatSymptoms,
  type WheatSymptom,
} from "@/data/wheatSymptoms";

type Props = {
  mainRef: React.Ref<HTMLElement>;
  fieldId: string;
  fieldName: string;
};

export default function WheatSymptomCheck({
  mainRef,
  fieldId,
  fieldName,
}: Props) {
  const storageKey = `cropcare:wheat-symptoms:${fieldId}`;
  const [selected, setSelected] = useState<WheatSymptom[]>(() => {
    try {
      const stored: unknown = JSON.parse(
        sessionStorage.getItem(storageKey) ?? "[]",
      );
      return Array.isArray(stored)
        ? wheatSymptoms.map((s) => s.id).filter((id) => stored.includes(id))
        : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(selected));
    } catch {
      /* Checklist also works without storage. */
    }
  }, [storageKey, selected]);
  const [result, setResult] = useState<ReturnType<
    typeof checkWheatSymptoms
  > | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();
  const [review, setReview] = useState("");
  const requestId = useRef("");
  const save = useMutation({
    mutationFn: ({ text, id }: { text: string; id: string }) =>
      fieldRequest("/api/observations", {
        method: "POST",
        body: JSON.stringify({
          fieldId,
          note: text,
          visitType: "leaf-concern",
          requestId: id,
        }),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });

  const toggle = (id: WheatSymptom) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
    setResult(null);
    setReview("");
    requestId.current = "";
    save.reset();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = checkWheatSymptoms(selected);
    setResult(next);
    const labels =
      selected
        .map((id) => wheatSymptoms.find((s) => s.id === id)?.label)
        .filter(Boolean)
        .join(", ") || "none selected";
    setReview(
      `Leaf concern · ${next.kind === "match" ? `Possible match: ${next.match.name}. Source: ${next.match.source.label} (${next.match.source.url})` : "Unsure"}. Signs: ${labels}.`,
    );
    save.reset();
    requestId.current = "";
    requestAnimationFrame(() => resultHeading.current?.focus());
  };

  return (
    <main
      ref={mainRef}
      className="field-main wheat-check-screen"
      id="main-content"
      tabIndex={-1}
    >
      <Link
        className="wheat-back-link"
        to={`/?fieldId=${encodeURIComponent(fieldId)}`}
      >
        <ArrowLeft size={17} aria-hidden="true" /> Back to Today and journal
      </Link>
      <p className="checker-context">
        <Sprout size={17} aria-hidden="true" /> {fieldName} · Wheat
      </p>
      <h1>Check wheat leaf symptoms</h1>
      <p className="lead">
        Select the signs you can see on one wheat plant. Use any match as a clue
        for what to check next.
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
          <p className="symptom-help">
            {selected.length
              ? `${selected.length} ${selected.length === 1 ? "sign" : "signs"} selected`
              : "Choose any signs you can see. It’s okay to be unsure."}
          </p>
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
                  {" — "}
                  {result.match.name}
                </span>
              </h2>
              <p className="wheat-candidate">{result.match.name}</p>
              <p>
                <strong>Why it may fit</strong>
                <br />
                {result.match.evidence}
              </p>
              <p>
                <strong>What to look for</strong>
                <br />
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
                <strong>Next check</strong>
                <br />
                {result.lookFor}
              </p>
            </>
          )}
          <label htmlFor="symptom-review">Review what you found</label>
          <textarea
            id="symptom-review"
            rows={4}
            maxLength={600}
            value={review}
            onChange={(e) => {
              setReview(e.target.value);
              save.reset();
              requestId.current = "";
            }}
          />
          <Button
            type="button"
            className="field-button"
            disabled={save.isPending || save.isSuccess || !review.trim()}
            onClick={() => {
              if (!requestId.current)
                requestId.current =
                  globalThis.crypto?.randomUUID?.() ||
                  `${fieldId}-${Date.now()}`;
              save.mutate({ text: review.trim(), id: requestId.current });
            }}
          >
            {save.isPending ? "Saving…" : "Save leaf concern to journal"}
          </Button>
          {save.isError && (
            <p role="alert" className="field-error">
              {save.error.message}{" "}
              <Button
                type="button"
                className="text-button"
                onClick={() =>
                  requestId.current &&
                  save.mutate({ text: review.trim(), id: requestId.current })
                }
              >
                Try again
              </Button>
            </p>
          )}
          {save.isSuccess && (
            <p role="status" className="field-success">
              Leaf concern saved to your journal.
            </p>
          )}
          <Button asChild className="field-button">
            <Link to={`/?fieldId=${encodeURIComponent(fieldId)}`}>
              Return to field journal{" "}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </Button>
        </section>
      )}
    </main>
  );
}
