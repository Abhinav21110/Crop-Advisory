/** Translate the app-generated check-up prefix; keep the farmer's note verbatim. */
export function displayObservationNote(
  note: string | null,
  locale: "en" | "hi",
) {
  if (!note || locale === "en") return note;
  const result = /^Check-up: (better|same|worse)([\s\S]*)$/.exec(note);
  if (!result) return note;
  const labels: Record<string, string> = {
    better: "बेहतर",
    same: "वैसी ही",
    worse: "खराब",
  };
  return `दोबारा जाँच: ${labels[result[1]!]}${result[2]}`;
}
