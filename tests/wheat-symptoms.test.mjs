import test from 'node:test';
import assert from 'node:assert/strict';
import { checkWheatSymptoms, wheatSymptoms } from '../src/data/wheatSymptoms.ts';

const symptom = (id) => wheatSymptoms.find((item) => item.id === id).id;

test('publishes the five supported symptom choices', () => {
  assert.deepEqual(wheatSymptoms, [
    { id: 'white-patches', label: 'White or grey powdery patches on leaves' },
    { id: 'yellow-rows', label: 'Yellow or orange raised spots in rows along a leaf' },
    { id: 'scattered-orange', label: 'Scattered reddish-orange raised spots' },
    { id: 'yellowing', label: 'Leaves turning yellow' },
    { id: 'flat-brown', label: 'Flat brown patches on leaves' },
  ]);
});

test('matches a powdery mildew pattern with explanation, observation, and source', () => {
  const result = checkWheatSymptoms([symptom('white-patches')]);
  assert.equal(result.kind, 'match');
  assert.equal(result.match.name, 'Powdery mildew');
  assert.match(result.match.evidence, /powdery|white|grey/i);
  assert.match(result.match.lookFor, /several leaves/i);
  assert.equal(result.match.source.label, 'UC IPM');
  assert.equal(result.match.source.url, 'https://ipm.ucanr.edu/agriculture/small-grains/powdery-mildew/');
});

test('matches stripe rust pattern and cites SDSU', () => {
  const result = checkWheatSymptoms([symptom('yellow-rows')]);
  assert.equal(result.kind, 'match');
  assert.equal(result.match.name, 'Stripe rust');
  assert.match(result.match.evidence, /rows|yellow|orange/i);
  assert.match(result.match.lookFor, /several leaves/i);
  assert.equal(result.match.source.label, 'South Dakota State University Extension');
  assert.equal(result.match.source.url, 'https://extension.sdstate.edu/stripe-rust-and-leaf-rust-developing-winter-wheat');
});

test('matches leaf rust pattern and cites SDSU', () => {
  const result = checkWheatSymptoms([symptom('scattered-orange')]);
  assert.equal(result.kind, 'match');
  assert.equal(result.match.name, 'Leaf rust');
  assert.match(result.match.evidence, /scattered|orange|spots/i);
  assert.match(result.match.lookFor, /several leaves/i);
  assert.equal(result.match.source.label, 'South Dakota State University Extension');
  assert.equal(result.match.source.url, 'https://extension.sdstate.edu/stripe-rust-and-leaf-rust-developing-winter-wheat');
});

test('returns unsure for empty, general-only, and conflicting distinctive patterns', () => {
  for (const selected of [
    [],
    [symptom('yellowing')],
    [symptom('flat-brown')],
    [symptom('white-patches'), symptom('yellow-rows')],
  ]) {
    const result = checkWheatSymptoms(selected);
    assert.equal(result.kind, 'unsure');
    assert.ok(result.reason);
    assert.match(result.lookFor, /several leaves/i);
    assert.doesNotMatch(result.lookFor, /rows|scattered/i);
    assert.doesNotMatch(JSON.stringify(result), /healthy|treat|spray|confidence/i);
  }
});

test('a general symptom can accompany one distinctive pattern without changing its match', () => {
  const distinctive = checkWheatSymptoms([symptom('scattered-orange')]);
  const withGeneral = checkWheatSymptoms([symptom('scattered-orange'), symptom('yellowing')]);
  assert.deepEqual(withGeneral, distinctive);
});
