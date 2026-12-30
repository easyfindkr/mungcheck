import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_PROFILE, isUnchecked, parseSaved, toPetProfile } from './saved-profile.ts';

test('저장한 반려견 정보를 그대로 읽는다', () => {
  const saved = { ...EMPTY_PROFILE, breed: { id: 'maltese', name: '말티즈' }, age: 12, conditions: ['kidney'], suspectedAllergies: ['egg'], avoidText: '연어, ', otherConditionText: '뇌전증', noneKnown: false, answers: { heart: 'unsure', joint: 'no' } };
  const parsed = parseSaved(JSON.stringify(saved));
  assert.deepEqual(parsed, saved);
  assert.deepEqual(toPetProfile(parsed).avoidIngredients, ['연어']);
});

test('저장된 내용이 깨졌으면 빈 정보로 시작한다', () => {
  for (const json of [null, '', '{', '[]', '"x"', '{"conditions":["없음"]}']) assert.deepEqual(parseSaved(json), EMPTY_PROFILE, String(json));
  assert.equal(parseSaved('{"age":99,"breed":{"id":1}}').age, null);
});

test('예전 형식으로 저장한 정보와 모르는 답도 읽는다', () => {
  const parsed = parseSaved(JSON.stringify({ breed: null, age: 3, conditions: ['heart'], allergies: [], watch: { 'x': true }, answers: { heart: 'yes', 없음: 'no', kidney: 'no' } }));
  assert.deepEqual(parsed, { ...EMPTY_PROFILE, age: 3, conditions: ['heart'], answers: { kidney: 'no' } });
});

test('알레르기와 질환을 하나도 알려 주지 않았을 때만 확인하지 않은 것으로 본다', () => {
  assert.equal(isUnchecked({ ...EMPTY_PROFILE, age: 11, avoidText: '연어', answers: { heart: 'no' } }), true);
  for (const known of [{ noneKnown: true }, { conditions: ['heart' as const] }, { allergies: ['egg' as const] }, { suspectedAllergies: ['egg' as const] }, { otherConditionText: '치주염' }]) {
    assert.equal(isUnchecked({ ...EMPTY_PROFILE, ...known }), false);
  }
  assert.equal(isUnchecked({ ...EMPTY_PROFILE, otherConditionText: ' , ' }), true);
});
