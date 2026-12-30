import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AllModelsFailed, classify, tryModels } from './ai-failure.ts';

const http = (status: number, quotaId?: string) =>
  Object.assign(new Error('fail'), { status, errorDetails: quotaId ? [{ '@type': 'QuotaFailure', violations: [{ quotaId }] }, { retryDelay: '1s' }] : undefined });
const DAY = 'GenerateRequestsPerDayPerProjectPerModel-FreeTier';
const MINUTE = 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier';

async function run(models: string[], script: Record<string, Error[]>, clock: () => number = () => 0) {
  const calls: string[] = [];
  const left = copy(script);
  const outcome = await tryModels(models, async (model) => {
    calls.push(model);
    const error = left[model]?.shift();
    if (error) throw error;
    return 'ok';
  }, { wait: async () => {}, now: clock }).catch((error) => error);
  return { calls, outcome };
}
// Error는 structuredClone에서 status를 잃으므로 배열만 복사한다.
const copy = (script: Record<string, Error[]>) => Object.fromEntries(Object.entries(script).map(([k, v]) => [k, [...v]]));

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

test('다시 해도 소용없는 오류와 형식 오류는 바로 멈춘다', async () => {
  assert.deepEqual((await run(['a', 'b'], { a: [http(400)] })).calls, ['a']);
  const broken = new SyntaxError('bad json');
  const { calls, outcome } = await run(['a', 'b'], { a: [broken] });
  assert.deepEqual([calls, outcome], [['a'], broken]);
});

test('오래 걸렸으면 더 시도하지 않는다', async () => {
  let t = 0;
  const { calls, outcome } = await run(['a', 'b'], { a: [new DOMException('aborted', 'AbortError') as unknown as Error] }, () => (t += 30_000));
  assert.deepEqual([calls, outcome.kind], [['a'], 'timeout']);
});
