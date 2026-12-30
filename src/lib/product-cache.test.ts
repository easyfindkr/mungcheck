import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLabel } from './label.ts';
import { isCollectable, nameKey, parseProduct } from './product-cache.ts';

const label = (extra = {}) => parseLabel({ productName: '고구마 말랭이', ingredientsVisibility: 'complete', analysisVisibility: 'complete', ingredients: ['고구마'], nutrients: [], ...extra })!;

test('이름은 띄어쓰기, 기호, 대소문자를 무시하고 찾는다', () => {
  assert.equal(nameKey(' 탐사 [강아지] 간식_고구마-말랭이 100% '), '탐사강아지간식고구마말랭이100');
  assert.equal(nameKey('Dog Treat·A'), 'dogtreata');
  // 검색 조건에 쓰이는 문자는 남지 않는다.
  assert.equal(nameKey('*%_,().'), '');
});

test('이름과 성분표를 끝까지 읽은 것만 모은다', () => {
  assert.ok(isCollectable(label()));
  for (const extra of [{ productName: null }, { productName: '--' }, { ingredientsVisibility: 'partial' }, { analysisVisibility: 'not_visible' }, { ingredients: [] }]) {
    assert.ok(!isCollectable(label(extra)), JSON.stringify(extra));
  }
});

test('마지막 확인 뒤에 다른 성분이 나왔을 때만 바뀐 것으로 본다', () => {
  const row = { id: 'a', label: label(), last_seen_at: '2026-12-02T00:00:00+00:00', changed_at: null as string | null };
  assert.equal(parseProduct(row)?.changed, false);
  assert.equal(parseProduct({ ...row, changed_at: '2026-12-03T00:00:00+00:00' })?.changed, true);
  assert.equal(parseProduct({ ...row, changed_at: '2026-12-01T00:00:00+00:00' })?.changed, false);
  assert.equal(parseProduct({ ...row, label: { ...label(), ingredientsVisibility: 'partial' } }), null);
});
