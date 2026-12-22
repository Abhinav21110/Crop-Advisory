import { describe, expect, it } from "vitest";
import { checkSymptoms, symptoms } from "../lib/daily/wheat-symptoms";

describe("wheat symptom comparison", () => {
  it.each([
    ["white", "Powdery mildew"],
    ["rows", "Stripe rust"],
    ["scattered", "Leaf rust"],
  ] as const)("returns a reference-backed possibility for %s", (sign, name) => {
    const result = checkSymptoms([sign], "en");
    expect(result.kind).toBe("possible");
    if (result.kind === "possible") {
      expect(result.name).toBe(name);
      expect(result.source).toMatch(/^https:\/\//);
      expect(result.explanation).toBeTruthy();
    }
  });
  it("leaves absent, general and conflicting signs unsure", () => {
    expect(checkSymptoms([], "en").kind).toBe("unsure");
    expect(checkSymptoms(["yellow", "brown"], "en").kind).toBe("unsure");
    expect(checkSymptoms(["rows", "scattered"], "en").kind).toBe("unsure");
  });
  it("keeps general signs neutral and translates results", () => {
    expect(checkSymptoms(["rows", "yellow"], "en")).toEqual(
      checkSymptoms(["rows"], "en"),
    );
    expect(checkSymptoms(["rows"], "hi")).toMatchObject({
      kind: "possible",
      name: "धारीदार रतुआ",
    });
    expect(symptoms.every((s) => s.en && s.hi)).toBe(true);
  });
});
