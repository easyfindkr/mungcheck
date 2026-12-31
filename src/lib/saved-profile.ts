import { ALLERGENS, CONDITIONS, parseProfile, type ConditionId, type PetProfile } from './profile.ts';

// 보호자가 입력한 반려견 정보. 로그인 전까지는 이 브라우저에만 저장한다.

/** Figma의 말을 따른다. 고르지 않으면(모름) null이다. */
export const GENDERS = { male: '남성', female: '여성', skip: '선택 안함' };
export type Gender = keyof typeof GENDERS;

export type DogProfile = {
  /** 모르면 null. 견종과 나이는 참고 정보에만 쓴다. */
  breed: { id: string; name: string } | null;
  age: number | null;
  /** 화면 색에만 쓴다. 판정에 쓰지 않고 서버로 보내지 않는다. */
  gender: Gender | null;
  avoidText: string;
  otherConditionText: string;
  /** 알레르기도 진단받은 질환도 없다고 보호자가 직접 답했다. */
  noneKnown: boolean;
  /** 견종과 나이에 맞춰 물어본 질환에 대한 답. "있어요"는 conditions에 넣는다. 판정에 쓰지 않는다. */
  answers: Partial<Record<ConditionId, 'no' | 'unsure'>>;
} & Omit<PetProfile, 'avoidIngredients' | 'otherConditions'>;

export const MAX_AGE = 20;
export const EMPTY_PROFILE: DogProfile = {
  breed: null,
  age: null,
  gender: null,
  conditions: [],
  allergies: [],
  suspectedAllergies: [],
  avoidText: '',
  otherConditionText: '',
  noneKnown: false,
  answers: {},
};

const splitText = (text: string) => text.split(',').map((v) => v.trim()).filter(Boolean);

/** 알레르기와 질환을 하나도 알려 주지 않았는지. 이때는 녹색 결과도 "주의사항 없음"이라고 말하지 않는다. */
export const isUnchecked = ({ conditions, otherConditionText, allergies, suspectedAllergies, noneKnown }: DogProfile) =>
  !noneKnown && conditions.length + allergies.length + suspectedAllergies.length + splitText(otherConditionText).length === 0;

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

/** 추천 제품을 고를 때 원재료 표기에서 찾아본 원료 */
export function comparedIngredients(profile: DogProfile): string {
  const names = [...profile.allergies, ...profile.suspectedAllergies].map((id) => (id === 'gluten' ? '글루텐 원료' : ALLERGENS[id]));
  return [...names, ...toPetProfile(profile).avoidIngredients].join(', ') || '위험 원료';
}

/** 저장된 내용이 지금 형식과 맞지 않으면 빈 정보로 시작한다. */
export function parseSaved(json: string | null): DogProfile {
  try {
    const raw = JSON.parse(json ?? 'null');
    const pet = parseProfile(raw);
    if (!pet) return EMPTY_PROFILE;
    const { breed, age, gender, avoidText, otherConditionText, noneKnown, answers } = raw;
    return {
      breed: typeof breed?.id === 'string' && typeof breed?.name === 'string' ? { id: breed.id, name: breed.name } : null,
      age: Number.isInteger(age) && age >= 1 && age <= MAX_AGE ? age : null,
      gender: Object.hasOwn(GENDERS, gender) ? gender : null,
      avoidText: typeof avoidText === 'string' ? avoidText : '',
      otherConditionText: typeof otherConditionText === 'string' ? otherConditionText : '',
      noneKnown: noneKnown === true,
      answers: Object.fromEntries(Object.entries(answers ?? {}).filter(([id, answer]) => Object.hasOwn(CONDITIONS, id) && (answer === 'no' || answer === 'unsure'))),
      conditions: pet.conditions,
      allergies: pet.allergies,
      suspectedAllergies: pet.suspectedAllergies,
    };
  } catch {
    return EMPTY_PROFILE;
  }
}

export const PROFILE_KEY = 'mungcheck-profile';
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
        saved = localStorage.getItem(PROFILE_KEY);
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
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch {
      // 위와 같다.
    }
    listeners.forEach((listener) => listener());
  },
};
