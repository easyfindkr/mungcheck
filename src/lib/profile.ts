// 판정에 쓰는 반려견 정보. 견종과 나이만으로 질환이 있다고 판단하지 않는다.

export const CONDITIONS = {
  kidney: '신장질환',
  pancreatitis: '췌장염',
  heart: '심장질환',
} as const;
export type ConditionId = keyof typeof CONDITIONS;

export const ALLERGENS = {
  chicken: '닭고기',
  beef: '소고기',
  gluten: '글루텐',
  egg: '달걀',
} as const;
export type AllergenId = keyof typeof ALLERGENS;

export type PetProfile = {
  conditions: ConditionId[];
  /** 확인된 알레르기 */
  allergies: AllergenId[];
  /** 의심되지만 확인되지 않은 알레르기 */
  suspectedAllergies: AllergenId[];
  avoidIngredients: string[];
};

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value.slice(0, 30) : [];
}

/** 모르는 항목이 섞여 있으면 null을 돌려준다. 조용히 빼면 그 조건 없이 판정하게 된다. */
export function parseProfile(raw: unknown): PetProfile | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { conditions, allergies, suspectedAllergies, avoidIngredients } = raw as Record<string, unknown>;

  const conditionList = list(conditions);
  const allergyList = list(allergies);
  const suspectedList = list(suspectedAllergies);
  const isCondition = (v: unknown): v is ConditionId => typeof v === 'string' && Object.hasOwn(CONDITIONS, v);
  const isAllergen = (v: unknown): v is AllergenId => typeof v === 'string' && Object.hasOwn(ALLERGENS, v);
  if (!conditionList.every(isCondition) || !allergyList.every(isAllergen) || !suspectedList.every(isAllergen)) return null;

  return {
    conditions: conditionList,
    allergies: allergyList,
    // 같은 원료가 양쪽에 있으면 확인된 쪽을 따른다.
    suspectedAllergies: suspectedList.filter((id) => !allergyList.includes(id)),
    avoidIngredients: list(avoidIngredients)
      .filter((v): v is string => typeof v === 'string')
      .map((v) => v.trim().slice(0, 30))
      .filter(Boolean),
  };
}
