import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withRetry } from './retry.ts';

const failure = (status?: number) => Object.assign(new Error('fail'), { status });

async function run(failures: Error[]) {
  const waits: number[] = [];
  let calls = 0;
  const result = await withRetry(
    async () => {
      const error = failures[calls++];
      if (error) throw error;
      return 'ok';
    },
    async (ms) => void waits.push(ms)
  ).catch((error) => error);
  return { result, calls, waits };
}

test('일시적 오류는 간격을 늘려 다시 시도한다', async () => {
  const { result, calls, waits } = await run([failure(503), failure(429)]);
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.ok(waits[0] >= 1000 && waits[0] <= 1250 && waits[1] >= 2000 && waits[1] <= 2500);
});

test('계속 실패하면 네 번째 요청에서 멈춘다', async () => {
  const errors = Array.from({ length: 9 }, () => failure(503));
  const { result, calls } = await run(errors);
  assert.equal(calls, 4);
  assert.equal(result.status, 503);
});

test('다시 해도 소용없는 오류는 바로 멈춘다', async () => {
  for (const status of [400, 403, undefined]) assert.equal((await run([failure(status)])).calls, 1);
});
