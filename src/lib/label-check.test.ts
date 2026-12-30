import assert from 'node:assert/strict';
import test from 'node:test';
import { checkReadings } from './label-check.ts';
import { compareLabels, mergeLabels, missingParts, type MergeChoices } from './label-merge.ts';
import { applyDraft, toDraft } from './label-edit.ts';
import { parseLabel, type Label } from './label.ts';
import { assess } from './rule-engine.ts';
import { decodeShare, encodeShare } from './share-link.ts';

const none = { conditions: [], otherConditions: [], allergies: [], suspectedAllergies: [], avoidIngredients: [] };
const fat = (value: number) => ({ id: 'fat', state: 'declared', value, unit: '%', qualifier: 'min', evidence: `조지방 ${value}% 이상` });
const make = (over: object = {}): Label =>
  parseLabel({ productName: '카누들검', ingredientsVisibility: 'complete', analysisVisibility: 'complete', ingredients: ['고구마전분', '감자전분', '글리세린'], nutrients: [fat(4)], ...over })!;
const find = (label: Label, id: string) => label.nutrients.find((n) => n.id === id)!;
const plain: MergeChoices = { name: 'first', nutrients: {}, dropped: [], ingredientsComplete: false };

test('두 번 읽은 결과가 같으면 나누는 방식이 달라도 그대로 쓴다', () => {
  const a = make({ ingredients: ['비타민믹스(A,C)', '향료'] });
  const b = make({ ingredients: ['비타민믹스', 'A', 'C', '향료'], productName: '카누들 검' });
  const { label, agreed } = checkReadings(a, b);
  assert.deepEqual(label, a);
  assert.equal(agreed, true);
});

test('한 번만 읽힌 원재료는 판정에서 확인 필요가 되고 끝까지 읽은 것으로 보지 않는다', () => {
  const { label, agreed } = checkReadings(make(), make({ ingredients: ['고구마전분', '감자전분', '밀글루텐'] }));
  assert.deepEqual(label.ingredients, ['고구마전분', '감자전분']);
  assert.deepEqual(label.uncertainIngredients, ['글리세린', '밀글루텐']);
  assert.equal(label.ingredientsVisibility, 'partial');
  assert.equal(agreed, false);
  const result = assess(label, { ...none, allergies: ['gluten'] });
  assert.equal(result.status, 'gray');
  assert.ok(result.findings.some((f) => f.ingredients.includes('밀글루텐')));
  assert.ok(assess(label, { ...none, avoidIngredients: ['글리세린'] }).findings.some((f) => f.ruleId === 'avoid-ingredient' && f.status === 'gray'));
});

test('한 글자만 달라도 다른 표기를 버리지 않고 자료로 모으지 않는다', () => {
  const { label, agreed } = checkReadings(make({ ingredients: ['양고기분말'] }), make({ ingredients: ['닭고기분말'] }));
  assert.equal(label.ingredientsVisibility, 'complete');
  assert.deepEqual(label.uncertainIngredients, ['닭고기분말']);
  assert.equal(assess(label, { ...none, allergies: ['chicken'] }).status, 'gray');
  assert.equal(agreed, false);
});

test('확인용 판독이 없거나 수치가 다르면 확인된 값으로 쓰지 않는다', () => {
  assert.equal(assess(checkReadings(make(), null).label, none).status, 'gray');
  const { label, agreed } = checkReadings(make(), make({ nutrients: [fat(14)] }));
  assert.equal(find(label, 'fat').state, 'ambiguous');
  assert.equal(agreed, false);
  assert.equal(checkReadings(make(), make({ productName: null })).agreed, false);
  assert.equal(checkReadings(make(), make({ ingredients: [], ingredientsVisibility: 'not_visible' })).label.ingredientsVisibility, 'not_visible');
});

test('못 읽은 부분을 이름으로 알려 준다', () => {
  assert.deepEqual(missingParts(make()), []);
  assert.deepEqual(missingParts(make({ productName: null, ingredientsVisibility: 'partial', nutrients: [{ ...fat(4), evidence: '흐림' }] })), ['제품명', '원재료명 일부', '성분 수치(조지방)']);
  assert.deepEqual(missingParts(make({ ingredients: [], analysisVisibility: 'not_visible' })), ['원재료명', '등록성분량']);
});

test('원재료만 찍은 사진을 더하면 이름과 수치를 지키면서 채운다', () => {
  const first = make({ ingredients: ['고구마전분'], ingredientsVisibility: 'partial' });
  const second = make({ productName: null, analysisVisibility: 'not_visible', nutrients: [] });
  const compared = compareLabels(first, second);
  assert.deepEqual([compared.complete, compared.useful, compared.extras, compared.conflicts], [true, true, [], []]);
  assert.deepEqual(mergeLabels(first, second, plain), make());
  assert.equal(compareLabels(make(), second).useful, false);
});

test('둘 다 일부만 읽혔으면 보호자가 확인해야 끝까지 읽은 것이 된다', () => {
  const first = make({ ingredients: ['고구마전분', '감자전분'], ingredientsVisibility: 'partial', uncertainIngredients: ['마늘분말'] });
  const second = make({ ingredients: ['감자전분', '향료', '소금'], ingredientsVisibility: 'partial' });
  assert.deepEqual(compareLabels(first, second).extras, ['향료', '소금']);
  const merged = mergeLabels(first, second, { ...plain, dropped: ['소금'] });
  assert.deepEqual([merged.ingredients, merged.ingredientsVisibility, merged.uncertainIngredients], [['고구마전분', '감자전분', '향료'], 'partial', ['마늘분말']]);
  const confirmed = mergeLabels(first, second, { ...plain, ingredientsComplete: true });
  assert.deepEqual([confirmed.ingredientsVisibility, confirmed.uncertainIngredients], ['complete', undefined]);
});

test('앞 사진에만 있던 원재료를 말없이 버리지 않는다', () => {
  const first = make({ ingredients: ['고구마전분', '마늘분말'], ingredientsVisibility: 'partial' });
  assert.deepEqual(compareLabels(first, make()).extras, ['마늘분말']);
  assert.equal(assess(mergeLabels(first, make(), plain), none).status, 'red');
});

test('수치가 다르면 고른 값을 쓰고, 고르지 않으면 확인 필요로 둔다', () => {
  const second = make({ productName: '다른 간식', nutrients: [fat(14)] });
  const compared = compareLabels(make(), second);
  assert.deepEqual([compared.nameDiffers, compared.conflicts.map((c) => c.id)], [true, ['fat']]);
  assert.equal(find(mergeLabels(make(), second, { ...plain, nutrients: { fat: 'second' } }), 'fat').value, 14);
  assert.equal(find(mergeLabels(make(), second, { ...plain, nutrients: { fat: 'neither' } }), 'fat').state, 'ambiguous');
  assert.equal(mergeLabels(make(), second, { ...plain, name: 'second' }).productName, '다른 간식');
});

test('직접 입력에서 빈 항목과 원재료를 확인하면 못 읽은 부분이 없어진다', () => {
  const label = make({ ingredientsVisibility: 'partial', analysisVisibility: 'partial', uncertainIngredients: ['향료'] });
  const result = applyDraft(label, { ...toDraft(label), ingredientsComplete: true, analysisComplete: true });
  assert.ok(result.ok);
  assert.deepEqual(missingParts(result.label), []);
  assert.equal(result.label.uncertainIngredients, undefined);
  const untouched = applyDraft(label, toDraft(label));
  assert.deepEqual(untouched.ok && untouched.label, label);
});

test('확실하지 않은 표기는 공유 링크에도 남는다', async () => {
  const label = make({ uncertainIngredients: ['닭고기분말'] });
  assert.deepEqual((await decodeShare(await encodeShare({ label, profile: none, status: 'gray' })))?.label.uncertainIngredients, ['닭고기분말']);
});
