import { describe, expect, it } from "vitest";
import { fieldSchema, observationSchema, taskSchema } from "../src/index";

const base = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  userId: "550e8400-e29b-41d4-a716-446655440001",
  version: 1,
  createdAt: "2026-12-22T08:00:00Z",
  updatedAt: "2026-12-22T08:00:00Z",
};

describe("shared domain contracts", () => {
  it.each([
    { id: "bad" }, { userId: "not-an-owner" }, { version: 0 },
    { createdAt: "yesterday" }, { deletedAt: "not-a-date" },
  ])("rejects an invalid record base %o", (invalid) => {
    expect(fieldSchema.safeParse({ ...base, name: "North field", ...invalid }).success).toBe(false);
  });
  it("allows a minimally described field without guessing its size or crop", () => {
    expect(fieldSchema.safeParse({ ...base, name: "North field" }).success).toBe(true);
  });
  it("accepts photo-only observations but rejects an empty observation", () => {
    const common = { ...base, fieldId: base.id, observedAt: base.createdAt };
    expect(observationSchema.safeParse({ ...common, photo: { storageKey: "pending/photo", contentType: "image/jpeg", sizeBytes: 1024 } }).success).toBe(true);
    expect(observationSchema.safeParse(common).success).toBe(false);
  });
  it("rejects an impossible calendar due date", () => {
    expect(taskSchema.safeParse({ ...base, fieldId: base.id, title: "Return", dueDate: "2026-02-30" }).success).toBe(false);
  });
  it("accepts a valid field and rejects invalid identity/version", () => {
    expect(
      fieldSchema.safeParse({
        ...base,
        name: "North plot",
        crop: "Wheat",
        areaHectares: 1.25,
      }).success,
    ).toBe(true);
    expect(
      fieldSchema.safeParse({
        ...base,
        id: "bad",
        version: 0,
        name: "",
        crop: "Wheat",
        areaHectares: -1,
      }).success,
    ).toBe(false);
  });

  it("validates observations and tasks against field UUIDs", () => {
    const common = { ...base, fieldId: base.id };
    expect(
      observationSchema.safeParse({
        ...common,
        observedAt: base.createdAt,
        note: "Leaves show spots",
      }).success,
    ).toBe(true);
    expect(
      observationSchema.safeParse({
        ...common,
        observedAt: "yesterday",
        note: " ",
      }).success,
    ).toBe(false);
    expect(
      taskSchema.parse({ ...common, title: "Inspect irrigation" }).completed,
    ).toBe(false);
  });
});
