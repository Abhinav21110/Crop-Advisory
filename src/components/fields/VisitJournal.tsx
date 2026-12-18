import { FormEvent, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useFieldDraft } from "@/hooks/useFieldDraft";
import ObservationPhoto from "./ObservationPhoto";
import PhotoComparison from "./PhotoComparison";
import {
  fieldRequest,
  visitLabels,
  type Field,
  type Observation,
  type Season,
  type VisitType,
} from "@/services/fieldWorkspace";

export function ObservationForm({
  field,
  textareaRef,
}: {
  field: Field;
  textareaRef: React.Ref<HTMLTextAreaElement>;
}) {
  const [note, setNote] = useFieldDraft(field.id);
  const [visitType, setVisitType] = useState<VisitType>("general");
  const client = useQueryClient();
  const submission = useRef({ signature: "", id: "" });
  const save = useMutation({
    mutationFn: (text: string) => {
      const signature = JSON.stringify({
        text,
        visitType,
        seasonId: field.seasonId,
      });
      if (submission.current.signature !== signature)
        submission.current = {
          signature,
          // randomUUID requires a secure context; local-network HTTP can omit it.
          id:
            globalThis.crypto?.randomUUID?.() ||
            `${field.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        };
      return fieldRequest<{ observation: Observation }>("/api/observations", {
        method: "POST",
        body: JSON.stringify({
          fieldId: field.id,
          seasonId: field.seasonId,
          note: text,
          visitType,
          requestId: submission.current.id,
        }),
      });
    },
    onSuccess: async (result) => {
      setNote((current) =>
        current.trim() === result.observation.note ? "" : current,
      );
      submission.current = { signature: "", id: "" };
      await client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!save.isPending && note.trim()) save.mutate(note.trim());
  }
  return (
    <form className="observation-form" onSubmit={submit}>
      <label htmlFor="observation">Observation</label>
      <Textarea
        ref={textareaRef}
        id="observation"
        aria-describedby="observation-help"
        value={note}
        onChange={(event) => {
          setNote(event.target.value);
          if (!save.isPending) save.reset();
        }}
        placeholder="What do you see in the field?"
        rows={4}
        required
        maxLength={600}
      />
      <div className="visit-type-row">
        <label htmlFor="visit-type">
          Visit type <span>(optional)</span>
        </label>
        <select
          id="visit-type"
          value={visitType}
          onChange={(event) => {
            setVisitType(event.target.value as VisitType);
            if (!save.isPending) save.reset();
          }}
        >
          {Object.entries(visitLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <p id="observation-help" className="form-help">
        <span>Up to 600 characters.</span>
        <span>
          {note.trim()
            ? "Draft · not saved"
            : "Saved records belong to this browser’s workspace."}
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
            disabled={save.isPending}
            onClick={() => note.trim() && save.mutate(note.trim())}
          >
            Try again
          </Button>
        </p>
      )}
      {save.isSuccess && (
        <p className="field-success" role="status">
          <CheckCircle2 size={17} aria-hidden="true" />
          {note.trim()
            ? "Observation saved. Your new draft is not saved yet."
            : "Observation saved to your journal."}
        </p>
      )}
    </form>
  );
}

export function VisitJournal({
  field,
  observations,
  seasons,
}: {
  field: Field;
  observations: Observation[];
  seasons: Season[];
}) {
  const [type, setType] = useState("");
  const [season, setSeason] = useState("");
  const visible = observations.filter(
    (item) =>
      (!type || (item.visitType || "general") === type) &&
      (!season || item.seasonId === season),
  );
  const fieldSeasons = seasons.filter((item) => item.fieldId === field.id);
  return (
    <section className="journal" aria-labelledby="journal-heading">
      <div className="journal-heading">
        <h2 id="journal-heading">
          <NotebookPen size={20} aria-hidden="true" />
          Field journal
        </h2>
        <span>
          {observations.length}{" "}
          {observations.length === 1 ? "entry" : "entries"}
        </span>
      </div>
      {observations.length > 0 && (
        <div className="journal-filters">
          <label>
            Visit type filter
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              <option value="">All visit types</option>
              {Object.entries(visitLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {fieldSeasons.length > 1 && (
            <label>
              Season filter
              <select
                value={season}
                onChange={(event) => setSeason(event.target.value)}
              >
                <option value="">All seasons</option>
                {fieldSeasons.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.crop} ·{" "}
                    {item.sowingDate || item.startedAt || "Season"}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <PhotoComparison fieldId={field.id} />
      {visible.length ? (
        <ol>
          {visible.map((item) => (
            <li key={item.id}>
              <span className="visit-kind">
                {visitLabels[item.visitType || "general"] ||
                  "General observation"}
              </span>
              <p>{item.note}</p>
              <time dateTime={item.createdAt}>
                {new Intl.DateTimeFormat(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: field.timezone || "Asia/Kolkata",
                }).format(new Date(item.createdAt))}
              </time>
              <ObservationPhoto observationId={item.id} date={item.createdAt} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="journal-empty">
          {observations.length
            ? "No visits match these filters. Choose another visit type or season."
            : "Your saved observations will appear here."}
        </p>
      )}
    </section>
  );
}
