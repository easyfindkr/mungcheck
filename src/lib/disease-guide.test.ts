import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diseaseGuide } from './disease-guide.ts';

const ids = (breed: string | null, age: number | null) => diseaseGuide(breed, age)?.questions.map((q) => q.id);

test('나이만 알면 나이대별 많은 질환을 순위와 함께 묻는다', () => {
  const guide = diseaseGuide(null, 11)!;
  assert.deepEqual(guide.questions.map((q) => [q.id, q.reasons]), [
    ['heart', ['11세 이상에 많은 질환 1위']],
    ['kidney', ['11세 이상에 많은 질환 5위']],
    ['pancreatitis', ['11세 이상에 많은 질환 7위']],
    ['urolithiasis', ['11세 이상에 많은 질환 4위']],
    ['joint', ['11세 이상에 많은 질환 9위']],
  ]);
  assert.deepEqual(guide.others, ['외이염', '전신 고혈압', '백내장', '피부염']);
  assert.deepEqual(guide.sources.map((s) => s.name), ['농림축산식품부·농촌진흥청(2026)']);
  assert.deepEqual(ids(null, 10), ['heart', 'urolithiasis', 'joint']);
});

test('견종과 나이를 모두 알면 두 자료를 합치고 출처를 둘 다 보여 준다', () => {
  const guide = diseaseGuide('yorkshire_terrier', 11)!;
  assert.deepEqual(guide.questions.map((q) => q.id), ['heart', 'kidney', 'pancreatitis', 'urolithiasis', 'diabetes', 'cushing', 'joint']);
  assert.deepEqual(guide.questions[0], { id: 'heart', diseases: ['이첨판폐쇄부전', '심장부전'], reasons: ['11세 이상에 많은 질환 1위', '8~12세 요크셔테리어의 주의할 질환'] });
  assert.deepEqual(guide.sources.map((s) => s.name), ['농림축산식품부·농촌진흥청(2026)', '손해보험협회']);
});

test('나이 구간의 경계를 지킨다', () => {
  assert.equal(ids('maltese', 7)!.includes('heart'), true); // 6~10세 순위의 이첨판폐쇄부전
  const heart = (age: number) => diseaseGuide('maltese', age)!.questions.find((q) => q.id === 'heart')!.reasons;
  assert.deepEqual(heart(8), ['6~10세에 많은 질환 8위']);
  assert.deepEqual(heart(12), ['11세 이상에 많은 질환 1위', '12세 이상 말티즈의 주의할 질환']);
  assert.deepEqual(ids('maltese', 1), ['urolithiasis', 'joint']);
});

test('자료가 없는 견종은 나이만, 나이를 모르면 견종만 쓴다', () => {
  assert.deepEqual(diseaseGuide('maltipoo', 11), diseaseGuide(null, 11));
  assert.deepEqual(diseaseGuide('poodle_toy', 9), diseaseGuide('poodle', 9));
  assert.deepEqual(diseaseGuide('japanese_spitz', null)!.questions.map((q) => q.reasons), [['스피츠의 주의할 질환'], ['스피츠의 주의할 질환']]);
  assert.equal(diseaseGuide('jindo', 3)!.foodAllergy, true);
  assert.equal(diseaseGuide(null, null), null);
  assert.equal(diseaseGuide('constructor', null), null);
});
