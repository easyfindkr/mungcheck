import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseInstallWay } from './install.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36';
const way = (userAgent: string, more = {}) => chooseInstallWay({ userAgent, installed: false, canPrompt: false, ...more });

test('기기와 브라우저에 맞는 추가 방법을 고른다', () => {
  assert.equal(way(IPHONE), 'iphone');
  assert.equal(way(ANDROID), 'android');
  assert.equal(way(ANDROID, { canPrompt: true }), 'prompt');
  assert.equal(way(`${IPHONE} KAKAOTALK 11.0.0`), 'in_app');
  assert.equal(way('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159.0.0.0'), null);
  assert.equal(way(ANDROID, { installed: true, canPrompt: true }), null);
});
