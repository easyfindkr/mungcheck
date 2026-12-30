import assert from 'node:assert/strict';
import { test } from 'node:test';
import { returnScan, takeScan } from './scan-limit.ts';
import { DAILY_SCANS } from './scan-limit-values.ts';

const config = { url: 'https://db.example', key: 'anon', secret: 'secret' };
const guest = { authorization: null, guestId: 'g1', address: '1.2.3.4' };

function server({ user = null as object | null, blocked = null as string | null, status = 200 } = {}) {
  const calls: { url: string; body: { p_keys: string[]; p_limits: number[] } }[] = [];
  const request = (async (url: string, init?: RequestInit) => {
    if (url.endsWith('/auth/v1/user')) return user ? Response.json(user) : Response.json({}, { status: 401 });
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return Response.json(blocked, { status });
  }) as typeof fetch;
  return { calls, request };
}

test('로그인하지 않으면 쿠키와 주소로, 로그인하면 계정으로만 센다', async () => {
  const a = server();
  const ticket = await takeScan(guest, config, a.request);
  assert.equal(ticket.allowed && ticket.keys.length, 2);
  assert.equal(a.calls[0].body.p_limits[0], DAILY_SCANS.guest);
  assert.ok(!JSON.stringify(a.calls).includes('1.2.3.4'));

  const b = server({ user: { id: 'u1', is_anonymous: false } });
  await takeScan({ ...guest, authorization: 'Bearer t' }, config, b.request);
  assert.deepEqual(b.calls[0].body.p_limits, [DAILY_SCANS.member]);
});

test('익명 사용자와 만료된 로그인은 로그인하지 않은 것으로 센다', async () => {
  for (const user of [{ id: 'u1', is_anonymous: true }, null]) {
    const { calls, request } = server({ user });
    await takeScan({ ...guest, authorization: 'Bearer t' }, config, request);
    assert.equal(calls[0].body.p_limits[0], DAILY_SCANS.guest);
  }
});

test('한도에 닿으면 막고, 횟수를 확인할 수 없으면 막지 않는다', async () => {
  assert.deepEqual(await takeScan(guest, config, server({ blocked: 'k' }).request), { allowed: false, reason: 'guest' });
  const { calls, request } = server();
  await takeScan(guest, config, request);
  assert.deepEqual(await takeScan(guest, config, server({ blocked: calls[0].body.p_keys[1] }).request), { allowed: false, reason: 'address' });
  assert.deepEqual(await takeScan(guest, config, server({ status: 404 }).request), { allowed: true, keys: [] });
  assert.deepEqual(await takeScan(guest, {}, server().request), { allowed: true, keys: [] });
});

test('읽지 못하면 센 횟수를 돌려준다', async () => {
  const { calls, request } = server();
  await returnScan(['k'], config, request);
  assert.match(calls[0].url, /return_scan$/);
  await returnScan([], config, request);
  assert.equal(calls.length, 1);
});
