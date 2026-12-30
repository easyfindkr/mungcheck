import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unlinkKakao } from './kakao-unlink.ts';

const config = { supabaseUrl: 'https://db.example', supabaseKey: 'anon', adminKey: 'admin' };
const kakaoUser = { identities: [{ provider: 'custom:kakao', identity_data: { sub: '123' } }] };

function server(user: unknown, unlink = Response.json({ id: 123 }), userStatus = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const request = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return url.startsWith('https://db.example') ? Response.json(user, { status: userStatus }) : unlink;
  }) as typeof fetch;
  return { calls, request };
}

test('확인된 로그인 정보의 회원 번호로 카카오 연결을 끊는다', async () => {
  const { calls, request } = server(kakaoUser);
  assert.equal(await unlinkKakao('Bearer t', config, request), 'done');
  assert.equal(calls[1].url, 'https://kapi.kakao.com/v1/user/unlink');
  assert.equal(String(calls[1].init?.body), 'target_id_type=user_id&target_id=123');
  assert.deepEqual(calls[1].init?.headers, { Authorization: 'KakaoAK admin' });
});

test('이미 연결이 끊겼거나 카카오 계정이 아니면 삭제를 이어 간다', async () => {
  assert.equal(await unlinkKakao('Bearer t', config, server(kakaoUser, Response.json({ code: -101 }, { status: 400 })).request), 'done');
  const google = server({ identities: [{ provider: 'google' }] });
  assert.equal(await unlinkKakao('Bearer t', config, google.request), 'done');
  assert.equal(google.calls.length, 1);
});

test('로그인을 확인하지 못하거나 키가 없으면 카카오에 요청하지 않는다', async () => {
  const none = server(kakaoUser);
  assert.equal(await unlinkKakao(null, config, none.request), 'signed_out');
  assert.equal(none.calls.length, 0);
  const expired = server({}, undefined, 401);
  assert.equal(await unlinkKakao('Bearer t', config, expired.request), 'signed_out');
  const noKey = server(kakaoUser);
  assert.equal(await unlinkKakao('Bearer t', { ...config, adminKey: undefined }, noKey.request), 'failed');
  assert.equal(noKey.calls.length, 1);
  assert.equal(await unlinkKakao('Bearer t', config, server(kakaoUser, Response.json({ code: -401 }, { status: 401 })).request), 'failed');
});
