import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLabel } from './label.ts';
import { assess } from './rule-engine.ts';
import { SAMPLES } from './samples.ts';
import { EMPTY_PROFILE, toPetProfile } from './saved-profile.ts';
import { claim, EMPTY_HISTORY, groupByProduct, mergeRemote, parseHistory, record, remove, type History } from './scan-history.ts';
import { shareText } from './share-text.ts';

const label = parseLabel(SAMPLES[0].label)!;
const day = (n: number) => `2026-12-0${n}T00:00:00.000Z`;
const add = (h: History, id: string, n: number, status: 'red' | 'green' = 'green') => record(h, { id, status, label }, day(n));
const ids = (h: History) => h.entries.map((e) => e.id);

test('같은 스캔을 다시 판정하면 기록 하나만 바뀌고 날짜는 그대로다', () => {
  const h = add(add(add(EMPTY_HISTORY, 'a', 1), 'b', 2), 'a', 3, 'red');
  assert.deepEqual(ids(h), ['b', 'a']);
  assert.deepEqual([h.entries[1].status, h.entries[1].scannedAt], ['red', day(1)]);
  assert.deepEqual(h.pending, ['b', 'a']);
});

test('저장하고 다시 읽어도 같고, 깨진 기록은 건너뛴다', () => {
  const h = claim(add(EMPTY_HISTORY, 'a', 1), 'user');
  assert.deepEqual(parseHistory(JSON.stringify(h)), h);
  assert.deepEqual(ids(parseHistory(JSON.stringify({ ...h, entries: [...h.entries, { id: 'x' }, null] }))), ['a']);
  for (const json of [null, '{', '[]', '{}']) assert.deepEqual(parseHistory(json), EMPTY_HISTORY);
});

test('올린 뒤 서버 기록과 합치되, 올리는 동안 바뀐 것은 잃지 않는다', () => {
  const sent = remove(claim(add(add(EMPTY_HISTORY, 'a', 1), 'gone', 2), 'u'), 'gone');
  const during = remove(add(add(sent, 'new', 4), 'a', 1, 'red'), 'other');
  const remote = [...sent.entries, { id: 'phone', status: 'green' as const, label, scannedAt: day(3) }, { id: 'other', status: 'green' as const, label, scannedAt: day(2) }];
  const merged = mergeRemote(during, sent, remote);
  assert.deepEqual(ids(merged), ['new', 'phone', 'a']);
  assert.equal(merged.entries[2].status, 'red');
  assert.deepEqual(merged.pending.toSorted(), ['a', 'new']);
  assert.deepEqual(merged.deleted, ['other']);
  const quiet = mergeRemote(sent, sent, sent.entries);
  assert.deepEqual([quiet.pending, quiet.deleted, ids(quiet)], [[], [], ['a']]);
});

test('사용자가 바뀌면 기록을 지우지 않고 다시 올린다', () => {
  const old = { ...claim(add(EMPTY_HISTORY, 'a', 1), 'u1'), pending: [] };
  assert.deepEqual(claim(old, 'u1'), old);
  assert.deepEqual(claim(old, 'u2').pending, ['a']);
});

test('공유 글에 판정, 조건, 이유, 수의사 안내가 들어간다', () => {
  const profile = { ...EMPTY_PROFILE, allergies: ['chicken' as const], conditions: ['pancreatitis' as const] };
  const text = shareText(label, assess(label, toPetProfile(profile)), profile, 'https://example.com');
  for (const part of ['[얌얌체크] 급여 주의', '판정 조건: 췌장염, 닭고기 알레르기', '- 급여 주의 · 닭고기 포함', '수의사에게 확인', 'https://example.com']) assert.ok(text.includes(part), part);
  const only = (change: object) => { const p = { ...EMPTY_PROFILE, ...change }; return shareText(label, assess(label, toPetProfile(p)), p, ''); };
  assert.match(only({ allergies: ['egg'] }), /주의사항이 발견되지 않았습니다/);
  // 알레르기와 질환을 모르면 "주의사항 없음"이라고 하지 않는다.
  assert.match(only({}), /확인 필요[^]*일반 기준으로 확인했어요[^]*아직 확인하지 않았습니다/);
  assert.doesNotMatch(only({}), /주의사항 없음/);
});

test('제품명이 같으면 최근 결과로 묶고, 제대로 읽지 못한 기록은 숨기되 지우지 않는다', () => {
  const entry = (id: string, n: number, productName: string | null, status: 'red' | 'green' = 'green') => ({ id, status, label: { ...label, productName }, scannedAt: day(n) });
  const entries = [entry('a', 1, '고구마 말랭이', 'red'), entry('b', 3, '고구마  말랭이 '), entry('c', 2, null), entry('d', 4, null), entry('e', 2, '야채져키')];
  assert.deepEqual(groupByProduct(entries).map((g) => [g.latest.status, g.ids]), [['green', ['b', 'a']], ['green', ['e']]]);
  assert.equal(entries.length, 5);
  const partial = (id: string, status: 'red' | 'gray') => ({ id, status, label: { ...label, productName: id, ingredientsVisibility: 'partial' as const }, scannedAt: day(5) });
  const unclear = { id: 'g', status: 'gray' as const, label: { ...label, productName: '다 읽은 간식' }, scannedAt: day(4) };
  assert.deepEqual(groupByProduct([partial('p', 'gray'), partial('r', 'red'), unclear]).map((g) => g.ids), [['r'], ['g']]);
});
