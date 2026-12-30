import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES } from './assessment-rules.ts';
import { formatNutrient, parseLabel, type Label } from './label.ts';
import { parseProfile, type PetProfile } from './profile.ts';
import { assess } from './rule-engine.ts';
import { SAMPLES } from './samples.ts';

const profile = (p: Partial<PetProfile> = {}): PetProfile => ({ conditions: [], otherConditions: [], allergies: [], suspectedAllergies: [], avoidIngredients: [], ...p });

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
    const result = assess(label(['고구마', name]), profile({ conditions: ['heart'], avoidIngredients: ['고구마'] }));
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

test('양파, 마늘, 마카다미아는 급여 주의이고 대파와 부추는 확인 필요다', () => {
  for (const name of ['양파', '양파분말', '건조 양파', '어니언 파우더', '마늘', '마늘추출물', '흑마늘', '갈릭파우더', 'Garlic powder', 'dried onions', '마카다미아', 'macadamia nuts']) {
    const { status, findings } = assess(label(['고구마', name]), profile());
    assert.deepEqual([status, findings.length], ['red', 1], name);
  }
  for (const name of ['대파', '쪽파', '부추분말', 'chives']) assert.equal(assess(label([name]), profile()).status, 'gray', name);
  for (const name of ['양파 무첨가', '마늘 불포함']) assert.equal(assess(label([name]), profile()).status, 'green', name);
});

test('원재료명을 다 읽지 못하면 주의사항 없음이 될 수 없다', () => {
  assert.equal(assess(label(['고구마'], { ingredientsVisibility: 'partial' }), profile()).status, 'gray');
  assert.equal(assess(label([]), profile()).status, 'gray');
  assert.equal(assess(label(['닭고기'], { ingredientsVisibility: 'partial' }), profile({ allergies: ['chicken'] })).status, 'red');
});

const declared = (id: string, value: number, unit: string, qualifier: string) => ({ id, state: 'declared', value, unit, qualifier, evidence: `${value}` });
const check = (condition: 'kidney' | 'heart' | 'pancreatitis', ruleId: string, nutrients: unknown[]) => {
  const result = assess(label(['고구마'], { nutrients }), profile({ conditions: [condition] }));
  return { overall: result.status, finding: result.findings.find((f) => f.ruleId === ruleId)! };
};

test('인과 나트륨은 열량이 있고 공개 기준에 닿거나 넘을 때만 주의다', () => {
  const kcal = declared('calories', 300, 'kcal/100g', 'unknown');
  const cases: [unknown[], string][] = [
    [[declared('phosphorus', 0.45, '%', 'min'), kcal], 'amber'], // 150mg/100kcal
    [[declared('phosphorus', 0.44, '%', 'min'), kcal], 'gray'],
    [[declared('phosphorus', 4500, 'mg/kg', 'min'), declared('calories', 3000, 'kcal/kg', 'exact')], 'amber'],
    [[declared('phosphorus', 5, '%', 'min')], 'gray'], // 열량 없음
    [[declared('phosphorus', 5, '%', 'min'), declared('calories', 10, 'kcal/개', 'exact')], 'gray'],
    [[declared('phosphorus', 5, '%', 'min'), declared('calories', 300, 'kcal/100g', 'min')], 'gray'],
    [[declared('phosphorus', 5, '%', 'max'), kcal], 'gray'], // 최대치는 초과 근거가 아님
    [[declared('phosphorus', 5, 'g', 'min'), kcal], 'gray'],
  ];
  for (const [nutrients, expected] of cases) {
    assert.equal(check('kidney', 'kidney-phosphorus', nutrients).finding.status, expected, JSON.stringify(nutrients));
  }
  assert.equal(check('heart', 'heart-sodium', [declared('sodium', 0.3, '%', 'min'), kcal]).finding.status, 'amber');
  assert.equal(check('heart', 'heart-sodium', [declared('sodium', 0.29, '%', 'min'), kcal]).finding.status, 'gray');
});

test('췌장염 지방은 수분을 뺀 값이 15%를 넘을 때만 주의다', () => {
  const fat = (value: number, qualifier: string, water?: number) =>
    check('pancreatitis', 'pancreatitis-fat', [declared('fat', value, '%', qualifier), ...(water === undefined ? [] : [declared('moisture', water, '%', 'max')])]);
  assert.equal(fat(12, 'min', 20).finding.status, 'gray'); // 정확히 15%
  assert.equal(fat(12.1, 'min', 20).finding.status, 'amber');
  assert.equal(fat(30, 'min').finding.status, 'gray');
  assert.equal(fat(30, 'max', 20).finding.status, 'gray');
  assert.equal(fat(30, 'min', 100).finding.status, 'gray');
  const over = fat(24, 'min', 18);
  assert.match(over.finding.detail, /약 29\.3%/);
  assert.match(over.finding.more ?? '', /Purina.*MSD/);
  assert.equal(over.finding.reference?.name, 'Purina Institute');
});

test('기준 초과는 다른 항목이 미표기여도 주의로 보이고, 유해 원료보다는 뒤다', () => {
  const nutrients = [declared('phosphorus', 1, '%', 'min'), declared('calories', 300, 'kcal/100g', 'exact')];
  assert.equal(check('kidney', 'kidney-phosphorus', nutrients).overall, 'amber');
  assert.equal(assess(label(['자일리톨'], { nutrients }), profile({ conditions: ['kidney'] })).status, 'red');
});

test('수치가 아무리 낮아도 질환이 있으면 주의사항 없음이 되지 않는다', () => {
  const nutrients = [
    ...['fat', 'sodium', 'phosphorus'].map((id) => declared(id, 0.01, '%', 'min')),
    declared('moisture', 10, '%', 'max'),
    declared('calories', 300, 'kcal/100g', 'exact'),
  ];
  for (const id of ['kidney', 'heart', 'pancreatitis'] as const) {
    assert.equal(assess(label(['고구마'], { nutrients }), profile({ conditions: [id] })).status, 'gray', id);
  }
});

test('수치 규칙은 주의까지만 내리고 출처가 있다', () => {
  for (const { check: c, status } of RULES) {
    if (c.kind !== 'nutrient_limit') continue;
    assert.equal(status, 'amber');
    assert.match(c.limit.reference.url, /^https:/);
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

test('의심되는 알레르기 원료는 주의, 확인된 알레르기 원료는 급여 주의다', () => {
  const jerky = SAMPLES[0].label;
  const suspected = assess(jerky, profile({ suspectedAllergies: ['chicken'] }));
  assert.equal(suspected.status, 'amber');
  assert.match(suspected.findings[0].detail, /의심/);
  assert.equal(assess(jerky, profile({ allergies: ['chicken'], suspectedAllergies: ['gluten'] })).status, 'red');
  assert.equal(assess(label(['육분']), profile({ suspectedAllergies: ['chicken'] })).status, 'gray');
  assert.equal(assess(label(['고구마']), profile({ suspectedAllergies: ['chicken'] })).status, 'green');
  assert.deepEqual(parseProfile({ allergies: ['egg'], suspectedAllergies: ['egg', 'beef'] })?.suspectedAllergies, ['beef']);
  assert.equal(parseProfile({ suspectedAllergies: ['모름'] }), null);
});

test('너무 길어 잘린 원재료가 있으면 끝까지 확인한 것으로 보지 않는다', () => {
  assert.equal(assess(label([`${'고구마 '.repeat(40)}자일리톨`]), profile()).status, 'gray');
});

test('판정 기준이 없는 질환은 주의사항 없음이 될 수 없고, 다른 경고를 가리지 않는다', () => {
  const plain = label(['고구마']);
  assert.equal(assess(plain, profile()).status, 'green');
  for (const p of [profile({ conditions: ['diabetes'] }), profile({ otherConditions: ['뇌전증'] })]) {
    const result = assess(plain, p);
    assert.equal(result.status, 'gray');
    assert.match(result.findings[0].title, /판정 기준이 없는 질환: (당뇨|뇌전증)/);
    assert.equal(assess(label(['자일리톨']), p).status, 'red');
  }
  assert.ok(!assess(plain, profile({ conditions: ['kidney', 'heart', 'pancreatitis'] })).findings.some((f) => f.ruleId === 'condition-without-rule'));
  assert.deepEqual(parseProfile({ conditions: [] })?.otherConditions, []);
});

test('확인 필요의 설명은 무엇이 왜 부족한지 알린다', () => {
  const run = (nutrients: unknown[], p: Partial<PetProfile>, ingredients = ['고구마'], extra = {}) => assess(label(ingredients, { nutrients, ...extra }), profile(p));
  const title = (a: ReturnType<typeof run>, id: string) => a.findings.find((f) => f.ruleId === id)?.title;

  const kidney = run([declared('phosphorus', 0.01, '%', 'min')], { conditions: ['kidney'] });
  assert.equal(kidney.summary, '신장질환에 중요한 정보가 포장에 없어요. 제조사나 수의사에게 확인해 주세요.');
  assert.equal(title(kidney, 'kidney-phosphorus'), '인: 정확한 양을 알 수 없어요');
  assert.match(kidney.findings[0].detail, /0\.01% 이상이라고만 .*열량이 적혀 있지 않아/);
  assert.match(kidney.findings[0].more ?? '', /150mg/);
  assert.equal(title(kidney, 'kidney-sodium'), '나트륨: 포장에 적혀 있지 않아요');

  const kcal = declared('calories', 300, 'kcal/100g', 'exact');
  const vague = run([declared('phosphorus', 0.1, '%', 'exact'), declared('sodium', 0.1, '%', 'max'), kcal], { conditions: ['kidney'] });
  assert.match(vague.summary ?? '', /적힌 정보만으로는 신장질환/);
  assert.match(vague.findings.map((f) => f.detail).join(), /기준을 넘지 않지만.*0\.1% 이하라고만/);

  const blurry = run([], { conditions: ['heart'] }, ['고구마'], { analysisVisibility: 'partial' });
  assert.equal(title(blurry, 'heart-sodium'), '나트륨: 사진에서 읽지 못했어요');
  assert.match(blurry.summary ?? '', /읽지 못한 부분/);

  assert.match(run([], {}, ['고구마'], { ingredientsVisibility: 'partial' }).summary ?? '', /읽지 못한 부분/);
  assert.match(run([], {}, ['대파']).summary ?? '', /해로울 수 있다고/);
  assert.match(run([], { conditions: ['diabetes'] }).summary ?? '', /기준이 아직 없어요/);
  assert.match(run([], { allergies: ['chicken'] }, ['육분']).summary ?? '', /원재료 이름만으로는/);
  assert.equal(run([], { allergies: ['chicken'] }, ['닭고기']).summary, undefined);
});
