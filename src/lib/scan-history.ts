import type { Status } from './assessment-rules.ts';
import { parseLabel, type Label } from './label.ts';

// 스캔 기록의 형식과 병합. 브라우저에 먼저 저장하고, 연결되면 Supabase와 맞춘다.

export type HistoryEntry = {
  id: string;
  /** 마지막으로 판정했을 때의 결과 */
  status: Status;
  label: Label;
  scannedAt: string;
};

export type History = {
  entries: HistoryEntry[];
  /** 아직 Supabase에 올리지 못한 기록 */
  pending: string[];
  /** 아직 Supabase에서 지우지 못한 기록 */
  deleted: string[];
  /** 기록을 올린 Supabase 사용자. 바뀌면 처음부터 다시 올린다. */
  owner: string | null;
};

export const EMPTY_HISTORY: History = { entries: [], pending: [], deleted: [], owner: null };
export const MAX_ENTRIES = 200;

const STATUSES: Status[] = ['red', 'gray', 'amber', 'green'];
const newestFirst = (entries: HistoryEntry[]) =>
  [...entries].sort((a, b) => Date.parse(b.scannedAt) - Date.parse(a.scannedAt)).slice(0, MAX_ENTRIES);

export function parseEntry(raw: unknown): HistoryEntry | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, status, label, scannedAt } = raw as Record<string, unknown>;
  const parsedStatus = STATUSES.find((s) => s === status);
  const parsedLabel = parseLabel(label);
  if (typeof id !== 'string' || !parsedStatus || !parsedLabel || typeof scannedAt !== 'string' || Number.isNaN(Date.parse(scannedAt))) return null;
  return { id, status: parsedStatus, label: parsedLabel, scannedAt };
}

export function parseHistory(json: string | null): History {
  try {
    const raw = JSON.parse(json ?? 'null');
    const ids = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
    if (!Array.isArray(raw?.entries)) return EMPTY_HISTORY;
    const entries = newestFirst(raw.entries.flatMap((e: unknown) => parseEntry(e) ?? []));
    const known = new Set(entries.map((e) => e.id));
    return {
      entries,
      pending: ids(raw.pending).filter((id) => known.has(id)),
      deleted: ids(raw.deleted),
      owner: typeof raw.owner === 'string' ? raw.owner : null,
    };
  } catch {
    return EMPTY_HISTORY;
  }
}

/** 같은 스캔을 다시 판정하거나 고치면 새로 쌓지 않고 그 기록을 바꾼다. */
export function record(history: History, scan: Omit<HistoryEntry, 'scannedAt'>, now: string): History {
  const before = history.entries.find((e) => e.id === scan.id);
  const entries = newestFirst([{ ...scan, scannedAt: before?.scannedAt ?? now }, ...history.entries.filter((e) => e.id !== scan.id)]);
  return {
    ...history,
    entries,
    pending: [...history.pending.filter((id) => id !== scan.id && entries.some((e) => e.id === id)), scan.id],
    deleted: history.deleted.filter((id) => id !== scan.id),
  };
}

export function remove(history: History, id: string): History {
  return {
    ...history,
    entries: history.entries.filter((e) => e.id !== id),
    pending: history.pending.filter((p) => p !== id),
    deleted: [...history.deleted.filter((d) => d !== id), id],
  };
}

/** 다른 사용자로 바뀌었으면 이 브라우저의 기록을 모두 다시 올릴 대상으로 둔다. */
export function claim(history: History, owner: string): History {
  if (history.owner === owner) return history;
  return { ...history, owner, pending: history.entries.map((e) => e.id), deleted: [] };
}

/** sent는 이번에 서버에 반영한 시점의 기록이다. 그 뒤에 바뀐 것은 다음에 올리도록 남긴다. */
export function mergeRemote(current: History, sent: History, remote: HistoryEntry[]): History {
  const find = (history: History, id: string) => history.entries.find((e) => e.id === id);
  const pending = current.pending.filter((id) => !sent.pending.includes(id) || find(current, id) !== find(sent, id));
  const deleted = current.deleted.filter((id) => !sent.deleted.includes(id));
  const keep = new Set([...pending, ...current.deleted]);
  return {
    ...current,
    entries: newestFirst([...current.entries.filter((e) => pending.includes(e.id)), ...remote.filter((e) => !keep.has(e.id))]),
    pending,
    deleted,
  };
}

/** 기록에 남길 만큼 읽었는지. 원재료를 다 못 읽었어도 이미 급여 주의이면 결과가 바뀌지 않으므로 남긴다. */
export const isRecordable = ({ label, status }: Pick<HistoryEntry, 'label' | 'status'>) =>
  label.productName !== null && (label.ingredientsVisibility === 'complete' || status === 'red');

/** key는 띄어쓰기와 대소문자를 뺀 제품명이다. */
export type ProductGroup = { key: string; latest: HistoryEntry; ids: string[] };

/** 화면에서만 제대로 읽지 못한 기록을 숨기고, 제품명이 같은 기록을 묶어 최근 결과를 앞에 둔다. 저장된 기록은 그대로다. */
export function groupByProduct(entries: HistoryEntry[]): ProductGroup[] {
  const groups = new Map<string, ProductGroup>();
  for (const entry of newestFirst(entries.filter(isRecordable))) {
    const key = entry.label.productName!.normalize('NFC').toLowerCase().replace(/\s+/g, '');
    const group = groups.get(key);
    if (group) group.ids.push(entry.id);
    else groups.set(key, { key, latest: entry, ids: [entry.id] });
  }
  return [...groups.values()];
}
