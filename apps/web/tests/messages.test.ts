import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import hi from "../messages/hi.json";
import accountEn from "../messages/account-en.json";
import accountHi from "../messages/account-hi.json";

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

describe("account language coverage", () => {
  it("covers every account resource in English and Hindi", () => {
    expect(Object.keys(accountEn).sort()).toEqual(
      Object.keys(accountHi).sort(),
    );
    for (const value of Object.values(accountHi))
      expect(value.trim().length).toBeGreaterThan(0);
  });
  it("states server-only saving and guest recovery limits in both languages", () => {
    expect(accountEn.notice).toContain(
      "Offline saving and sync are not available",
    );
    expect(accountHi.notice).toContain("ऑफ़लाइन");
    expect(accountEn.guestNotice).toContain("Clearing browser data");
    expect(accountHi.guestNotice).toContain("ब्राउज़र डेटा हटाने");
  });
});
