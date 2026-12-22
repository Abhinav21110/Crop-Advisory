import { describe, expect, it } from "vitest";
import { createSchemas } from "../src/owned";

const id = "00000000-0000-4000-8000-000000000001";
describe("daily domain contracts", () => {
  it("validates field coordinates and accepts archive state", () => {
    expect(
      createSchemas.field.safeParse({ name: "North", latitude: 91 }).success,
    ).toBe(false);
    expect(
      createSchemas.field.parse({ name: "North", archived: true }).archived,
    ).toBe(true);
  });
  it("accepts nullable stage override and season reflection/yield", () => {
    expect(
      createSchemas.season.parse({
        fieldId: id,
        crop: "wheat",
        stageOverride: null,
        reflection: "Good",
        yieldKg: 42,
      }).yieldKg,
    ).toBe(42);
  });
  it("requires an observation note or media even when photo is pending", () => {
    expect(
      createSchemas.observation.parse({ fieldId: id, photoPending: true })
        .photoPending,
    ).toBe(true);
    expect(createSchemas.observation.safeParse({ fieldId: id }).success).toBe(
      false,
    );
  });
  it("bounds recurrence and accepts checkup outcome", () => {
    const task = {
      fieldId: id,
      title: "Return",
      recurrenceDays: 7,
      checkup: "better",
    };
    expect(createSchemas.task.parse(task).recurrenceDays).toBe(7);
    expect(
      createSchemas.task.safeParse({ ...task, recurrenceDays: 0 }).success,
    ).toBe(false);
    expect(
      createSchemas.task.safeParse({ ...task, recurrenceDays: 366 }).success,
    ).toBe(false);
  });
  it("rejects unknown and caller supplied ownership fields", () => {
    expect(
      createSchemas.field.safeParse({
        name: "North",
        archived: true,
        ownerId: id,
      }).success,
    ).toBe(false);
    expect(
      createSchemas.task.safeParse({
        fieldId: id,
        title: "Return",
        surprise: true,
      }).success,
    ).toBe(false);
  });
});
