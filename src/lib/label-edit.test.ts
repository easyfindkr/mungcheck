import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLabel, type Label, type NutrientId } from './label.ts';
import { applyDraft, splitIngredients, toDraft, type LabelDraft } from './label-edit.ts';
import { describeConversion } from './nutrient-conversion.ts';
import { assess } from './rule-engine.ts';
import { SAMPLES } from './samples.ts';

const jerky = parseLabel(SAMPLES[0].label)!;
const none = { conditions: [], otherConditions: [], allergies: [], suspectedAllergies: [], avoidIngredients: [] };

function edit(label: Label, change: Partial<Omit<LabelDraft, 'nutrients'>> & { nutrients?: Partial<LabelDraft['nutrients']> }) {
  const draft = toDraft(label);
  const result = applyDraft(label, { ...draft, ...change, nutrients: { ...draft.nutrients, ...change.nutrients } });
  assert.ok(result.ok, JSON.stringify(result));
  return result.label;
}
const find = (label: Label, id: NutrientId) => label.nutrients.find((n) => n.id === id)!;

test('아무것도 고치지 않으면 읽은 값이 그대로다', () => {
  assert.deepEqual(edit(jerky, {}), jerky);
  const odd = parseLabel({ ...jerky, ingredients: ['닭고기(국산, 호주산)', '정제수, 소금'] })!;
  assert.deepEqual(edit(odd, {}).ingredients, odd.ingredients);
});

test('고친 값은 읽은 단위와 이상, 이하를 이어받고 판정에 쓰인다', () => {
  const next = edit(jerky, { nutrients: { fat: '4', phosphorus: '1.2', calories: '3,500' } });
  assert.deepEqual([find(next, 'fat').value, find(next, 'fat').qualifier], [4, 'min']);
  assert.equal(find(next, 'phosphorus').state, 'declared');
  assert.equal(find(next, 'calories').value, 3500);
  const ok = edit(jerky, { nutrients: { phosphorus: '1.2', calories: '350' } });
  assert.equal(assess(ok, { ...none, conditions: ['kidney'] }).status, 'amber');
  assert.equal(describeConversion(ok, 'phosphorus'), '100kcal당 약 343mg');
  assert.equal(describeConversion(jerky, 'sodium'), '계산 불가');
  assert.equal(describeConversion(jerky, 'phosphorus'), null);
});

test('비우면 0이 아니라 미표기가 된다', () => {
  const next = edit(jerky, { nutrients: { fat: '' } });
  assert.deepEqual([find(next, 'fat').state, find(next, 'fat').value], ['not_declared', null]);
});

test('숫자가 아니거나 100%를 넘으면 저장하지 않는다', () => {
  for (const fat of ['많음', '-1', '101', '1e3', '1.2.3']) {
    const draft = toDraft(jerky);
    assert.deepEqual(applyDraft(jerky, { ...draft, nutrients: { ...draft.nutrients, fat } }), { ok: false, invalid: ['fat'] }, fat);
  }
});

test('읽지 못한 원재료는 끝까지 적었다고 확인해야 주의사항 없음이 될 수 있다', () => {
  const unread = parseLabel({ ...jerky, ingredients: [], ingredientsVisibility: 'not_visible' })!;
  assert.equal(assess(edit(unread, { ingredients: '고구마, 대구살' }), none).status, 'gray');
  assert.equal(assess(edit(unread, { ingredients: '고구마, 대구살', ingredientsComplete: true }), none).status, 'green');
  assert.equal(assess(edit(unread, { ingredientsComplete: true }), none).status, 'gray');
  assert.equal(assess(edit(jerky, { ingredientsComplete: false }), none).status, 'gray');
});

test('원재료는 괄호 밖의 쉼표에서만 나눈다', () => {
  assert.deepEqual(splitIngredients('닭고기(국산, 호주산), 소금\n자일리톨'), ['닭고기(국산, 호주산)', '소금', '자일리톨']);
  assert.deepEqual(splitIngredients('닭고기(국산, 소금, 밀'), ['닭고기(국산', '소금', '밀']);
  assert.deepEqual(splitIngredients('고구마), 소금'), ['고구마)', '소금']);
});
