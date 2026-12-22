import { expect, it } from "vitest";
import { displayObservationNote } from "../lib/daily/notes";
it("translates generated outcomes while preserving the exact farmer text", () => {
  expect(
    displayObservationNote(
      "Check-up: better · New leaves — किसान का नोट",
      "hi",
    ),
  ).toBe("दोबारा जाँच: बेहतर · New leaves — किसान का नोट");
  expect(displayObservationNote("Check-up: worse", "hi")).toBe(
    "दोबारा जाँच: खराब",
  );
});
it("leaves authored notes and English records intact", () => {
  expect(displayObservationNote("फसल अच्छी दिखी", "hi")).toBe("फसल अच्छी दिखी");
  expect(displayObservationNote("Check-up: same", "en")).toBe("Check-up: same");
  expect(displayObservationNote(null, "hi")).toBeNull();
});
