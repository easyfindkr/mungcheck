import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_PROFILE, parseSaved, toPetProfile } from './saved-profile.ts';

test('저장한 반려견 정보를 그대로 읽는다', () => {
  const saved = { ...EMPTY_PROFILE, breed: { id: 'maltese', name: '말티즈' }, age: 12, conditions: ['kidney'], suspectedAllergies: ['egg'], avoidText: '연어, ' };
  const parsed = parseSaved(JSON.stringify(saved));
  assert.deepEqual(parsed, saved);
  assert.deepEqual(toPetProfile(parsed).avoidIngredients, ['연어']);
});

test('저장된 내용이 깨졌으면 빈 정보로 시작한다', () => {
  for (const json of [null, '', '{', '[]', '"x"', '{"conditions":["없음"]}']) assert.deepEqual(parseSaved(json), EMPTY_PROFILE, String(json));
  assert.equal(parseSaved('{"age":99,"breed":{"id":1}}').age, null);
});
