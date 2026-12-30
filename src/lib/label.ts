// 성분표에서 읽은 정보의 형식과 검증.
// AI 응답과 브라우저가 보낸 값은 모두 parseLabel()을 거친 뒤에만 사용한다.

export const NUTRIENT_IDS = [
  'protein',
  'fat',
  'fiber',
  'ash',
  'moisture',
  'calcium',
  'phosphorus',
  'sodium',
  'calories',
] as const;
export type NutrientId = (typeof NUTRIENT_IDS)[number];

export const NUTRIENT_NAMES: Record<NutrientId, string> = {
  protein: '조단백',
  fat: '조지방',
  fiber: '조섬유',
  ash: '조회분',
  moisture: '수분',
  calcium: '칼슘',
  phosphorus: '인',
  sodium: '나트륨',
  calories: '열량',
};

export const QUALIFIERS = ['min', 'max', 'exact', 'unknown'] as const;
export type Qualifier = (typeof QUALIFIERS)[number];

// declared: 표기됨, not_declared: 성분란에 항목이 없음,
// unreadable: 성분란이 안 보이거나 흐림, ambiguous: 읽었지만 값을 믿을 수 없음
export const NUTRIENT_STATES = ['declared', 'not_declared', 'unreadable', 'ambiguous'] as const;
export type NutrientState = (typeof NUTRIENT_STATES)[number];

export const VISIBILITIES = ['complete', 'partial', 'not_visible'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export type Nutrient = {
  id: NutrientId;
  state: NutrientState;
  value: number | null;
  unit: string | null;
  qualifier: Qualifier;
  evidence: string | null;
};

export type Label = {
  productName: string | null;
  ingredientsVisibility: Visibility;
  analysisVisibility: Visibility;
  ingredients: string[];
  /** 두 번 읽은 결과가 달라 확실하지 않은 원재료 표기. 있을 때만 넣는다. */
  uncertainIngredients?: string[];
  nutrients: Nutrient[];
};

const MAX_INGREDIENTS = 100;
export const MAX_INGREDIENT_LENGTH = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, maxLength) || null;
}

function oneOf<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

// 근거 문구에 같은 숫자가 있어야 표기된 값으로 인정한다. AI가 지어낸 수치를 막는 장치다.
function evidenceHasValue(evidence: string | null, value: number): boolean {
  const numbers = evidence?.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? [];
  return numbers.some((n) => Number(n) === value);
}

function parseNutrient(id: NutrientId, raw: unknown, visibility: Visibility): Nutrient {
  const empty = { id, value: null, unit: null, qualifier: 'unknown' as const };
  const missingState = visibility === 'complete' ? 'not_declared' : 'unreadable';

  if (!isRecord(raw)) return { ...empty, state: missingState, evidence: null };

  const evidence = text(raw.evidence, 200);
  const state = oneOf(NUTRIENT_STATES, raw.state, 'ambiguous');
  if (state === 'not_declared') return { ...empty, state: missingState, evidence };
  if (state !== 'declared') return { ...empty, state, evidence };

  const { value } = raw;
  const unit = text(raw.unit, 20);
  const valid =
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    unit !== null &&
    !(unit === '%' && value > 100) &&
    evidenceHasValue(evidence, value);
  if (!valid) return { ...empty, state: 'ambiguous', evidence };

  return { id, state, value, unit, qualifier: oneOf(QUALIFIERS, raw.qualifier, 'unknown'), evidence };
}

/** 형식이 맞지 않으면 null을 돌려준다. 빠진 값은 0이 아니라 미표기나 판독 불가로 남긴다. */
export function parseLabel(raw: unknown): Label | null {
  if (!isRecord(raw) || !Array.isArray(raw.ingredients) || !Array.isArray(raw.nutrients)) return null;

  const ingredients = raw.ingredients
    .map((item) => text(item, MAX_INGREDIENT_LENGTH))
    .filter((item): item is string => item !== null);
  const uncertain = (Array.isArray(raw.uncertainIngredients) ? raw.uncertainIngredients : [])
    .map((item) => text(item, MAX_INGREDIENT_LENGTH))
    .filter((item): item is string => item !== null);
  const rawNutrients = raw.nutrients.filter(isRecord);

  let ingredientsVisibility = oneOf(VISIBILITIES, raw.ingredientsVisibility, 'not_visible');
  if (ingredients.length === 0) ingredientsVisibility = 'not_visible';
  // 목록이 잘리면 뒤쪽 원료를 확인하지 못한 것이다.
  else if (
    ingredientsVisibility === 'complete' &&
    (ingredients.length > MAX_INGREDIENTS || raw.ingredients.some((v) => typeof v === 'string' && v.trim().length > MAX_INGREDIENT_LENGTH))
  ) {
    ingredientsVisibility = 'partial';
  }
  const analysisVisibility = oneOf(VISIBILITIES, raw.analysisVisibility, 'not_visible');

  return {
    productName: text(raw.productName, 100),
    ingredientsVisibility,
    analysisVisibility,
    ingredients: [...new Set(ingredients)].slice(0, MAX_INGREDIENTS),
    ...(uncertain.length > 0 && { uncertainIngredients: [...new Set(uncertain)].slice(0, MAX_INGREDIENTS) }),
    nutrients: NUTRIENT_IDS.map((id) =>
      parseNutrient(id, rawNutrients.find((n) => n.id === id), analysisVisibility)
    ),
  };
}

export function formatNutrient(nutrient: Nutrient): string {
  switch (nutrient.state) {
    case 'declared': {
      const suffix = { min: ' 이상', max: ' 이하', exact: '', unknown: '' }[nutrient.qualifier];
      return `${nutrient.value}${nutrient.unit}${suffix}`;
    }
    case 'not_declared':
      return '미표기';
    case 'unreadable':
      return '판독 불가';
    case 'ambiguous':
      return '값 확인 필요';
  }
}
