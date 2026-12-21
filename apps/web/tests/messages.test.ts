import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import hi from "../messages/hi.json";

describe("preview language coverage", () => {
  it("provides non-empty Hindi text for every English UI message", () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
    for (const value of Object.values(hi))
      expect(value.trim().length).toBeGreaterThan(0);
  });
  it("describes preview limitations in both languages", () => {
    expect(en.writingDisclaimer).toContain("not saved");
    expect(hi.writingDisclaimer).toContain("सहेजा");
    expect(en.weatherDisclaimer).toContain("No live forecast");
    expect(hi.weatherDisclaimer).toContain("ताज़ा मौसम नहीं");
  });
});
