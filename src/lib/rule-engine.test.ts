import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES } from './assessment-rules.ts';
import { formatNutrient, parseLabel, type Label } from './label.ts';
import { parseProfile, type PetProfile } from './profile.ts';
import { assess } from './rule-engine.ts';
import { SAMPLES } from './samples.ts';

const profile = (p: Partial<PetProfile> = {}): PetProfile => ({ conditions: [], allergies: [], avoidIngredients: [], ...p });

function label(ingredients: string[], extra: Record<string, unknown> = {}): Label {
  const parsed = parseLabel({
    productName: '시험',
    ingredientsVisibility: 'complete',
    analysisVisibility: 'complete',
    ingredients,
    nutrients: [],
    ...extra,
  });
  assert.ok(parsed);
  return parsed;
}

const nutrient = (id: string, value: number, evidence: string) => ({ id, state: 'declared', value, unit: '%', qualifier: 'min', evidence });

test('같은 제품도 반려견에 따라 결과가 다르다', () => {
  const jerky = SAMPLES[0].label;
  assert.equal(assess(jerky, profile()).status, 'green');
  assert.equal(assess(jerky, profile({ conditions: ['kidney'] })).status, 'gray');
  assert.equal(assess(jerky, profile({ allergies: ['chicken'] })).status, 'red');
  assert.equal(assess(jerky, profile({ avoidIngredients: ['글리세린'] })).status, 'amber');
});

test('샘플은 검증을 거쳐도 값이 그대로다', () => {
  for (const { label: sample } of SAMPLES) {
    const parsed = parseLabel(sample);
    for (const n of sample.nutrients) assert.deepEqual(parsed?.nutrients.find((p) => p.id === n.id), n);
  }
});

test('자일리톨은 모든 반려견에게 급여 주의이고 가장 먼저 나온다', () => {
  for (const name of ['자일리톨', '자일 리톨', 'Xylitol', 'Birch Sugar', '감미료(자일리톨)', '설탕 무첨가 자일리톨']) {
    const result = assess(label(['고구마', name]), profile({ conditions: ['kidney'], avoidIngredients: ['고구마'] }));
    assert.equal(result.status, 'red', name);
    assert.equal(result.findings[0].ruleId, 'toxic-xylitol');
    assert.deepEqual(result.findings.map((f) => f.status), ['red', 'gray', 'amber']);
  }
});

test('이름만 비슷한 원료는 걸리지 않는다', () => {
  const all = profile({ allergies: ['chicken', 'beef', 'gluten', 'egg'] });
  for (const name of ['포도당', '포도씨유', '자일리톨 무첨가', '글루텐 프리', '옥수수 글루텐', '소금', '돼지육분', '돼지 부산물', '밀크씨슬', '코코넛', 'goat milk', 'dry eggplant', 'buckwheat']) {
    assert.equal(assess(label([name]), all).status, 'green', name);
  }
});

test('한 줄에 여러 원료가 붙어 있어도 알레르기 원료를 찾는다', () => {
  for (const name of ['돼지고기,닭고기', '연어닭고기분말', '글루텐프리 밀가루와 닭']) {
    assert.equal(assess(label([name]), profile({ allergies: ['chicken'] })).status, 'red', name);
  }
  assert.equal(assess(label(['밀']), profile({ allergies: ['gluten'] })).status, 'red');
});

test('출처가 불분명한 동물성 원료는 확인 필요다', () => {
  for (const name of ['육분', '가금 부산물', '동물성 유지', 'poultry meal']) {
    assert.equal(assess(label([name]), profile({ allergies: ['chicken'] })).status, 'gray', name);
    assert.equal(assess(label([name]), profile()).status, 'green', name);
  }
});

test('급여 주의 목록에 없는 유해 가능 원료를 주의사항 없음으로 두지 않는다', () => {
  for (const name of ['양파분말', '마늘', '마카다미아']) assert.equal(assess(label([name]), profile()).status, 'gray', name);
});

test('원재료명을 다 읽지 못하면 주의사항 없음이 될 수 없다', () => {
  assert.equal(assess(label(['고구마'], { ingredientsVisibility: 'partial' }), profile()).status, 'gray');
  assert.equal(assess(label([]), profile()).status, 'gray');
  assert.equal(assess(label(['닭고기'], { ingredientsVisibility: 'partial' }), profile({ allergies: ['chicken'] })).status, 'red');
});

test('질환 관련 수치가 있어도 검수된 기준이 없으면 확인 필요다', () => {
  const low = label(['고구마'], { nutrients: [nutrient('fat', 0.1, '조지방 0.1% 이상')] });
  const result = assess(low, profile({ conditions: ['pancreatitis'] }));
  assert.equal(result.status, 'gray');
  assert.match(result.findings[0].title, /0\.1% 이상/);
});

test('검수 전에는 수치 기준 규칙이 없다', () => {
  for (const rule of RULES) {
    assert.ok(['ingredient', 'nutrient_needed'].includes(rule.check.kind));
    if (rule.check.kind === 'nutrient_needed') assert.equal(rule.status, 'gray');
  }
});

test('미표기를 0으로 바꾸지 않고, 근거 없는 수치는 버린다', () => {
  const parsed = label(['고구마'], {
    nutrients: [nutrient('fat', 12, '조지방 12% 이상'), nutrient('sodium', 0.3, '나트륨'), nutrient('protein', 120, '조단백 120%'), nutrient('ash', 0, '조회분 0%')],
  });
  const shown = Object.fromEntries(parsed.nutrients.map((n) => [n.id, formatNutrient(n)]));
  assert.equal(shown.fat, '12% 이상');
  assert.equal(shown.sodium, '값 확인 필요');
  assert.equal(shown.protein, '값 확인 필요');
  assert.equal(shown.ash, '0% 이상');
  assert.equal(shown.phosphorus, '미표기');
  assert.equal(formatNutrient(label(['고구마'], { analysisVisibility: 'partial' }).nutrients[0]), '판독 불가');
});

test('형식이 틀린 입력은 받지 않는다', () => {
  for (const raw of [null, [], 'x', {}, { ingredients: [] }]) assert.equal(parseLabel(raw), null);
  assert.equal(parseProfile(null), null);
  assert.equal(parseProfile({ conditions: ['없는 질환'] }), null);
  assert.equal(parseProfile({ allergies: ['toString'] }), null);
});
