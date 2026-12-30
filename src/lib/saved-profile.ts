import { ALLERGENS, CONDITIONS, parseProfile, type PetProfile } from './profile.ts';

// 보호자가 입력한 반려견 정보. 로그인 전까지는 이 브라우저에만 저장한다.

export type DogProfile = {
  /** 모르면 null. 견종과 나이는 참고 정보에만 쓴다. */
  breed: { id: string; name: string } | null;
  age: number | null;
  avoidText: string;
  otherConditionText: string;
  /** 흔히 살피는 항목 중 보호자가 직접 켜거나 끈 것. 판정에 쓰지 않는다. */
  watch: Record<string, boolean>;
} & Omit<PetProfile, 'avoidIngredients' | 'otherConditions'>;

export const MAX_AGE = 20;
export const EMPTY_PROFILE: DogProfile = {
  breed: null,
  age: null,
  conditions: [],
  allergies: [],
  suspectedAllergies: [],
  avoidText: '',
  otherConditionText: '',
  watch: {},
};

const splitText = (text: string) => text.split(',').map((v) => v.trim()).filter(Boolean);

const SENIOR_AGE = 11;
const COMMON_WATCH = ['슬개골/관절', '기관지 협착', '간/대사', '심장/신장 노령 관리', '피부 민감', '소화기 민감', '체중 관리'];

/** 견종과 나이에 따라 미리 켜 두고, 보호자가 바꾼 것을 덮어쓴다. */
export function watchItems(profile: DogProfile, breedDefaults: string[]): { name: string; on: boolean }[] {
  const auto = [...breedDefaults, ...(profile.age !== null && profile.age >= SENIOR_AGE ? ['심장/신장 노령 관리'] : [])];
  return [...new Set([...auto, ...COMMON_WATCH])].map((name) => ({ name, on: profile.watch[name] ?? auto.includes(name) }));
}

export function toPetProfile({ conditions, otherConditionText, allergies, suspectedAllergies, avoidText }: DogProfile): PetProfile {
  return {
    conditions,
    otherConditions: splitText(otherConditionText),
    allergies,
    suspectedAllergies,
    avoidIngredients: splitText(avoidText),
  };
}

/** 판정에 쓴 조건을 한 줄로 적는다. */
export function summarizeProfile(profile: DogProfile): string {
  return [
    ...profile.conditions.map((id) => CONDITIONS[id]),
    ...toPetProfile(profile).otherConditions,
    ...profile.allergies.map((id) => `${ALLERGENS[id]} 알레르기`),
    ...profile.suspectedAllergies.map((id) => `${ALLERGENS[id]} 알레르기 의심`),
    ...toPetProfile(profile).avoidIngredients.map((v) => `${v} 피함`),
  ].join(', ');
}

/** 저장된 내용이 지금 형식과 맞지 않으면 빈 정보로 시작한다. */
export function parseSaved(json: string | null): DogProfile {
  try {
    const raw = JSON.parse(json ?? 'null');
    const pet = parseProfile(raw);
    if (!pet) return EMPTY_PROFILE;
    const { breed, age, avoidText, otherConditionText, watch } = raw;
    return {
      breed: typeof breed?.id === 'string' && typeof breed?.name === 'string' ? { id: breed.id, name: breed.name } : null,
      age: Number.isInteger(age) && age >= 1 && age <= MAX_AGE ? age : null,
      avoidText: typeof avoidText === 'string' ? avoidText : '',
      otherConditionText: typeof otherConditionText === 'string' ? otherConditionText : '',
      watch: Object.fromEntries(Object.entries(watch ?? {}).filter((e): e is [string, boolean] => typeof e[1] === 'boolean')),
      conditions: pet.conditions,
      allergies: pet.allergies,
      suspectedAllergies: pet.suspectedAllergies,
    };
  } catch {
    return EMPTY_PROFILE;
  }
}

const KEY = 'mungcheck-profile';
const listeners = new Set<() => void>();
let current: DogProfile | null = null;

export const profileStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get(): DogProfile {
    if (!current) {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(KEY);
      } catch {
        // 저장소를 쓸 수 없으면 이번 방문 동안만 기억한다.
      }
      current = parseSaved(saved);
    }
    return current;
  },
  getServer: () => EMPTY_PROFILE,
  set(next: DogProfile) {
    current = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // 위와 같다.
    }
    listeners.forEach((listener) => listener());
  },
};
