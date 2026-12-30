import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLabel } from './label.ts';
import { assess } from './rule-engine.ts';
import { SAMPLES } from './samples.ts';
import { decodeShare, encodeShare, type SharedResult } from './share-link.ts';

const profile = { conditions: ['kidney' as const, 'pancreatitis' as const, 'diabetes' as const], otherConditions: ['뇌전증'], allergies: ['chicken' as const], suspectedAllergies: ['egg' as const], avoidIngredients: ['글리세린'] };
const share = (raw: unknown): SharedResult => {
  const label = parseLabel(raw)!;
  return { label, profile, status: assess(label, profile).status };
};

test('링크로 받은 결과는 보낸 결과와 판정이 같다', async () => {
  const dry = { id: 'fat', state: 'declared', value: 20, unit: '%', qualifier: 'min', evidence: '조지방 20% (건물 기준)' };
  const cases = [
    SAMPLES[0].label,
    SAMPLES[1].label,
    { ...SAMPLES[0].label, nutrients: [dry, { id: 'moisture', state: 'ambiguous' }] },
    { ...SAMPLES[0].label, productName: null, analysisVisibility: 'partial', ingredientsVisibility: 'partial', nutrients: [{ id: 'ash', state: 'not_declared' }] },
  ];
  for (const raw of cases) {
    const sent = share(raw);
    const got = await decodeShare(await encodeShare(sent));
    assert.ok(got);
    assert.deepEqual(assess(got.label, got.profile), assess(sent.label, sent.profile));
    assert.deepEqual({ ...got.label, nutrients: got.label.nutrients.map((n) => ({ ...n, evidence: null })) }, { ...sent.label, nutrients: sent.label.nutrients.map((n) => ({ ...n, evidence: null })) });
  }
});

test('원재료가 많아도 링크가 메신저로 보낼 만큼 짧다', async () => {
  const names = '닭고기, 고구마, 감자전분, 완두단백, 치즈분말, 밀글루텐, 글리세린, 정제소금, 연어오일, 비타민E, 타우린, 로즈마리추출물, 단호박, 사과, 당근, 브로콜리, 현미, 귀리, 아마씨, 크랜베리, 블루베리, 유산균, 난각칼슘, 효모, 해조분말, 구연산, 솔비톨, 젤라틴, 콜라겐, 비트';
  const length = (await encodeShare(share({ ...SAMPLES[0].label, ingredients: names.split(', ') }))).length;
  assert.ok(length < 900, String(length));
});

test('잘리거나 고쳐진 링크는 결과로 보지 않는다', async () => {
  const link = await encodeShare(share(SAMPLES[0].label));
  for (const bad of ['', '1', 'x', '9abc', link.slice(0, 40), link.slice(0, -1), `0${btoa('[1]')}z`, `0${btoa('{}')}z`, `0${btoa('[2,0]')}z`, 'a'.repeat(40_000)]) assert.equal(await decodeShare(bad), null, bad.slice(0, 20));
});
