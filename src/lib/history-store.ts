import type { SupabaseClient } from '@supabase/supabase-js';
import { claim, EMPTY_HISTORY, MAX_ENTRIES, mergeRemote, parseEntry, parseHistory, record, remove, type History, type HistoryEntry } from './scan-history.ts';
import { supabase } from './supabase-client.ts';

// 스캔 기록 저장소. Supabase에 연결할 수 없거나 테이블이 아직 없으면 브라우저 저장만으로 동작한다.

const KEY = 'mungcheck-history';
const TABLE = 'scan_records';

export type HistoryState = {
  history: History;
  /** 마지막 동기화가 성공했으면 true */
  synced: boolean;
};

const INITIAL: HistoryState = { history: EMPTY_HISTORY, synced: false };
const listeners = new Set<() => void>();
let state: HistoryState | null = null;
let syncing: Promise<void> | null = null;

function get(): HistoryState {
  if (!state) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // 저장소를 쓸 수 없으면 이번 방문 동안만 기억한다.
    }
    state = { history: parseHistory(saved), synced: false };
    // 다른 탭에서 로그아웃하거나 기록을 바꾸면 이 탭도 따라간다.
    window.addEventListener('storage', (event) => {
      if (event.key !== KEY && event.key !== null) return;
      state = { history: parseHistory(event.newValue), synced: get().synced };
      listeners.forEach((listener) => listener());
    });
  }
  return state;
}

function set(next: HistoryState) {
  const changed = next.history !== get().history;
  state = next;
  if (changed) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next.history));
    } catch {
      // 위와 같다.
    }
  }
  listeners.forEach((listener) => listener());
}

async function syncOnce(db: SupabaseClient): Promise<void> {
  const { data: { session } } = await db.auth.getSession();
  let userId = session?.user.id;
  if (!userId) {
    // 방문만 한 사람의 사용자 계정은 만들지 않는다.
    if (get().history.entries.length === 0) return;
    const { data, error } = await db.auth.signInAnonymously();
    if (error) throw error;
    userId = data.user?.id;
    if (!userId) throw new Error('anonymous sign-in returned no user');
  }

  const sent = claim(get().history, userId);
  set({ ...get(), history: sent });
  const rows = sent.entries
    .filter((e) => sent.pending.includes(e.id))
    .map((e) => ({ user_id: userId, id: e.id, status: e.status, label: e.label, scanned_at: e.scannedAt }));
  if (rows.length > 0) {
    const { error } = await db.from(TABLE).upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw error;
  }
  if (sent.deleted.length > 0) {
    const { error } = await db.from(TABLE).delete().in('id', sent.deleted);
    if (error) throw error;
  }
  const { data, error } = await db.from(TABLE).select('id, status, label, scanned_at').order('scanned_at', { ascending: false }).limit(MAX_ENTRIES);
  if (error) throw error;
  const remote = data.flatMap((row): HistoryEntry[] => {
    const entry = parseEntry({ ...row, scannedAt: row.scanned_at });
    return entry ? [entry] : [];
  });
  set({ history: mergeRemote(get().history, sent, remote), synced: true });
}

/** 실패해도 기록은 브라우저에 남아 있고, 다음 저장이나 방문 때 다시 맞춘다. */
function sync(): Promise<void> {
  const db = supabase();
  if (!db) return Promise.resolve();
  syncing ??= syncOnce(db)
    .catch((err) => {
      console.warn('Scan history sync failed:', err?.message ?? err);
      set({ ...get(), synced: false });
    })
    .finally(() => {
      syncing = null;
      const { history, synced } = get();
      if (synced && (history.pending.length > 0 || history.deleted.length > 0)) void sync();
    });
  return syncing;
}

export const historyStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get,
  getServer: () => INITIAL,
  sync,
  save(scan: Omit<HistoryEntry, 'scannedAt'>) {
    set({ ...get(), history: record(get().history, scan, new Date().toISOString()) });
    void sync();
  },
  /** 이 브라우저의 기록만 비운다. 계정에 저장된 기록은 그대로다. */
  clear() {
    set({ history: EMPTY_HISTORY, synced: false });
  },
  remove(id: string) {
    set({ ...get(), history: remove(get().history, id) });
    void sync();
  },
};
