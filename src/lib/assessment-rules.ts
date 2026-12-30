import type { NutrientId } from './label.ts';
import type { AllergenId, ConditionId } from './profile.ts';

// 판독 기준 데이터. 3단계에서 Supabase의 assessment_rules 테이블로 옮긴다.
//
// 수의학 검수 전에는 영양소 수치 기준(예: 지방 몇 % 이상)을 넣지 않는다.
// 질환별 규칙은 "이 항목을 확인해야 한다"까지만 담고, 결과는 항상 확인 필요다.

export const RULE_VERSION = '2026-12-30.1';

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

export type RuleCheck =
  | { kind: 'ingredient'; ingredient: IngredientId }
  | { kind: 'nutrient_needed'; nutrient: NutrientId };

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

const PRD = '기획서 v1.0';
const HANK = 'Hank 요청 2026-12-30';
const FDA_XYLITOL = 'https://www.fda.gov/animal-veterinary/animal-health-literacy/paws-xylitol-toxic-dogs';
const AKC = 'https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns';

const TOXIC_DETAIL = '반려견에게 위험할 수 있는 원료입니다. 이미 먹었다면 바로 동물병원에 문의하세요.';
const UNREVIEWED_TOXIC_DETAIL =
  '반려견에게 해로울 수 있다고 알려진 원료입니다. 먹이기 전에 수의사에게 확인하세요. 이미 먹었다면 동물병원에 문의하세요.';
const ALLERGY_DETAIL = '등록한 알레르기 원료가 원재료명에 있습니다.';

const allergyRule = (id: AllergenId): Rule => ({
  id: `allergy-${id}`,
  target: { kind: 'allergy', id },
  check: { kind: 'ingredient', ingredient: id },
  status: 'red',
  detail: ALLERGY_DETAIL,
  source: HANK,
  reviewedAt: null,
});

export const RULES: Rule[] = [
  { id: 'toxic-xylitol', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'xylitol' }, status: 'red', detail: TOXIC_DETAIL, source: FDA_XYLITOL, reviewedAt: null },
  { id: 'toxic-grape', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'grape' }, status: 'red', detail: TOXIC_DETAIL, source: `${PRD}, ${AKC}`, reviewedAt: null },
  { id: 'toxic-chocolate', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'chocolate' }, status: 'red', detail: TOXIC_DETAIL, source: `${PRD}, ${AKC}`, reviewedAt: null },
  // 기획서의 급여 주의 목록에 없는 원료다. 분류를 정하기 전까지 확인 필요로 둔다.
  { id: 'toxic-allium', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'allium' }, status: 'gray', detail: UNREVIEWED_TOXIC_DETAIL, source: AKC, reviewedAt: null },
  { id: 'toxic-macadamia', target: { kind: 'all' }, check: { kind: 'ingredient', ingredient: 'macadamia' }, status: 'gray', detail: UNREVIEWED_TOXIC_DETAIL, source: AKC, reviewedAt: null },
  allergyRule('chicken'),
  allergyRule('beef'),
  allergyRule('gluten'),
  allergyRule('egg'),
  { id: 'kidney-phosphorus', target: { kind: 'condition', id: 'kidney' }, check: { kind: 'nutrient_needed', nutrient: 'phosphorus' }, status: 'gray', detail: '신장질환이 있으면 인 함량을 확인해야 합니다.', source: HANK, reviewedAt: null },
  { id: 'pancreatitis-fat', target: { kind: 'condition', id: 'pancreatitis' }, check: { kind: 'nutrient_needed', nutrient: 'fat' }, status: 'gray', detail: '췌장염이 있으면 지방 함량을 확인해야 합니다.', source: HANK, reviewedAt: null },
  { id: 'heart-sodium', target: { kind: 'condition', id: 'heart' }, check: { kind: 'nutrient_needed', nutrient: 'sodium' }, status: 'gray', detail: '심장질환이 있으면 나트륨 함량을 확인해야 합니다.', source: PRD, reviewedAt: null },
];
