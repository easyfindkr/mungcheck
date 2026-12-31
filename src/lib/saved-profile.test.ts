import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFavorites } from './favorites.ts';
import { comparedIngredients, EMPTY_PROFILE, isUnchecked, parseSaved, toPetProfile } from './saved-profile.ts';
import { themeOf } from './theme.ts';

test('저장한 반려견 정보를 그대로 읽는다', () => {
  const saved = { ...EMPTY_PROFILE, breed: { id: 'maltese', name: '말티즈' }, age: 12, gender: 'female', conditions: ['kidney'], suspectedAllergies: ['egg'], avoidText: '연어, ', otherConditionText: '뇌전증', noneKnown: false, answers: { heart: 'unsure', joint: 'no' } };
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

test('성별은 저장하지만 판정에 보내지 않고, 모르는 값은 버린다', () => {
  assert.equal(parseSaved('{"conditions":[],"allergies":[],"gender":"toString"}').gender, null);
  // 잠시 있었던 "선택 안함"은 모름으로 읽는다.
  assert.equal(parseSaved('{"conditions":[],"allergies":[],"gender":"skip"}').gender, null);
  assert.equal('gender' in toPetProfile({ ...EMPTY_PROFILE, gender: 'female' }), false);
});

test('여성만 분홍이고 나머지는 기본 색이다', () => {
  assert.deepEqual([null, 'male', 'female'].map((g) => themeOf(g as never)), ['teal', 'teal', 'pink']);
});

test('추천 제품의 비교 기준에 등록한 원료를 적는다', () => {
  assert.equal(comparedIngredients({ ...EMPTY_PROFILE, allergies: ['gluten'], suspectedAllergies: ['chicken'], avoidText: '연어' }), '글루텐 원료, 닭고기, 연어');
  assert.equal(comparedIngredients(EMPTY_PROFILE), '위험 원료');
});

test('즐겨찾기가 깨졌으면 빈 목록으로 시작한다', () => {
  assert.deepEqual(parseFavorites('["가",1]'), ['가']);
  for (const json of [null, '{', '{}']) assert.deepEqual(parseFavorites(json), []);
});
