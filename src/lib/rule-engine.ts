import { formatNutrient, NUTRIENT_NAMES, type Label } from './label.ts';
import { compareToLimit, type Gap } from './nutrient-conversion.ts';
import { ALLERGENS, CONDITIONS, type PetProfile } from './profile.ts';
import {
  BUILT_IN_RULES,
  INGREDIENTS,
  type IngredientEntry,
  type Reference,
  type Rule,
  type RuleSet,
  type Status,
} from './assessment-rules.ts';

// 판독 엔진. AI를 호출하지 않고 성분표, 반려견 정보, 판독 기준만 비교한다.

/** 확인 필요가 나온 이유. 결과 맨 위의 설명을 고르는 데 쓴다. */
type Cause =
  | { kind: 'harmful' | 'unread' | 'unclear' }
  | { kind: 'no_rule'; conditions: string[] }
  | { kind: 'nutrient'; gap: Gap['cause']; condition: string };

export type Finding = {
  ruleId: string;
  status: Exclude<Status, 'green'>;
  title: string;
  detail: string;
  /** 근거가 된 원재료 표기 */
  ingredients: string[];
  /** 눌러야 보이는 기준 설명 */
  more?: string;
  /** 수치 기준의 출처 */
  reference?: Reference;
  cause?: Cause;
  /** 질환 기준과 견준 성분 */
  compared?: { condition: string; nutrient: string };
};

export type Assessment = {
  status: Status;
  /** 확인 필요일 때 무엇이 부족한지 알리는 설명 */
  summary?: string;
  findings: Finding[];
  ruleVersion: string;
};

// 기획서 4.3에 따라 급여 주의, 확인 필요, 주의 순서다.
// 다만 질환별 공개 기준을 넘은 주의는 다른 항목이 미표기라는 이유로 가려지지 않게 확인 필요보다 앞에 둔다.
function rank(finding: Finding): number {
  if (finding.status === 'red') return 0;
  if (finding.status === 'amber' && finding.reference) return 1;
  return finding.status === 'gray' ? 2 : 3;
}

// 한글은 띄어쓰기를 없애고, 영어는 단어 경계를 남긴다.
const normalize = (raw: string) =>
  raw.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').replace(/(?<=[가-힣]) | (?=[가-힣])/g, '').trim();

/** 낱말 목록을 원료 사전과 같은 형식으로 바꾼다. 영어는 낱말 단위로, 한글은 일부만 같아도 찾는다. */
function termsEntry(name: string, terms: string[]): IngredientEntry {
  const patterns = terms.map((term) => {
    const text = normalize(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return /^[a-z].*[a-z]$/.test(text) ? `\\b${text}\\b` : text;
  });
  return { name, match: new RegExp(patterns.join('|')) };
}

const UNCERTAIN_DETAIL = '글자가 흐려 읽을 때마다 결과가 달랐어요. 포장에서 직접 확인하거나 더 가까이 찍어 주세요.';

type MatchResult = 'found' | 'unclear' | 'none';

function matchIngredient(raw: string, entry: IngredientEntry): MatchResult {
  let name = normalize(raw);
  if (entry.ignore) name = name.replace(new RegExp(entry.ignore, 'g'), '');
  // "자일리톨 무첨가"처럼 바로 뒤에서 부정한 표기는 포함으로 보지 않는다.
  name = name.replace(new RegExp(`(?:${entry.match.source})[- ]?(?:무첨가|미첨가|불포함|프리|free)`, 'g'), '');
  if (entry.match.test(name)) return 'found';
  return entry.unclear?.test(name) ? 'unclear' : 'none';
}

function applies(rule: Rule, profile: PetProfile): boolean {
  switch (rule.target.kind) {
    case 'all':
      return true;
    case 'condition':
      return profile.conditions.includes(rule.target.id);
    case 'allergy':
      return profile.allergies.includes(rule.target.id) || profile.suspectedAllergies.includes(rule.target.id);
  }
}

/** 의심만 되는 알레르기 원료는 급여 주의가 아니라 주의로 낮춘다. */
function forSuspected(rule: Rule, profile: PetProfile): Rule {
  if (rule.target.kind !== 'allergy' || profile.allergies.includes(rule.target.id)) return rule;
  return { ...rule, status: 'amber', detail: '알레르기가 의심된다고 등록한 원료가 원재료명에 있습니다.' };
}

function evaluate(rule: Rule, label: Label): Finding | null {
  const { check } = rule;

  if (check.kind === 'nutrient_limit') {
    const { nutrient: id, limit } = check;
    const nutrient = label.nutrients.find((n) => n.id === id);
    const shown = nutrient?.state === 'declared' ? `${NUTRIENT_NAMES[id]} ${formatNutrient(nutrient)}` : NUTRIENT_NAMES[id];
    const comparison = compareToLimit(label, id, limit);
    const name = NUTRIENT_NAMES[id];
    const condition = rule.target.kind === 'condition' ? CONDITIONS[rule.target.id] : '';
    const base = { ruleId: rule.id, ingredients: [], reference: limit.reference, compared: { condition, nutrient: name } };
    if (comparison.kind === 'over') {
      return { ...base, status: rule.status, title: `${shown}, 공개 기준을 넘음`, detail: `계산하면 ${comparison.amount}입니다.`, more: limit.text };
    }
    if (comparison.kind === 'unknown') {
      const { cause, title, detail } = comparison.gap;
      return { ...base, status: 'gray', title: `${name}: ${title}`, detail, more: limit.text, cause: { kind: 'nutrient', gap: cause, condition } };
    }
    return {
      ...base,
      status: 'gray',
      title: `${name}: 괜찮은 양인지 알 수 없어요`,
      detail:
        nutrient?.qualifier === 'min'
          ? `적힌 값은 공개 기준을 넘지 않지만, ${formatNutrient(nutrient)}이라고만 적혀 있어 실제로는 더 많을 수 있어요.`
          : '적힌 값은 공개 기준을 넘지 않지만, 이것만으로 먹여도 된다고 볼 수는 없어요.',
      more: `계산하면 ${comparison.amount}입니다. ${limit.text}`,
      cause: { kind: 'nutrient', gap: 'vague', condition },
    };
  }

  const entry: IngredientEntry = check.kind === 'ingredient' ? INGREDIENTS[check.ingredient] : termsEntry(check.name, check.terms);
  const matched = (result: MatchResult, names = label.ingredients) => names.filter((raw) => matchIngredient(raw, entry) === result);

  const found = matched('found');
  if (found.length > 0) {
    return { ruleId: rule.id, status: rule.status, title: `${entry.name} 포함`, detail: rule.detail, ingredients: found, ...(rule.status === 'gray' && { cause: { kind: 'harmful' } }) };
  }
  const unclear = matched('unclear');
  if (unclear.length > 0) {
    return {
      ruleId: rule.id,
      status: 'gray',
      title: `${entry.name}: 들어 있는지 알 수 없어요`,
      detail: '원재료 이름만으로는 알 수 없어요. 제조사에 물어봐 주세요.',
      ingredients: unclear,
      cause: { kind: 'unclear' },
    };
  }
  const uncertain = matched('found', label.uncertainIngredients);
  if (uncertain.length > 0) {
    return { ruleId: rule.id, status: 'gray', title: `${entry.name}: 들어 있는지 알 수 없어요`, detail: UNCERTAIN_DETAIL, ingredients: uncertain, cause: { kind: 'unread' } };
  }
  return null;
}

function checkAvoided(label: Label, profile: PetProfile): Finding[] {
  return profile.avoidIngredients.flatMap((avoid): Finding[] => {
    const contains = (names: string[] = []) => names.filter((raw) => normalize(raw).includes(normalize(avoid)));
    const ingredients = contains(label.ingredients);
    const uncertain = contains(label.uncertainIngredients);
    if (ingredients.length === 0 && uncertain.length > 0) {
      return [{ ruleId: 'avoid-ingredient', status: 'gray', title: `피하고 싶은 원료 ${avoid}: 들어 있는지 알 수 없어요`, detail: UNCERTAIN_DETAIL, ingredients: uncertain, cause: { kind: 'unread' } }];
    }
    if (ingredients.length === 0) return [];
    return [{
      ruleId: 'avoid-ingredient',
      status: 'amber',
      title: `피하고 싶은 원료 ${avoid} 포함`,
      detail: '보호자가 등록한 기피 원료입니다.',
      ingredients,
    }];
  });
}

function checkVisibility(label: Label, profile: PetProfile): Finding[] {
  if (label.ingredientsVisibility === 'complete') return [];
  const allergies = [...profile.allergies, ...profile.suspectedAllergies].map((id) => ALLERGENS[id]).join(', ');
  const target = allergies ? `위험 원료와 알레르기 원료(${allergies})` : '위험 원료';
  return [{
    ruleId: 'ingredients-not-visible',
    status: 'gray',
    title: label.ingredientsVisibility === 'partial' ? '원재료명을 끝까지 읽지 못했어요' : '원재료명을 읽지 못했어요',
    detail: `${target}가 들어 있는지 끝까지 확인하지 못했어요. 원재료명이 처음부터 끝까지 크게 보이도록 다시 찍어 주세요.`,
    ingredients: [],
    cause: { kind: 'unread' },
  }];
}

/** 판정 기준이 없는 질환이 있으면 주의사항 없음으로 보이지 않게 한다. */
function checkUncoveredConditions(profile: PetProfile, rules: Rule[]): Finding[] {
  // 원료 규칙만 있는 질환은 수치를 비교하지 못하므로 기준이 있다고 보지 않는다.
  const covered = (id: string) => rules.some(({ target, check }) => target.kind === 'condition' && target.id === id && check.kind === 'nutrient_limit');
  const names = [...profile.conditions.filter((id) => !covered(id)).map((id) => CONDITIONS[id]), ...profile.otherConditions];
  if (names.length === 0) return [];
  return [{
    ruleId: 'condition-without-rule',
    status: 'gray',
    title: `아직 판정 기준이 없는 질환: ${names.join(', ')}`,
    detail: '이 질환에 맞는 제품인지 판단할 수 없어요. 수의사에게 성분표를 보여 주고 확인해 주세요.',
    ingredients: [],
    cause: { kind: 'no_rule', conditions: names },
  }];
}

/** 가장 먼저 해결할 이유 하나를 고른다. 나머지는 아래 목록에 나온다. */
function summarizeGaps(findings: Finding[]): string {
  const causes = findings.flatMap(({ cause }) => cause ?? []);
  const has = (kind: Cause['kind']) => causes.some((c) => c.kind === kind);
  const nutrients = causes.flatMap((c) => (c.kind === 'nutrient' ? [c] : []));
  const conditions = [...new Set(nutrients.map((c) => c.condition))].join(', ');

  if (has('harmful')) return '반려견에게 해로울 수 있다고 알려진 원료가 들어 있어요. 먹이기 전에 수의사에게 확인해 주세요.';
  if (has('unread') || nutrients.some((c) => c.gap === 'unread')) return '사진에서 읽지 못한 부분이 있어요. 포장에서 직접 확인하거나 더 잘 보이게 다시 찍어 주세요.';
  if (nutrients.some((c) => c.gap === 'missing')) return `${conditions}에 중요한 정보가 포장에 없어요. 제조사나 수의사에게 확인해 주세요.`;
  if (nutrients.length > 0) return `포장에 적힌 정보만으로는 ${conditions}에 괜찮은지 알 수 없어요. 수의사에게 확인해 주세요.`;
  if (has('no_rule')) return '등록한 질환에 맞는지 판단할 기준이 아직 없어요. 수의사에게 확인해 주세요.';
  return '원재료 이름만으로는 알 수 없는 원료가 있어요. 제조사에 확인해 주세요.';
}

export function assess(label: Label, profile: PetProfile, { rules, version }: RuleSet = BUILT_IN_RULES): Assessment {
  const findings = [
    ...rules.filter((rule) => applies(rule, profile)).flatMap((rule) => evaluate(forSuspected(rule, profile), label) ?? []),
    ...checkAvoided(label, profile),
    ...checkVisibility(label, profile),
    ...checkUncoveredConditions(profile, rules),
  ].sort((a, b) => rank(a) - rank(b));

  const status = findings[0]?.status ?? 'green';
  return { status, ...(status === 'gray' && { summary: summarizeGaps(findings) }), findings, ruleVersion: version };
}
