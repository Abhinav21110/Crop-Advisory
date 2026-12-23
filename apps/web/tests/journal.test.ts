import { describe, expect, it } from "vitest";
import {
  csvCell, emptyJournalFilters, filterJournal, journalCsv, journalDay, journalType,
  type JournalObservation,
} from "../lib/daily/journal";

const entries: JournalObservation[] = [
  { id: "1", note: "Leaves yellow", observedAt: "2026-12-20T12:00:00", syncState: "synced" },
  { id: "2", note: "Check-up: better · New leaves", observedAt: "2026-12-21T12:00:00", syncState: "pending" },
  { id: "3", note: null, observedAt: "2026-12-22T12:00:00", syncState: "conflict" },
];

describe("journal filters", () => {
  it("combines case-insensitive search, type and inclusive local dates", () => {
    expect(filterJournal(entries, { ...emptyJournalFilters, query: " LEAVES ", type: "checkup", from: "2026-12-21", to: "2026-12-21" }).map((e) => e.id)).toEqual(["2"]);
    expect(filterJournal(entries, { ...emptyJournalFilters, query: "missing" })).toEqual([]);
    expect(filterJournal(entries, emptyJournalFilters)).toEqual(entries);
  });
  it("handles photo-only entries and invalid dates", () => {
    expect(journalType(null)).toBe("observation");
    expect(journalType("Check-up: worse")).toBe("checkup");
    expect(journalType("Check-up: betterment")).toBe("observation");
    expect(journalDay("invalid")).toBe("");
    expect(filterJournal([{ ...entries[0]!, observedAt: "invalid" }], { ...emptyJournalFilters, from: "2026-01-01" })).toEqual([]);
  });
});

describe("journal CSV", () => {
  it("escapes quotes, newlines and spreadsheet formulas", () => {
    expect(csvCell('=SUM("x")')).toBe('"' + "'" + '=SUM(""x"")"');
    expect(csvCell("  @test")).toBe('"' + "'" + '  @test"');
    expect(csvCell("line one\nline two")).toBe('"line one\nline two"');
    expect(csvCell("किसान")).toBe('"किसान"');
  });
  it("exports only supplied entries with field and crop information", () => {
    const csv = journalCsv([entries[1]!], "North, field", "Wheat");
    expect(csv).toContain('"North, field","Wheat","checkup"');
    expect(csv).toContain("New leaves");
    expect(csv).not.toContain("Leaves yellow");
    expect(csv.split("\r\n")).toHaveLength(3);
  });
});

it("searches translated check-ups and exports localized headings and status", () => {
  expect(filterJournal(entries, { ...emptyJournalFilters, query: "दोबारा जाँच" }, "hi").map((e) => e.id)).toEqual(["2"]);
  const csv = journalCsv([entries[1]!], "उत्तर खेत", "गेहूँ", "hi");
  expect(csv).toContain('"अवलोकन का समय"');
  expect(csv).toContain('"दोबारा जाँच"');
  expect(csv).toContain('"सिंक बाकी"');
  expect(csv).toContain("दोबारा जाँच: बेहतर · New leaves");
});
