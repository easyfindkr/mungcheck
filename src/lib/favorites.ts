// 기록에서 "저장"을 누른 제품(즐겨찾기). 계정에 올리지 않고 이 브라우저에만 둔다. 같은 제품은 기록이 여럿이어도 하나로 본다.

const KEY = 'mungcheck-favorites';
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let current: string[] | null = null;

export function parseFavorites(json: string | null): string[] {
  try {
    const raw = JSON.parse(json ?? '[]');
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : EMPTY;
  } catch {
    return EMPTY;
  }
}

function set(next: string[]) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장소를 쓸 수 없으면 이번 방문 동안만 기억한다.
  }
  listeners.forEach((listener) => listener());
}

export const favoriteStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get(): string[] {
    if (!current) {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(KEY);
      } catch {
        // 위와 같다.
      }
      current = parseFavorites(saved);
    }
    return current;
  },
  getServer: () => EMPTY,
  toggle(key: string) {
    const now = favoriteStore.get();
    set(now.includes(key) ? now.filter((k) => k !== key) : [...now, key]);
  },
  remove(key: string) {
    if (favoriteStore.get().includes(key)) favoriteStore.toggle(key);
  },
  /** 로그아웃하거나 계정을 지우면 기록과 함께 비운다. */
  clear() {
    set(EMPTY);
  },
};
