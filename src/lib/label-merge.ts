import { compareIngredients, sameAmount, textKey } from './label-check.ts';
import { NUTRIENT_NAMES, parseLabel, type Label, type Nutrient, type NutrientId } from './label.ts';

// 못 읽은 부분을 한 장 더 찍었을 때 앞의 결과와 합친다. 두 사진의 값이 다르면 스스로 고르지 않고 보호자에게 묻는다.

/** 다시 찍거나 직접 적어야 하는 부분. 모두 읽었으면 빈 목록이다. */
export function missingParts(label: Label): string[] {
  const parts: string[] = [];
  if (!label.productName) parts.push('제품명');
  if (label.ingredientsVisibility !== 'complete') parts.push(label.ingredients.length > 0 ? '원재료명 일부' : '원재료명');
  if (label.analysisVisibility === 'not_visible') parts.push('등록성분량');
  else {
    const unread = label.nutrients.filter((n) => n.state === 'unreadable' || n.state === 'ambiguous').map((n) => NUTRIENT_NAMES[n.id]);
    if (unread.length > 0) parts.push(`성분 수치(${unread.join(', ')})`);
    else if (label.analysisVisibility === 'partial') parts.push('등록성분량 일부');
  }
  return parts;
}

export type Comparison = {
  /** 두 사진의 제품명이 서로 다름 */
  nameDiffers: boolean;
  /** 한쪽에만 있는 원재료. 보호자가 포장에 있는지 확인한다. */
  extras: string[];
  conflicts: { id: NutrientId; first: Nutrient; second: Nutrient }[];
  /** 새 사진에서 처음 읽은 수치 */
  added: Nutrient[];
  /** 한쪽 사진에서 원재료를 끝까지 읽음 */
  complete: boolean;
  /** 새 사진에서 얻은 것이 하나라도 있음 */
  useful: boolean;
};

/** 원재료를 끝까지 읽은 사진을 바탕으로 삼는다. */
const order = (first: Label, second: Label) => (first.ingredientsVisibility !== 'complete' && second.ingredientsVisibility === 'complete' ? [second, first] : [first, second]);
const pairs = (first: Label, second: Label) => first.nutrients.map((n) => [n, second.nutrients.find((other) => other.id === n.id) ?? n]);

export function compareLabels(first: Label, second: Label): Comparison {
  const [base, other] = order(first, second);
  const declared = pairs(first, second).filter(([, b]) => b.state === 'declared');
  const conflicts = declared.filter(([a, b]) => a.state === 'declared' && !sameAmount(a, b)).map(([a, b]) => ({ id: a.id, first: a, second: b }));
  const added = declared.filter(([a]) => a.state !== 'declared').map(([, b]) => b);
  const extras = compareIngredients(other.ingredients, base.ingredients).missing;
  const nameDiffers = first.productName !== null && second.productName !== null && textKey(first.productName) !== textKey(second.productName);
  return {
    nameDiffers,
    extras,
    conflicts,
    added,
    complete: base.ingredientsVisibility === 'complete',
    useful:
      nameDiffers || conflicts.length > 0 || added.length > 0 || base !== first || extras.length > 0 ||
      (!first.productName && second.productName !== null) ||
      (first.analysisVisibility !== 'complete' && second.analysisVisibility === 'complete'),
  };
}

export type MergeChoices = {
  name: 'first' | 'second';
  /** neither는 둘 다 맞지 않거나 모르겠다는 뜻이다. */
  nutrients: Partial<Record<NutrientId, 'first' | 'second' | 'neither'>>;
  /** 포장에 없다고 뺀 원재료 */
  dropped: string[];
  /** 합친 목록이 포장의 원재료 전부라고 보호자가 확인함 */
  ingredientsComplete: boolean;
};

const STATE_ORDER = ['declared', 'ambiguous', 'not_declared', 'unreadable'];

export function mergeLabels(first: Label, second: Label, choices: MergeChoices): Label {
  const [base, other] = order(first, second);
  const { extras, complete } = compareLabels(first, second);
  const ingredients = [...base.ingredients, ...extras.filter((name) => !choices.dropped.includes(name))];
  const finished = complete || choices.ingredientsComplete;

  const nutrients = pairs(first, second).map(([a, b]): Nutrient => {
    if (a.state === 'declared' && b.state === 'declared') {
      if (sameAmount(a, b)) return a.qualifier === 'unknown' ? b : a;
      const pick = choices.nutrients[a.id];
      if (pick === 'first') return a;
      if (pick === 'second') return b;
      return { id: a.id, state: 'ambiguous', value: null, unit: null, qualifier: 'unknown', evidence: a.evidence };
    }
    return STATE_ORDER.indexOf(b.state) < STATE_ORDER.indexOf(a.state) ? b : a;
  });

  // 한두 글자만 다른 표기와, 끝까지 읽지 못했을 때 한 번만 읽힌 표기는 확실하지 않은 것으로 남긴다.
  const unsure = [
    ...compareIngredients(other.ingredients, base.ingredients).near,
    ...(base.uncertainIngredients ?? []),
    ...(complete ? [] : (other.uncertainIngredients ?? [])),
  ];
  const { near, missing } = compareIngredients(unsure, ingredients);
  const either = (key: 'ingredientsVisibility' | 'analysisVisibility') =>
    [first[key], second[key]].includes('complete') ? 'complete' : [first[key], second[key]].includes('partial') ? 'partial' : 'not_visible';

  return parseLabel({
    productName: (choices.name === 'second' ? second.productName : first.productName) ?? first.productName ?? second.productName,
    ingredientsVisibility: finished ? 'complete' : 'partial',
    analysisVisibility: either('analysisVisibility'),
    ingredients,
    uncertainIngredients: choices.ingredientsComplete ? [] : [...near, ...missing],
    nutrients,
  })!;
}
