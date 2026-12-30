import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { BUILT_IN_RULES, RULES } from './assessment-rules.ts';
import { parseLabel } from './label.ts';
import { parseProfile } from './profile.ts';
import { assess } from './rule-engine.ts';
import { loadRules, mergeRules, parseRule } from './rule-store.ts';

const toxic = { id: 'toxic-test', enabled: true, sort_order: 5, target_kind: 'all', target_id: null, check_kind: 'ingredient_terms', ingredient_name: '자두씨', ingredient_terms: ['자두씨', 'plum pit'], status: 'red', detail: '설명', source: '출처', updated_at: '2026-12-31T00:00:00+00:00' };
const limit = { id: 'diabetes-fat', enabled: true, sort_order: 200, target_kind: 'condition', target_id: 'diabetes', check_kind: 'nutrient_limit', nutrient: 'fat', limit_basis: 'dry_matter_percent', limit_value: 10, limit_over: 'above', status: 'amber', detail: '설명', reference_name: '출처', source: 'https://example.com' };
const label = (ingredients: string[]) => parseLabel({ productName: '시험', ingredientsVisibility: 'complete', analysisVisibility: 'complete', ingredients, nutrients: [] })!;
const profile = (raw = {}) => parseProfile(raw)!;
const ids = (rows: object[]) => mergeRules(rows).rules.map((r) => r.id);

test('DB가 비었거나 줄이 지워져도 기본 규칙은 남는다', () => {
  assert.deepEqual(mergeRules([]).rules, RULES);
  assert.equal(mergeRules([]).version, BUILT_IN_RULES.version);
  assert.deepEqual(ids([toxic]), ['toxic-test', ...RULES.map((r) => r.id)]);
});

test('잘못된 줄은 버리고 같은 id의 기본 규칙을 쓴다', () => {
  const bad = { ...toxic, id: 'toxic-xylitol', status: 'green' };
  const { rules, problems } = mergeRules([bad, null as never].filter(Boolean));
  assert.deepEqual([rules, problems], [RULES, ['toxic-xylitol']]);
  for (const change of [{ limit_value: 0 }, { limit_value: '10' }, { source: '사내 기준' }, { reference_name: null }, { status: 'red' }, { target_id: '없는 질환' }]) {
    assert.equal(parseRule({ ...limit, ...change }), null, JSON.stringify(change));
  }
  assert.ok(parseRule(limit));
});

test('enabled가 false인 규칙만 꺼진다', () => {
  assert.ok(!ids([{ id: 'toxic-allium', enabled: false }]).includes('toxic-allium'));
});

test('코드를 고치지 않고 원료와 질환 기준을 더할 수 있다', () => {
  const rules = mergeRules([toxic, limit]);
  assert.equal(assess(label(['고구마', '건조 자두 씨']), profile(), rules).status, 'red');
  assert.equal(assess(label(['Plum Pit powder']), profile(), rules).status, 'red');
  assert.equal(assess(label(['자두씨 무첨가']), profile(), rules).status, 'green');
  assert.equal(assess(label(['고구마']), profile(), rules).ruleVersion, 'db 2026-12-31T00:00:00+00:00');
  const diabetes = assess(label(['고구마']), profile({ conditions: ['diabetes'] }), rules);
  assert.deepEqual([diabetes.status, diabetes.findings.map((f) => f.ruleId)], ['gray', ['diabetes-fat']]);
});

test('원료 규칙만 있는 질환은 주의사항 없음이 되지 않는다', () => {
  const rules = mergeRules([{ ...toxic, target_kind: 'condition', target_id: 'diabetes' }]);
  assert.equal(assess(label(['고구마']), profile({ conditions: ['diabetes'] }), rules).status, 'gray');
});

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('DB를 읽지 못하면 기본 규칙으로 판정하고, 실패 직후에는 다시 부르지 않는다', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.test';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'key';
  let calls = 0;
  let reply = () => new Response('down', { status: 500 });
  globalThis.fetch = async () => { calls++; return reply(); };
  assert.equal(await loadRules(), BUILT_IN_RULES);
  await loadRules();
  assert.equal(calls, 1);

  reply = () => Response.json([toxic]);
  t.mock.timers.tick(31_000);
  const [a, b] = await Promise.all([loadRules(), loadRules()]);
  assert.deepEqual([calls, a === b, a.rules[0].id], [2, true, 'toxic-test']);

  // 한 번 읽은 뒤에는 DB가 끊겨도 그 규칙을 계속 쓴다.
  reply = () => { throw new TypeError('network'); };
  t.mock.timers.tick(6 * 60_000);
  assert.equal(await loadRules(), a);
  assert.equal(calls, 3);
});
