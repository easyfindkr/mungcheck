import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_PROFILE, parseSaved, toPetProfile, watchItems } from './saved-profile.ts';

test('저장한 반려견 정보를 그대로 읽는다', () => {
  const saved = { ...EMPTY_PROFILE, breed: { id: 'maltese', name: '말티즈' }, age: 12, conditions: ['kidney'], suspectedAllergies: ['egg'], avoidText: '연어, ', otherConditionText: '뇌전증', watch: { '피부 민감': true } };
  const parsed = parseSaved(JSON.stringify(saved));
  assert.deepEqual(parsed, saved);
  assert.deepEqual(toPetProfile(parsed).avoidIngredients, ['연어']);
});

test('저장된 내용이 깨졌으면 빈 정보로 시작한다', () => {
  for (const json of [null, '', '{', '[]', '"x"', '{"conditions":["없음"]}']) assert.deepEqual(parseSaved(json), EMPTY_PROFILE, String(json));
  assert.equal(parseSaved('{"age":99,"breed":{"id":1}}').age, null);
});

test('흔히 살피는 항목은 견종과 나이로 켜지고 보호자가 바꿀 수 있다', () => {
  const on = (watch: Record<string, boolean>, age: number | null) =>
    watchItems({ ...EMPTY_PROFILE, age, watch }, ['눈물/안구']).filter((i) => i.on).map((i) => i.name);
  assert.deepEqual(on({}, null), ['눈물/안구']);
  assert.deepEqual(on({ '눈물/안구': false, '피부 민감': true }, 12), ['심장/신장 노령 관리', '피부 민감']);
});
