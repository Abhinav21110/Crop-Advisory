export type Locale = "en" | "hi";
export const symptoms = [
  {
    id: "white",
    en: "White or grey powdery patches on leaves",
    hi: "पत्तियों पर सफेद या धूसर चूर्ण जैसे धब्बे",
  },
  {
    id: "rows",
    en: "Yellow or orange raised spots in rows along a leaf",
    hi: "पत्ती पर कतारों में पीले या नारंगी उभरे धब्बे",
  },
  {
    id: "scattered",
    en: "Scattered reddish-orange raised spots",
    hi: "बिखरे हुए लाल-नारंगी उभरे धब्बे",
  },
  { id: "yellow", en: "Leaves turning yellow", hi: "पत्तियाँ पीली पड़ रही हैं" },
  {
    id: "brown",
    en: "Flat brown patches on leaves",
    hi: "पत्तियों पर सपाट भूरे धब्बे",
  },
] as const;
export type Symptom = (typeof symptoms)[number]["id"];
const patterns = [
  {
    id: "white",
    en: "Powdery mildew",
    hi: "चूर्णिल फफूंद",
    explanation: {
      en: "White or grey powdery growth can occur with powdery mildew.",
      hi: "सफेद या धूसर चूर्ण जैसी परत चूर्णिल फफूंद में दिख सकती है।",
    },
    source: "https://ipm.ucanr.edu/agriculture/small-grains/powdery-mildew/",
  },
  {
    id: "rows",
    en: "Stripe rust",
    hi: "धारीदार रतुआ",
    explanation: {
      en: "Yellow-orange raised spots in rows can occur with stripe rust.",
      hi: "कतारों में पीले-नारंगी उभरे धब्बे धारीदार रतुआ में दिख सकते हैं।",
    },
    source: "https://striperust.wsu.edu/disease-info/symptoms-signs/",
  },
  {
    id: "scattered",
    en: "Leaf rust",
    hi: "पत्ती का रतुआ",
    explanation: {
      en: "Scattered reddish-orange raised spots can occur with leaf rust.",
      hi: "बिखरे लाल-नारंगी उभरे धब्बे पत्ती के रतुआ में दिख सकते हैं।",
    },
    source:
      "https://extension.sdstate.edu/stripe-rust-and-leaf-rust-developing-winter-wheat",
  },
] as const;
export function checkSymptoms(selected: readonly Symptom[], locale: Locale) {
  const matches = patterns.filter((p) => selected.includes(p.id));
  if (matches.length === 1) {
    const p = matches[0];
    return {
      kind: "possible" as const,
      name: p[locale],
      explanation: p.explanation[locale],
      source: p.source,
    };
  }
  return {
    kind: "unsure" as const,
    explanation:
      locale === "en"
        ? matches.length > 1
          ? "Several distinct patterns were selected."
          : "The selected signs do not distinguish a single possibility."
        : matches.length > 1
          ? "कई अलग-अलग लक्षण चुने गए हैं।"
          : "चुने गए लक्षण किसी एक संभावना को स्पष्ट नहीं करते।",
  };
}
