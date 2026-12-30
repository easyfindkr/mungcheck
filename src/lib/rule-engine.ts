import { formatNutrient, NUTRIENT_NAMES, type Label } from './label.ts';
import { compareToLimit } from './nutrient-conversion.ts';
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

export type Finding = {
  ruleId: string;
  status: Exclude<Status, 'green'>;
  title: string;
  detail: string;
  /** 근거가 된 원재료 표기 */
  ingredients: string[];
  /** 수치 기준의 출처 */
  reference?: Reference;
};

export type Assessment = {
  status: Status;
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

const UNCERTAIN_DETAIL = '글자가 흐려 읽을 때마다 결과가 달랐습니다. 포장에서 직접 확인하거나 더 가까이 찍어 주세요.';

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
    const base = { ruleId: rule.id, ingredients: [], reference: limit.reference };
    switch (comparison.kind) {
      case 'over':
        return { ...base, status: rule.status, title: `${shown}, 공개 기준을 넘음`, detail: `${comparison.amount}입니다. ${limit.text}` };
      case 'not_over':
        return {
          ...base,
          status: 'gray',
          title: `${shown}, 적합한지 확인 필요`,
          detail: `${comparison.amount}입니다. 표기만으로는 적합하다고 판단할 수 없습니다. ${limit.text}`,
        };
      case 'unknown':
        return { ...base, status: 'gray', title: `${shown}, 기준과 비교할 수 없음`, detail: `${comparison.reason} ${limit.text}` };
    }
  }

  const entry: IngredientEntry = check.kind === 'ingredient' ? INGREDIENTS[check.ingredient] : termsEntry(check.name, check.terms);
  const matched = (result: MatchResult, names = label.ingredients) => names.filter((raw) => matchIngredient(raw, entry) === result);

  const found = matched('found');
  if (found.length > 0) {
    return { ruleId: rule.id, status: rule.status, title: `${entry.name} 포함`, detail: rule.detail, ingredients: found };
  }
  const unclear = matched('unclear');
  if (unclear.length > 0) {
    return {
      ruleId: rule.id,
      status: 'gray',
      title: `${entry.name} 포함 여부가 불분명함`,
      detail: '원재료 이름만으로는 알 수 없습니다. 제조사에 문의해 주세요.',
      ingredients: unclear,
    };
  }
  const uncertain = matched('found', label.uncertainIngredients);
  if (uncertain.length > 0) {
    return { ruleId: rule.id, status: 'gray', title: `${entry.name} 포함 여부가 불분명함`, detail: UNCERTAIN_DETAIL, ingredients: uncertain };
  }
  return null;
}

function checkAvoided(label: Label, profile: PetProfile): Finding[] {
  return profile.avoidIngredients.flatMap((avoid): Finding[] => {
    const contains = (names: string[] = []) => names.filter((raw) => normalize(raw).includes(normalize(avoid)));
    const ingredients = contains(label.ingredients);
    const uncertain = contains(label.uncertainIngredients);
    if (ingredients.length === 0 && uncertain.length > 0) {
      return [{ ruleId: 'avoid-ingredient', status: 'gray', title: `피하고 싶은 원료 ${avoid} 포함 여부가 불분명함`, detail: UNCERTAIN_DETAIL, ingredients: uncertain }];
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
    title: label.ingredientsVisibility === 'partial' ? '원재료명을 끝까지 읽지 못함' : '원재료명을 읽지 못함',
    detail: `${target}가 들어 있는지 끝까지 확인하지 못했습니다. 원재료명이 처음부터 끝까지 크게 보이도록 다시 찍어 주세요.`,
    ingredients: [],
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
    detail: '이 질환에 맞는 제품인지 판단할 수 없습니다. 성분표를 보여 주고 수의사에게 확인하세요.',
    ingredients: [],
  }];
}

export function assess(label: Label, profile: PetProfile, { rules, version }: RuleSet = BUILT_IN_RULES): Assessment {
  const findings = [
    ...rules.filter((rule) => applies(rule, profile)).flatMap((rule) => evaluate(forSuspected(rule, profile), label) ?? []),
    ...checkAvoided(label, profile),
    ...checkVisibility(label, profile),
    ...checkUncoveredConditions(profile, rules),
  ].sort((a, b) => rank(a) - rank(b));

  return { status: findings[0]?.status ?? 'green', findings, ruleVersion: version };
}
