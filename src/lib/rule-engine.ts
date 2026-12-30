import { formatNutrient, NUTRIENT_NAMES, type Label } from './label.ts';
import { ALLERGENS, type PetProfile } from './profile.ts';
import {
  INGREDIENTS,
  RULE_VERSION,
  RULES,
  type IngredientEntry,
  type Rule,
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
};

export type Assessment = {
  status: Status;
  findings: Finding[];
  ruleVersion: string;
};

// 기획서 4.3의 우선순위. 확실한 위험이 가장 앞서고, 정보 부족은 주의보다 앞선다.
const PRIORITY: Status[] = ['red', 'gray', 'amber', 'green'];

// 한글은 띄어쓰기를 없애고, 영어는 단어 경계를 남긴다.
const normalize = (raw: string) =>
  raw.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').replace(/(?<=[가-힣]) | (?=[가-힣])/g, '').trim();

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
      return profile.allergies.includes(rule.target.id);
  }
}

function evaluate(rule: Rule, label: Label): Finding | null {
  const { check } = rule;

  if (check.kind === 'nutrient_needed') {
    const nutrient = label.nutrients.find((n) => n.id === check.nutrient);
    const name = NUTRIENT_NAMES[check.nutrient];
    const declared = nutrient?.state === 'declared';
    return {
      ruleId: rule.id,
      status: rule.status,
      title: declared ? `${name} ${formatNutrient(nutrient)}, 판정 기준 준비 중` : `${name} 함량을 확인할 수 없음`,
      detail: declared
        ? `${rule.detail} 수의학 검수를 마친 수치 기준이 아직 없어 표시된 값만 보여 드립니다.`
        : `${rule.detail} 제조사나 수의사에게 문의해 주세요.`,
      ingredients: [],
    };
  }

  const entry: IngredientEntry = INGREDIENTS[check.ingredient];
  const matched = (result: MatchResult) => label.ingredients.filter((raw) => matchIngredient(raw, entry) === result);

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
  return null;
}

function checkAvoided(label: Label, profile: PetProfile): Finding[] {
  return profile.avoidIngredients.flatMap((avoid) => {
    const ingredients = label.ingredients.filter((raw) => normalize(raw).includes(normalize(avoid)));
    if (ingredients.length === 0) return [];
    return [{
      ruleId: 'avoid-ingredient',
      status: 'amber' as const,
      title: `피하고 싶은 원료 ${avoid} 포함`,
      detail: '보호자가 등록한 기피 원료입니다.',
      ingredients,
    }];
  });
}

function checkVisibility(label: Label, profile: PetProfile): Finding[] {
  if (label.ingredientsVisibility === 'complete') return [];
  const allergies = profile.allergies.map((id) => ALLERGENS[id]).join(', ');
  const target = allergies ? `위험 원료와 알레르기 원료(${allergies})` : '위험 원료';
  return [{
    ruleId: 'ingredients-not-visible',
    status: 'gray',
    title: label.ingredientsVisibility === 'partial' ? '원재료명이 일부만 보임' : '원재료명을 읽지 못함',
    detail: `${target}가 들어 있는지 끝까지 확인하지 못했습니다. 원재료명 전체가 보이도록 다시 찍어 주세요.`,
    ingredients: [],
  }];
}

export function assess(label: Label, profile: PetProfile, rules: Rule[] = RULES): Assessment {
  const findings = [
    ...rules.filter((rule) => applies(rule, profile)).flatMap((rule) => evaluate(rule, label) ?? []),
    ...checkAvoided(label, profile),
    ...checkVisibility(label, profile),
  ].sort((a, b) => PRIORITY.indexOf(a.status) - PRIORITY.indexOf(b.status));

  return { status: findings[0]?.status ?? 'green', findings, ruleVersion: RULE_VERSION };
}
