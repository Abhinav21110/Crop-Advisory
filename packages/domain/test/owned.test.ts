import { describe, expect, it } from "vitest";
import { createSchemas, patchSchemas, mutationVersion } from "../src/index";

const fieldId = "550e8400-e29b-41d4-a716-446655440000";
const userId = "550e8400-e29b-41d4-a716-446655440001";

describe("owned mutation contracts", () => {
  it("rejects ownership, version, timestamp, and unknown fields on create", () => {
    for (const key of [
      "ownerId",
      "userId",
      "version",
      "createdAt",
      "updatedAt",
      "deletedAt",
    ]) {
      expect(
        createSchemas.field.safeParse({ name: "Plot", [key]: userId }).success,
      ).toBe(false);
    }
  });
  it("keeps linked identifiers immutable in patches", () => {
    expect(patchSchemas.observation.safeParse({ fieldId }).success).toBe(false);
    expect(patchSchemas.task.safeParse({ concernId: fieldId }).success).toBe(
      false,
    );
    expect(patchSchemas.season.safeParse({ fieldId }).success).toBe(false);
  });
  it("requires note or photo evidence and validates UUIDs", () => {
    expect(createSchemas.observation.safeParse({ fieldId }).success).toBe(
      false,
    );
    expect(
      createSchemas.observation.safeParse({ fieldId, note: "Leaf spots" })
        .success,
    ).toBe(true);
    expect(
      createSchemas.observation.safeParse({
        fieldId: "bad",
        note: "Leaf spots",
      }).success,
    ).toBe(false);
  });
  it("checks timezone names and date validity", () => {
    expect(
      createSchemas.field.safeParse({ name: "Plot", timezone: "Asia/Kolkata" })
        .success,
    ).toBe(true);
    expect(
      createSchemas.field.safeParse({ name: "Plot", timezone: "Mars/Olympus" })
        .success,
    ).toBe(false);
    expect(
      createSchemas.task.safeParse({
        fieldId,
        title: "Visit",
        dueDate: "2026-02-30",
      }).success,
    ).toBe(false);
  });
  it("enforces text bounds and positive expected versions", () => {
    expect(createSchemas.field.safeParse({ name: " " }).success).toBe(false);
    expect(
      createSchemas.field.safeParse({ name: "x".repeat(121) }).success,
    ).toBe(false);
    expect(mutationVersion.safeParse(1).success).toBe(true);
    expect(mutationVersion.safeParse(0).success).toBe(false);
  });
});
