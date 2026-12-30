import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILT_IN_RULES } from './assessment-rules.ts';
import { parseLabel } from './label.ts';
import { parseCandidate } from './product-cache.ts';
import { disclosures, parseOffer, recommend, type Candidate } from './recommendation.ts';

const none = { conditions: [], otherConditions: [], allergies: [], suspectedAllergies: [], avoidIngredients: [] };
const label = (productName: string, ingredients: string[], extra = {}) =>
  parseLabel({ productName, ingredientsVisibility: 'complete', analysisVisibility: 'complete', ingredients, nutrients: [], ...extra })!;
const candidate = (name: string, ingredients: string[], extra: Partial<Candidate> = {}): Candidate => ({
  id: name, label: label(name, ingredients), lastSeenAt: '2026-12-01T00:00:00Z', changed: false, offer: null, ...extra,
});
const scanned = label('닭고기 져키', ['닭고기', '고구마', '글리세린']);
const pick = (candidates: Candidate[], profile: Parameters<typeof recommend>[1] = none) => recommend(scanned, profile, BUILT_IN_RULES, candidates).map((c) => c.id);

test('이 반려견에게 확인된 주의사항이 없는 제품만 추천한다', () => {
  const candidates = [candidate('고구마 말랭이', ['고구마']), candidate('닭가슴살', ['닭고기']), candidate('마늘 껌', ['고구마', '마늘분말']), candidate('부추 껌', ['고구마', '부추'])];
  assert.deepEqual(pick(candidates).toSorted(), ['고구마 말랭이', '닭가슴살']);
  assert.deepEqual(pick(candidates, { ...none, allergies: ['chicken'] }), ['고구마 말랭이']);
  assert.deepEqual(pick(candidates, { ...none, suspectedAllergies: ['chicken'] }), ['고구마 말랭이']);
  assert.deepEqual(pick(candidates, { ...none, avoidIngredients: ['고구마'] }), ['닭가슴살']);
});

test('질환에 맞는지 확인할 수 없는 제품은 추천하지 않는다', () => {
  assert.deepEqual(pick([candidate('고구마 말랭이', ['고구마'])], { ...none, conditions: ['kidney'] }), []);
  assert.deepEqual(pick([candidate('고구마 말랭이', ['고구마'])], { ...none, otherConditions: ['백내장'] }), []);
});

test('스캔한 제품, 성분이 바뀐 제품, 덜 읽힌 제품은 뺀다', () => {
  const partial = { label: label('덜 읽힌 간식', ['고구마'], { ingredientsVisibility: 'partial' }) };
  assert.deepEqual(pick([candidate('닭고기져키', ['고구마']), candidate('바뀐 간식', ['고구마'], { changed: true }), candidate('덜 읽힌 간식', [], partial)]), []);
});

test('순서는 원재료가 비슷한 정도로 정하고 수수료는 보지 않는다', () => {
  const offer = { seller: '가게', url: 'https://example.com/', affiliate: true };
  const candidates = [candidate('소고기 껌', ['소고기'], { offer }), candidate('연어 껌', ['연어'], { lastSeenAt: '2026-12-05T00:00:00Z' }), candidate('고구마 껌', ['고구마', '글리세린']), candidate('오리 껌', ['오리고기'], { offer })];
  assert.deepEqual(pick(candidates), ['고구마 껌', '연어 껌', '소고기 껌']);
});

test('구매 링크는 https 주소와 판매처가 모두 있을 때만 쓴다', () => {
  assert.deepEqual(parseOffer({ seller: '쿠팡', purchase_url: 'https://link.example/a', affiliate: false }), { seller: '쿠팡', url: 'https://link.example/a', affiliate: false });
  assert.equal(parseOffer({ seller: '쿠팡', purchase_url: 'https://link.example/a' })?.affiliate, true);
  for (const bad of [{ seller: null, purchase_url: null }, { seller: '쿠팡', purchase_url: 'javascript:alert(1)' }, { seller: '쿠팡', purchase_url: 'http://a.example' }, { seller: ' ', purchase_url: 'https://a.example' }]) assert.equal(parseOffer(bad), null);
  const product = { id: 'a', label: scanned, last_seen_at: '2026-12-02T00:00:00Z', changed_at: null };
  assert.equal(parseCandidate({ seller: null, purchase_url: null, affiliate: true, product })?.offer, null);
  assert.equal(parseCandidate({ seller: null, purchase_url: null, affiliate: true, product: null }), null);
});

test('수수료를 받는 링크가 있을 때만 제휴 프로그램에 맞는 문구를 보여 준다', () => {
  const offer = (url: string, affiliate = true) => ({ seller: '가게', url, affiliate });
  assert.deepEqual(disclosures([null, offer('https://link.coupang.com/a/x', false)]), []);
  assert.deepEqual(disclosures([offer('https://link.coupang.com/a/x'), offer('https://link.coupang.com/a/y')]), ['이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.']);
  assert.match(disclosures([offer('https://naver.me/x')])[0], /네이버 쇼핑 커넥트/);
  assert.match(disclosures([offer('https://notcoupang.com/x')])[0], /얌얌체크가 수수료를/);
});
