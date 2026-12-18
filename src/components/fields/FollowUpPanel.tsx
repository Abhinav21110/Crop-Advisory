import { FormEvent, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  fieldRequest,
  type Field,
  type FollowUp,
} from "@/services/fieldWorkspace";

function localDay(timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function dateLabel(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

function TaskRow({ task, today }: { task: FollowUp; today: string }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [dueDate, setDueDate] = useState(task.dueDate);
  const [note, setNote] = useState("");
  const update = useMutation({
    mutationFn: (body: object) =>
      fieldRequest(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["workspace"] });
      setEditing(false);
      setNote("");
    },
  });
  const status = task.completedAt
    ? "Completed"
    : task.dueDate < today
      ? "Overdue"
      : task.dueDate === today
        ? "Due today"
        : "Upcoming";
  return (
    <li className={`followup-item${task.completedAt ? " is-complete" : ""}`}>
      <div className="followup-item-heading">
        <div>
          <strong>{task.title}</strong>
          <p>
            <span
              className={`task-status${status === "Overdue" ? " is-overdue" : ""}`}
            >
              {status}
            </span>{" "}
            <time dateTime={task.dueDate}>{dateLabel(task.dueDate)}</time>
          </p>
        </div>
        {!task.completedAt && (
          <Button
            type="button"
            className="secondary-button"
            aria-expanded={editing}
            onClick={() => {
              setEditing(!editing);
              update.reset();
            }}
          >
            Manage<span className="sr-only"> {task.title}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </Button>
        )}
        {task.completedAt && <Check size={22} aria-label="Completed" />}
      </div>
      {task.completedAt && task.completionNote && <p>{task.completionNote}</p>}
      {editing && (
        <div className="task-editor">
          <label htmlFor={`completion-${task.id}`}>
            Completion note <span>(optional)</span>
          </label>
          <textarea
            id={`completion-${task.id}`}
            rows={2}
            maxLength={600}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="What did you find?"
          />
          <Button
            type="button"
            className="field-button"
            disabled={update.isPending}
            onClick={() =>
              update.mutate({
                completed: true,
                completionNote: note.trim(),
                requestId: `complete-${task.id}`,
              })
            }
          >
            {update.isPending ? "Saving…" : "Complete follow-up"}
          </Button>
          <div className="reschedule-row">
            <label htmlFor={`due-${task.id}`}>
              New due date
              <input
                id={`due-${task.id}`}
                type="date"
                required
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
            <Button
              type="button"
              className="secondary-button"
              disabled={!dueDate || update.isPending}
              onClick={() => update.mutate({ dueDate })}
            >
              Reschedule
            </Button>
          </div>
          {update.isError && (
            <p role="alert" className="field-error">
              {update.error.message}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export default function FollowUpPanel({
  field,
  tasks,
}: {
  field: Field;
  tasks: FollowUp[];
}) {
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [adding, setAdding] = useState(false);
  const today = localDay(field.timezone || "Asia/Kolkata");
  const open = tasks
    .filter((task) => !task.completedAt)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const completed = tasks.filter((task) => task.completedAt);
  const create = useMutation({
    mutationFn: () =>
      fieldRequest("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          fieldId: field.id,
          title: title.trim(),
          dueDate,
        }),
      }),
    onSuccess: async () => {
      setTitle("");
      setDueDate("");
      setAdding(false);
      await client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (title.trim() && dueDate && !create.isPending) create.mutate();
  }
  return (
    <section className="followup-panel" aria-labelledby="followups-heading">
      <div className="section-heading">
        <div>
          <h2 id="followups-heading">
            <CalendarDays size={21} aria-hidden="true" /> Next visits
          </h2>
          <p>
            {open.length
              ? `${open.length} open ${open.length === 1 ? "follow-up" : "follow-ups"} · ${field.name}`
              : "Remember what to check on your next visit."}
          </p>
        </div>
        <Button
          type="button"
          className="secondary-button"
          aria-expanded={adding}
          onClick={() => {
            setAdding(!adding);
            create.reset();
          }}
        >
          <Plus size={18} aria-hidden="true" />
          Add follow-up
        </Button>
      </div>
      {adding && (
        <form className="task-create-form" onSubmit={submit}>
          <label htmlFor="task-title">
            What needs a follow-up?
            <input
              id="task-title"
              required
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Inspect the marked leaves"
            />
          </label>
          <label htmlFor="task-date">
            Due date
            <input
              id="task-date"
              type="date"
              required
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </label>
          <Button
            type="submit"
            className="field-button"
            disabled={create.isPending}
          >
            {create.isPending ? "Saving…" : "Save follow-up"}
          </Button>
          {create.isError && (
            <p className="field-error" role="alert">
              {create.error.message}
            </p>
          )}
        </form>
      )}
      {open.length ? (
        <ul className="followup-list">
          {open.map((task) => (
            <TaskRow key={task.id} task={task} today={today} />
          ))}
        </ul>
      ) : (
        <p className="followup-empty">
          No follow-ups yet. Add a check you want to remember; it will stay here
          until you complete it.
        </p>
      )}
      {completed.length > 0 && (
        <details className="completed-tasks">
          <summary>Completed follow-ups ({completed.length})</summary>
          <ul className="followup-list">
            {completed.map((task) => (
              <TaskRow key={task.id} task={task} today={today} />
            ))}
          </ul>
        </details>
      )}
      <p className="form-help">
        Due dates follow the field’s local day (
        {field.timezone || "Asia/Kolkata"}). Reminders appear here in the app.
      </p>
    </section>
  );
}
