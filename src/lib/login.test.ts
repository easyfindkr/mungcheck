import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectInApp, readLoginReturn, showsLogin } from './login.ts';

test('로그인에서 돌아온 주소를 구분한다', () => {
  assert.equal(readLoginReturn('', ''), null);
  assert.equal(readLoginReturn('?code=abc', ''), 'code');
  assert.equal(readLoginReturn('?error=access_denied&error_description=x', ''), 'cancelled');
  assert.equal(readLoginReturn('', '#error=server_error&error_code=unexpected_failure'), 'failed');
  assert.equal(readLoginReturn('?utm_source=kakao', '#top'), null);
});

test('Google 로그인이 막히는 앱 안 브라우저를 찾는다', () => {
  assert.equal(detectInApp('Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 KAKAOTALK 11.0.0'), 'kakao');
  assert.equal(detectInApp('Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile NAVER(inapp; search; 1000)'), 'other');
  assert.equal(detectInApp('Mozilla/5.0 (iPhone) Version/19.0 Mobile/15E148 Safari/604.1'), null);
  assert.equal(detectInApp('Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile Safari/537.36'), null);
});

test('로그인을 열기 전에는 공개 사이트에서만 버튼을 숨긴다', () => {
  assert.equal(showsLogin('mungcheck.vercel.app', false), false);
  assert.equal(showsLogin('mungcheck.vercel.app', true), true);
  assert.equal(showsLogin('mungcheck-git-branch.vercel.app', false), true);
});
