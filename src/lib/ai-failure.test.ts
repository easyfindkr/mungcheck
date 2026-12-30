import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AllModelsFailed, classify, tryModels } from './ai-failure.ts';

const http = (status: number, quotaId?: string) =>
  Object.assign(new Error('fail'), { status, errorDetails: quotaId ? [{ '@type': 'QuotaFailure', violations: [{ quotaId }] }, { retryDelay: '1s' }] : undefined });
const DAY = 'GenerateRequestsPerDayPerProjectPerModel-FreeTier';
const MINUTE = 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier';

async function run(models: string[], script: Record<string, (Error | 'hang')[]>, deadlineMs = 500) {
  const calls: string[] = [];
  const cancelled: string[] = [];
  const left = copy(script);
  const outcome = await tryModels(models, async (model, signal) => {
    calls.push(model);
    const error = left[model]?.shift();
    if (error === 'hang') await new Promise((_, reject) => signal.addEventListener('abort', () => { cancelled.push(model); reject(signal.reason); }));
    if (error) throw error;
    return 'ok';
  }, { hedgeMs: 30, retryMs: 5, deadlineMs }).catch((error) => error);
  return { calls, cancelled, outcome };
}
// Error는 structuredClone에서 status를 잃으므로 배열만 복사한다.
const copy = <T>(script: Record<string, T[]>) => Object.fromEntries(Object.entries(script).map(([k, v]) => [k, [...v]]));

test('Groq의 한도 오류는 문구로 하루 한도와 분당 한도를 구분한다', () => {
  const groq = (unit: string) => Object.assign(new Error(`Rate limit reached for model on ${unit}: Limit 100`), { status: 429 });
  assert.equal(classify(groq('requests per day (RPD)')).kind, 'daily');
  assert.equal(classify(groq('tokens per minute (TPM)')).kind, 'rate');
});

test('혼잡, 분당 한도, 하루 한도를 구분한다', () => {
  assert.equal(classify(http(503)).kind, 'busy');
  assert.equal(classify(http(429, MINUTE)).kind, 'rate');
  assert.equal(classify(http(429, DAY)).kind, 'daily');
  assert.equal(classify(http(429)).kind, 'rate');
  assert.equal(classify(Object.assign(new Error('Request aborted when fetching'), {})).kind, 'timeout');
  assert.equal(classify(http(403)).kind, 'other');
});

test('붐비면 기다리지 않고 다음 모델로 넘어간다', async () => {
  const { calls, outcome } = await run(['a', 'b'], { a: [http(503)] });
  assert.deepEqual(calls, ['a', 'b']);
  assert.equal(outcome.model, 'b');
});

test('한도가 찬 모델은 다시 부르지 않고, 붐비는 모델만 한 번 더 부른다', async () => {
  const { calls, outcome } = await run(['a', 'b', 'c'], { a: [http(429, DAY)], b: [http(503), http(503)], c: [http(404)] });
  assert.deepEqual(calls, ['a', 'b', 'c', 'b']);
  assert.ok(outcome instanceof AllModelsFailed);
  assert.deepEqual([outcome.kind, outcome.code], ['busy', '429D, 503, 404']);
});

test('모두 하루 한도이면 하루 한도로 알린다', async () => {
  const { calls, outcome } = await run(['a', 'b'], { a: [http(429, DAY)], b: [http(429, DAY)] });
  assert.deepEqual([calls.length, outcome.kind, outcome.code], [2, 'daily', '429D']);
});

test('키 오류와 깨진 응답은 같은 모델을 다시 부르지 않고 다음 모델로 넘어간다', async () => {
  for (const error of [http(401), new SyntaxError('bad json')]) {
    const { calls, outcome } = await run(['a', 'b'], { a: [error] });
    assert.deepEqual([calls, outcome.model], [['a', 'b'], 'b']);
  }
  const { calls, outcome } = await run(['a'], { a: [new SyntaxError('bad json')] });
  assert.deepEqual([calls, outcome.kind, outcome.code, outcome.attempts[0].detail], [['a'], 'other', 'X', 'bad json']);
});

test('첫 모델이 붐비고 다음 모델이 늦어도 세 번째 모델의 답을 쓴다', async () => {
  const { calls, cancelled, outcome } = await run(['a', 'b', 'c'], { a: [http(503)], b: ['hang'] });
  assert.deepEqual([calls, outcome.model, cancelled], [['a', 'b', 'c'], 'c', ['b']]);
});

test('모두 늦으면 정한 시간에 멈추고 남은 요청을 취소한다', async () => {
  const { calls, cancelled, outcome } = await run(['a', 'b'], { a: ['hang'], b: ['hang'] }, 100);
  assert.deepEqual([calls, cancelled, outcome.kind, outcome.code], [['a', 'b'], ['a', 'b'], 'timeout', 'T']);
});

test('한 모델의 응답이 깨져도 이미 부른 모델의 답을 기다린다', async () => {
  const outcome = await tryModels(['a', 'b'], async (model) => {
    if (model === 'b') throw new SyntaxError('bad json');
    await new Promise((resolve) => setTimeout(resolve, 60));
    return 'ok';
  }, { hedgeMs: 10 });
  assert.equal(outcome.model, 'a');
});
