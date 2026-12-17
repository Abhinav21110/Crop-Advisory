export const wheatSymptoms = [
  { id: 'white-patches', label: 'White or grey powdery patches on leaves' },
  { id: 'yellow-rows', label: 'Yellow or orange raised spots in rows along a leaf' },
  { id: 'scattered-orange', label: 'Scattered reddish-orange raised spots' },
  { id: 'yellowing', label: 'Leaves turning yellow' },
  { id: 'flat-brown', label: 'Flat brown patches on leaves' },
] as const;

export type WheatSymptom = (typeof wheatSymptoms)[number]['id'];

type WheatMatch = {
  kind: 'match';
  match: {
    name: string;
    evidence: string;
    lookFor: string;
    source: { label: string; url: string };
  };
};

type WheatUnsure = {
  kind: 'unsure';
  reason: string;
  lookFor: string;
};

const mildewLookFor =
  'Check several leaves, especially lower leaves, for more white or grey powdery patches.';
const rustLookFor =
  'Compare the layout of spots on several leaves: stripe rust tends to form rows, while leaf rust spots are scattered.';
const unsureLookFor =
  'Look at several leaves. Note the colour of any marks and where they appear.';

const patterns: { id: WheatSymptom; match: WheatMatch['match'] }[] = [
  {
    id: 'white-patches',
    match: {
      name: 'Powdery mildew',
      evidence:
        'White or grey powdery patches fit the visible pattern described for powdery mildew.',
      lookFor: mildewLookFor,
      source: {
        label: 'UC IPM',
        url: 'https://ipm.ucanr.edu/agriculture/small-grains/powdery-mildew/',
      },
    },
  },
  {
    id: 'yellow-rows',
    match: {
      name: 'Stripe rust',
      evidence:
        'Raised yellow or orange spots arranged in rows fit the visible pattern described for stripe rust.',
      lookFor: rustLookFor,
      source: {
        label: 'South Dakota State University Extension',
        url: 'https://extension.sdstate.edu/stripe-rust-and-leaf-rust-developing-winter-wheat',
      },
    },
  },
  {
    id: 'scattered-orange',
    match: {
      name: 'Leaf rust',
      evidence:
        'Scattered reddish-orange raised spots fit the visible pattern described for leaf rust.',
      lookFor: rustLookFor,
      source: {
        label: 'South Dakota State University Extension',
        url: 'https://extension.sdstate.edu/stripe-rust-and-leaf-rust-developing-winter-wheat',
      },
    },
  },
];

export function checkWheatSymptoms(
  selected: readonly WheatSymptom[],
): WheatMatch | WheatUnsure {
  const distinctive = patterns.filter(({ id }) => selected.includes(id));

  if (distinctive.length === 1) {
    const [onlyPattern] = distinctive;
    return { kind: 'match', match: onlyPattern.match };
  }

  const reason =
    distinctive.length > 1
      ? 'More than one distinct pattern was selected, so these signs do not point to one clear possibility.'
      : selected.length === 0
        ? 'No symptoms were selected, so there is not enough information to suggest a possibility.'
        : 'The selected general signs do not distinguish among possible causes.';

  return { kind: 'unsure', reason, lookFor: unsureLookFor };
}
