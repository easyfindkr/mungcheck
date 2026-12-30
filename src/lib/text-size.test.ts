import assert from 'node:assert/strict';
import test from 'node:test';
import { isTextTooSmall, linePitches } from './text-size.ts';

/** pitch 픽셀마다 한 줄씩, 글자처럼 들쭉날쭉한 획을 그린다. tilt는 가로 100픽셀마다 기우는 정도다. */
function page(pitch: number, { width = 900, height = 1200, tilt = 0, area = 1 } = {}): [Uint8Array, number, number] {
  const gray = new Uint8Array(width * height).fill(225);
  let seed = 7;
  for (let y = 0; y < height * area; y++) {
    for (let x = 0; x < width * area; x += 2) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const row = (((y + (x * tilt) / 100) % pitch) + pitch) % pitch;
      if (row < pitch * 0.65 && seed % 5 < 2) gray[y * width + x] = 50;
    }
  }
  return [gray, width, height];
}

test('줄 간격을 잰다', () => {
  for (const pitch of [8, 12, 20, 30]) {
    const found = linePitches(...page(pitch));
    assert.ok(found.length > 20 && found.every((v) => Math.abs(v - pitch) <= 1), `${pitch}: ${[...new Set(found)]}`);
  }
});

test('글자가 작은 사진만 다시 찍게 한다', () => {
  for (const pitch of [8, 10, 12]) assert.equal(isTextTooSmall(...page(pitch)), true, String(pitch));
  for (const pitch of [16, 20, 30]) assert.equal(isTextTooSmall(...page(pitch)), false, String(pitch));
  assert.equal(isTextTooSmall(...page(10, { tilt: 3 })), true);
  assert.equal(isTextTooSmall(...page(20, { tilt: 5 })), false);
});

test('사진이 커도 글자가 작으면 찾고, 사진이 작아도 글자가 크면 막지 않는다', () => {
  assert.equal(isTextTooSmall(...page(10, { width: 1800, height: 2400, area: 0.2 })), true);
  assert.equal(isTextTooSmall(...page(20, { width: 400, height: 360 })), false);
  assert.equal(isTextTooSmall(...page(20, { width: 200, height: 300 })), true);
});

test('글이 없는 사진은 막지 않는다', () => {
  assert.equal(isTextTooSmall(new Uint8Array(900 * 1200).fill(200), 900, 1200), false);
  let seed = 1;
  const noise = Uint8Array.from({ length: 900 * 1200 }, () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 23);
  assert.equal(isTextTooSmall(noise, 900, 1200), false);
});
