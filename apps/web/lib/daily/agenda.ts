import type { LocalRecord } from "../offline/types";

export const dueFilters = ["all", "overdue", "dueToday", "upcoming"] as const;
export type DueFilter = (typeof dueFilters)[number];

export function validTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// Older browser records can contain a value the server would reject.
export function fieldTimeZone(value: unknown) {
  return typeof value === "string" && validTimeZone(value)
    ? value
    : "Asia/Kolkata";
}

export function dateInZone(timezone: string, offset = 0, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: fieldTimeZone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)?.value;
  const date = new Date(
    `${part("year")}-${part("month")}-${part("day")}T12:00:00Z`,
  );
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** Records come from one owner-scoped store. Due dates are local calendar dates. */
export function agenda(
  records: LocalRecord[],
  fieldId: string,
  filter: DueFilter,
  now: Date,
) {
  const fields = new Map(
    records
      .filter((r) => r.entity === "field" && !r.deleted && !r.data.archived)
      .map((r) => [r.id, r]),
  );
  const counts = { all: 0, overdue: 0, dueToday: 0, upcoming: 0 };
  const dates = new Map<string, string>();
  const items = records.flatMap((task) => {
    if (task.entity !== "task" || task.deleted || task.data.completedAt)
      return [];
    const field = fields.get(String(task.data.fieldId));
    if (!field || (fieldId && field.id !== fieldId)) return [];
    const zone = String(
      task.data.timezone ?? field.data.timezone ?? "Asia/Kolkata",
    );
    const today = dates.get(zone) ?? dateInZone(zone, 0, now);
    dates.set(zone, today);
    const due = String(task.data.dueDate ?? "");
    const status =
      !due || due > today ? "upcoming" : due === today ? "dueToday" : "overdue";
    counts.all++;
    counts[status]++;
    return filter === "all" || status === filter
      ? [{ task, field, today, zone, due, status } as const]
      : [];
  });
  items.sort((a, b) =>
    (a.due || "9999-99-99").localeCompare(b.due || "9999-99-99"),
  );
  return { items, counts, fieldCount: fields.size };
}
