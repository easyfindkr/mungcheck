import type { User } from '@supabase/supabase-js';
import { favoriteStore } from './favorites.ts';
import { historyStore } from './history-store.ts';
import { describeUser, PROVIDER_ID, readLoginReturn, type LoginProvider } from './login.ts';
import { supabase, supabaseAs } from './supabase-client.ts';

// 선택 로그인. 로그인하지 않아도 모든 기능을 쓸 수 있고, 로그인하면 기록을 계정에 이어서 보관한다.

export type AccountState = {
  signedIn: boolean;
  /** 로그인한 계정의 이메일이나 닉네임 */
  name: string | null;
  message: string | null;
};

const INITIAL: AccountState = { signedIn: false, name: null, message: null };
/** 로그인하기 전 익명 사용자의 접근 토큰. 기록을 계정으로 옮긴 뒤 익명 사용자를 지우는 데만 쓴다. */
const GUEST_KEY = 'mungcheck-guest';
const FAILED = '로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';

const listeners = new Set<() => void>();
let state = INITIAL;
let starting: Promise<boolean> | null = null;

function set(next: Partial<AccountState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

const setUser = (user: User | undefined) => {
  const signedIn = Boolean(user && !user.is_anonymous);
  set({ signedIn, name: user && signedIn ? describeUser(user) : null });
};

/** 옮긴 기록이 두 곳에 남지 않게 한다. 토큰이 만료됐으면 익명 사용자가 남지만 새 계정의 기록에는 영향이 없다. */
async function removeGuest() {
  const token = localStorage.getItem(GUEST_KEY);
  if (!token) return;
  const { error } = await supabaseAs(token).rpc('delete_own_account');
  if (error) console.warn('Guest cleanup failed:', error.message);
  localStorage.removeItem(GUEST_KEY);
}

async function start(): Promise<boolean> {
  // Supabase 연결을 만들면 주소에서 code를 지우므로 먼저 읽는다.
  const returned = readLoginReturn(window.location.search, window.location.hash);
  const db = supabase();
  if (!db) return false;
  const { data: { session } } = await db.auth.getSession();
  setUser(session?.user);
  db.auth.onAuthStateChange((_event, next) => setUser(next?.user));
  if (returned) window.history.replaceState(null, '', window.location.pathname);
  if (returned && !state.signedIn) set({ message: returned === 'cancelled' ? '로그인을 취소했습니다. 로그인하지 않아도 그대로 쓸 수 있습니다.' : FAILED });

  await historyStore.sync();
  try {
    if (state.signedIn && historyStore.get().synced) await removeGuest();
    else if (!state.signedIn) localStorage.removeItem(GUEST_KEY);
  } catch {
    // 저장소를 쓸 수 없으면 지울 것도 없다.
  }
  return returned !== null;
}

export const accountStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get: () => state,
  getServer: () => INITIAL,

  /** 세션을 확인하고 기록을 맞춘다. 로그인 화면에서 돌아온 방문이면 true. */
  start: () => (starting ??= start()),

  /** 로그인 설정이 없으면 버튼을 보여 주지 않는다. Google은 Supabase에서 끄면 버튼도 사라진다. */
  async loadProviders(): Promise<LoginProvider[]> {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return [];
    try {
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
      if (!res.ok) return [];
      // 맞춤 제공자인 카카오는 이 응답에 나오지 않는다.
      return (await res.json())?.external?.google === true ? ['kakao', 'google'] : ['kakao'];
    } catch {
      return [];
    }
  },

  /** 서버에 로그인한 사람임을 알리는 머리글. 로그인하지 않았으면 비어 있다. */
  async authorization(): Promise<Record<string, string>> {
    if (!state.signedIn) return {};
    const session = await supabase()?.auth.getSession().then(({ data }) => data.session, () => null);
    return session ? { Authorization: `Bearer ${session.access_token}` } : {};
  },

  async signIn(provider: LoginProvider) {
    set({ message: null });
    const db = supabase();
    if (!db) return;
    const { data: { session } } = await db.auth.getSession();
    try {
      if (session?.user.is_anonymous) localStorage.setItem(GUEST_KEY, session.access_token);
    } catch {
      // 위와 같다.
    }
    const { error } = await db.auth.signInWithOAuth({
      provider: PROVIDER_ID[provider],
      options: {
        redirectTo: `${window.location.origin}/`,
        // 함께 쓰는 기기에서 다른 사람의 계정으로 바로 들어가지 않게 계정을 고르게 한다.
        ...(provider === 'google' && { queryParams: { prompt: 'select_account' } }),
      },
    });
    if (error) set({ message: FAILED });
  },

  /** 계정에 올리지 못한 기록이 있으면 로그아웃하지 않는다. 로그아웃하면 이 브라우저의 기록을 지운다. */
  async signOut() {
    set({ message: null });
    await historyStore.sync();
    const { history, synced } = historyStore.get();
    if (!synced || history.pending.length > 0) return set({ message: '아직 계정에 저장하지 못한 기록이 있어 로그아웃하지 않았습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.' });
    const { error } = (await supabase()?.auth.signOut({ scope: 'local' })) ?? {};
    if (error) return set({ message: '로그아웃하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
    historyStore.clear();
    favoriteStore.clear();
    set({ message: '로그아웃했습니다. 다시 로그인하면 기록을 볼 수 있습니다.' });
  },

  /** 계정과 계정에 저장한 기록을 모두 지운다. 카카오 계정은 카카오와의 연결을 먼저 끊고, 끊지 못하면 지우지 않는다. */
  async deleteAccount() {
    set({ message: null });
    const db = supabase();
    if (!db) return;
    const failed = () => set({ message: '계정을 삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
    const { data: { session } } = await db.auth.getSession();
    if (session?.user.app_metadata.provider === PROVIDER_ID.kakao) {
      const res = await fetch('/api/account/unlink', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } }).catch(() => null);
      if (!res?.ok) return failed();
    }
    const { error } = await db.rpc('delete_own_account');
    if (error) return failed();
    historyStore.clear();
    favoriteStore.clear();
    await db.auth.signOut({ scope: 'local' });
    set({ signedIn: false, name: null, message: '계정과 저장한 기록을 모두 삭제했습니다.' });
  },
};
