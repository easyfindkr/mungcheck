import type { NutrientId } from './label.ts';
import type { AllergenId, ConditionId } from './profile.ts';

// 판독 기준의 형식과 기본 규칙. 실제 판정에는 Supabase의 assessment_rules를 쓰고(rule-store.ts),
// 여기 있는 RULES는 DB를 읽지 못하거나 DB에서 줄이 지워졌을 때 쓴다.
//
// 질환별 수치는 공개 자료의 값이며 수의학 검수를 받지 않았다.
// Hank 결정(2026-12-30): 공개 기준을 넘을 때만 출처와 함께 주의로 표시하고,
// 나머지는 확인 필요로 둔다. 수치가 기준보다 낮다는 이유로 녹색 판정을 내리지 않는다.
// 근거 정리: https://claude.ai/artifact/R8YFqP8xH8MdEDDqmYUd8H

const RULE_VERSION = '2026-12-30.5';

export type Status = 'red' | 'gray' | 'amber' | 'green';

/** 원료 사전. rule-engine.ts의 normalize()를 거친 원재료명에 대조한다. */
export type IngredientEntry = {
  name: string;
  match: RegExp;
  /** 글자는 겹치지만 다른 원료. 대조하기 전에 지운다. */
  ignore?: RegExp;
  /** 해당 원료가 섞였을 수 있지만 표기만으로는 알 수 없는 이름 */
  unclear?: RegExp;
};

// 돼지육분처럼 동물이 적혀 있으면 불분명한 원료가 아니다.
const UNCLEAR_MEAT = /(?<!돼지|돈|오리|연어|생선|어)(?:육분|육골분|부산물)|동물성|육류|축육|\bmeat\b/;

export const INGREDIENTS = {
  xylitol: { name: '자일리톨', match: /자일리톨|크실리톨|자작나무당|xylitol|birch sugar|wood sugar|birch bark extract|\be ?967\b/ },
  grape: { name: '포도·건포도', match: /포도|\bgrapes?\b|\braisins?\b/, ignore: /포도당|포도씨|grape ?seed/ },
  chocolate: { name: '초콜릿·카카오', match: /초콜릿|초콜렛|초코|카카오|코코아|chocolate|\bcocoa\b|\bcacao\b/ },
  allium: { name: '양파·마늘류', match: /양파|마늘|대파|쪽파|부추|\bonions?\b|\bgarlic\b|\bleeks?\b|\bchives?\b/ },
  macadamia: { name: '마카다미아', match: /마카다미아|macadamia/ },
  chicken: {
    name: '닭고기',
    match: /닭|계육|치킨|chicken/,
    unclear: new RegExp(`${UNCLEAR_MEAT.source}|가금|\\bpoultry\\b`),
  },
  beef: {
    name: '소고기',
    match: /소고기|쇠고기|소간|소폐|소심장|소가죽|우육|우피|우지|우골|사골|송아지|비프|\bbeef\b|\bveal\b/,
    unclear: UNCLEAR_MEAT,
  },
  gluten: {
    name: '글루텐',
    match: /글루텐|소맥|보리|호밀|밀가루|통밀|밀단백|밀기울|밀전분|^밀(?=$|\()|\bgluten\b|\bwheat|\bbarley\b|\brye\b/,
    ignore: /옥수수글루텐|콘글루텐|corn gluten|보리지|보리새우/,
    unclear: /귀리|오트밀|곡류|곡물|\boats?\b|\boatmeal\b|\bcereals?\b/,
  },
  egg: { name: '달걀', match: /달걀|계란|난백|난황|전란|\beggs?\b/ },
} as const satisfies Record<string, IngredientEntry>;
export type IngredientId = keyof typeof INGREDIENTS;

export type RuleTarget =
  | { kind: 'all' }
  | { kind: 'condition'; id: ConditionId }
  | { kind: 'allergy'; id: AllergenId };

/** 공개 자료의 기준. over는 이 값부터 기준을 벗어난 것으로 볼지, 이 값을 넘어야 볼지를 뜻한다. */
export type NutrientLimit = {
  basis: 'mg_per_100kcal' | 'dry_matter_percent';
  value: number;
  over: 'at_or_above' | 'above';
  /** 보호자에게 보여 줄 기준 설명 */
  text: string;
  reference: Reference;
};

export type Reference = { name: string; url: string };

export type RuleCheck =
  | { kind: 'ingredient'; ingredient: IngredientId }
  /** 원료 사전에 없는 원료. 낱말이 원재료명에 들어 있는지 본다. */
  | { kind: 'ingredient_terms'; name: string; terms: string[] }
  | { kind: 'nutrient_limit'; nutrient: NutrientId; limit: NutrientLimit };

export type Rule = {
  id: string;
  target: RuleTarget;
  check: RuleCheck;
  status: Exclude<Status, 'green'>;
  /** 보호자에게 보여 줄 설명 */
  detail: string;
  source: string;
  /** 수의학 검수 날짜. 아직 검수한 규칙이 없다. */
  reviewedAt: string | null;
};

/** version은 어떤 기준으로 판정했는지 남기는 값이다. */
export type RuleSet = { rules: Rule[]; version: string };

const PRD = '기획서 v1.0';
const DECISION = '제품 책임자 결정 2026-12-30';
const OWNER = '제품 책임자 요청 2026-12-30';
const FDA_XYLITOL = 'https://www.fda.gov/animal-veterinary/animal-health-literacy/paws-xylitol-toxic-dogs';
const AKC = 'https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns';

const TUFTS_KIDNEY: Reference = { name: 'Tufts 수의영양', url: 'https://sites.tufts.edu/petfoodology/?p=9316' };
const TUFTS_HEART: Reference = {
  name: 'Tufts 심장',
  url: 'https://vet.tufts.edu/foster-hospital-small-animals/specialty-services/cardiology/heartsmart/heart-disease-nutrition',
};
const PURINA: Reference = {
  name: 'Purina Institute',
  url: 'https://www.purinainstitute.com/sites/default/files/2022-03/Chronic-Pancreatitis-in-Dogs.pdf',
};

/** 결과 화면 아래에 적는 출처. 규칙의 출처를 바꾸면 함께 고친다. */
export const PUBLIC_SOURCES: Reference[] = [
  { ...TUFTS_KIDNEY, name: 'Tufts 수의영양 (신장질환)' },
  { ...TUFTS_HEART, name: 'Tufts 동물병원 (심장질환)' },
  { ...PURINA, name: 'Purina Institute (췌장염)' },
  { name: 'FDA (자일리톨)', url: FDA_XYLITOL },
  { name: 'AKC (유해 원료)', url: AKC },
];

const TOXIC_DETAIL = '반려견에게 위험할 수 있는 원료입니다. 이미 먹었다면 바로 동물병원에 문의하세요.';
const UNREVIEWED_TOXIC_DETAIL =
  '반려견에게 해로울 수 있다고 알려진 원료입니다. 이미 먹었다면 동물병원에 문의하세요.';
const ALLERGY_DETAIL = '등록한 알레르기 원료가 원재료명에 있습니다.';

const allergyRule = (id: AllergenId): Rule => ({
  id: `allergy-${id}`,
  target: { kind: 'allergy', id },
  check: { kind: 'ingredient', ingredient: id },
  status: 'red',
  detail: ALLERGY_DETAIL,
  source: OWNER,
  reviewedAt: null,
});

const limitRule = (condition: ConditionId, nutrient: NutrientId, limit: NutrientLimit): Rule => ({
  id: `${condition}-${nutrient}`,
  target: { kind: 'condition', id: condition },
  check: { kind: 'nutrient_limit', nutrient, limit },
  status: 'amber',
  detail: limit.text,
  source: limit.reference.url,
  reviewedAt: null,
});

export const RULES: Rule[] = [
  { id: 'toxic-xylitol', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'xylitol' }, status: 'red', detail: TOXIC_DETAIL, source: FDA_XYLITOL, reviewedAt: null },
  { id: 'toxic-grape', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'grape' }, status: 'red', detail: TOXIC_DETAIL, source: `${PRD}, ${AKC}`, reviewedAt: null },
  { id: 'toxic-chocolate', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'chocolate' }, status: 'red', detail: TOXIC_DETAIL, source: `${PRD}, ${AKC}`, reviewedAt: null },
  // 제품 책임자 결정(2026-12-30)으로 급여 주의
  {
    id: 'toxic-onion-garlic',
    target: { kind: 'all' },
    check: { kind: 'ingredient_terms', name: '양파·마늘', terms: ['양파', '어니언', '마늘', '갈릭', 'onion', 'onions', 'garlic'] },
    status: 'red',
    detail: TOXIC_DETAIL,
    source: `${DECISION}, ${AKC}`,
    reviewedAt: null,
  },
  // 기획서의 급여 주의 목록에 없는 원료다. 분류를 정하기 전까지 확인 필요로 둔다.
  {
    id: 'toxic-allium',
    target: { kind: 'all' },
    check: { kind: 'ingredient_terms', name: '대파·부추류', terms: ['대파', '쪽파', '부추', 'leek', 'leeks', 'chive', 'chives'] },
    status: 'gray',
    detail: UNREVIEWED_TOXIC_DETAIL,
    source: AKC,
    reviewedAt: null,
  },
  { id: 'toxic-macadamia', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'macadamia' }, status: 'red', detail: TOXIC_DETAIL, source: `${DECISION}, ${AKC}`, reviewedAt: null },
  allergyRule('chicken'),
  allergyRule('beef'),
  allergyRule('gluten'),
  allergyRule('egg'),
  limitRule('kidney', 'phosphorus', {
    basis: 'mg_per_100kcal',
    value: 150,
    over: 'at_or_above',
    text: '신장질환 간식 공개 기준은 100kcal당 인 150mg 미만입니다.',
    reference: TUFTS_KIDNEY,
  }),
  limitRule('kidney', 'sodium', {
    basis: 'mg_per_100kcal',
    value: 100,
    over: 'at_or_above',
    text: '신장질환 간식 공개 기준은 100kcal당 나트륨 100mg 미만입니다.',
    reference: TUFTS_KIDNEY,
  }),
  limitRule('heart', 'sodium', {
    basis: 'mg_per_100kcal',
    value: 100,
    over: 'at_or_above',
    text: '심장질환 공개 기준은 100kcal당 나트륨 100mg 미만입니다. 약을 숨겨 먹이는 간식에 대한 수치입니다.',
    reference: TUFTS_HEART,
  }),
  // MSD 수의 매뉴얼은 20g/1,000kcal 미만으로 더 엄격하다. 어느 쪽을 쓸지는 수의사와 협의한다.
  limitRule('pancreatitis', 'fat', {
    basis: 'dry_matter_percent',
    value: 15,
    over: 'above',
    text: '췌장염 공개 기준 중 Purina의 수분 제외 지방 15% 이하를 적용했습니다. MSD 수의 매뉴얼은 이보다 엄격합니다.',
    reference: PURINA,
  }),
];

export const BUILT_IN_RULES: RuleSet = { rules: RULES, version: RULE_VERSION };
