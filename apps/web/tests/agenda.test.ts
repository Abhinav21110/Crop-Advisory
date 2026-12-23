import { expect, it } from "vitest";
import { agenda, dateInZone } from "../lib/daily/agenda";
import type { LocalRecord } from "../lib/offline/types";

const now = new Date("2026-12-31T20:30:00Z");
function record(
  entity: LocalRecord["entity"],
  id: string,
  data: LocalRecord["data"],
): LocalRecord {
  return {
    entity,
    id,
    ownerId: "guest",
    data,
    updatedAt: 1,
    syncState: "pending",
    serverVersion: 0,
    localRevision: 1,
  };
}
const records = [
  record("field", "a", { timezone: "Asia/Kolkata" }),
  record("field", "b", { timezone: "Europe/London" }),
  record("field", "c", { archived: true }),
  record("task", "later", { fieldId: "b", dueDate: "2027-01-01" }),
  record("task", "due", { fieldId: "a", dueDate: "2027-01-01" }),
  record("task", "late", { fieldId: "a", dueDate: "2026-12-31" }),
  record("task", "override", {
    fieldId: "a",
    dueDate: "2026-12-31",
    timezone: "UTC",
  }),
  record("task", "archived", { fieldId: "c" }),
  record("task", "done", { fieldId: "a", completedAt: now.toISOString() }),
  record("task", "missing", { fieldId: "d" }),
  { ...record("task", "gone", { fieldId: "a" }), deleted: true },
];

it("counts open tasks in each task’s time zone across the year boundary", () => {
  const result = agenda(records, "", "all", now);
  expect(result.fieldCount).toBe(2);
  expect(result.counts).toEqual({
    all: 4,
    dueToday: 2,
    overdue: 1,
    upcoming: 1,
  });
  expect(result.items.map(({ task }) => task.id)).toEqual([
    "late",
    "override",
    "later",
    "due",
  ]);
  expect(dateInZone("Europe/London", 1, now)).toBe("2027-01-01");
});

it("scopes counts to one field but keeps all due categories available", () => {
  const result = agenda(records, "a", "overdue", now);
  expect(result.counts).toEqual({
    all: 3,
    overdue: 1,
    dueToday: 2,
    upcoming: 0,
  });
  expect(result.items.map(({ task }) => task.id)).toEqual(["late"]);
  expect(agenda(records, "b", "dueToday", now).items).toEqual([]);
});

it("keeps a task with an invalid legacy time zone usable in the default field time zone", () => {
  const old = record("task", "unsupported", {
    fieldId: "a",
    timezone: "Invalid/Zone",
    dueDate: "2027-01-01",
  });
  expect(
    agenda([...records, old], "a", "dueToday", now).items.map(
      ({ task }) => task.id,
    ),
  ).toContain(old.id);
  expect(dateInZone("Invalid/Zone", 1, now)).toBe("2027-01-02");
});
