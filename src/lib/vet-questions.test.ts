import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLabel } from './label.ts';
import { parseProfile } from './profile.ts';
import { assess } from './rule-engine.ts';
import { vetQuestions } from './vet-questions.ts';

const ask = (profile: object, ingredients = ['고구마']) =>
  vetQuestions(assess(parseLabel({ ingredients, ingredientsVisibility: 'complete', analysisVisibility: 'complete', nutrients: [] })!, parseProfile(profile)!));

test('등록한 질환과 살핀 성분에 맞는 질문을 만든다', () => {
  assert.deepEqual(ask({ conditions: ['kidney'] }), ['이 제품의 인과 나트륨 양이 신장질환에 괜찮은가요?', '먹여도 된다면 하루에 얼마나 줄 수 있나요?']);
  const mixed = ask({ conditions: ['pancreatitis', 'diabetes'], otherConditions: ['백내장'] }).join('\n');
  assert.match(mixed, /지방 양이 췌장염에/);
  assert.match(mixed, /당뇨에 괜찮은가요\? 성분표에서/);
  assert.match(mixed, /백내장에/);
});

test('급여 주의인 제품은 먹여도 되는지 묻지 않는다', () => {
  const questions = ask({ conditions: ['kidney'] }, ['마늘']).join('\n');
  assert.match(questions, /이미 먹었다면/);
  assert.doesNotMatch(questions, /괜찮은가요|먹여도/);
});

test('질환이 없으면 질문을 만들지 않는다', () => {
  assert.deepEqual(ask({ allergies: ['chicken'] }, ['닭고기']), []);
});
