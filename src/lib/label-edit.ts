import {
  formatNutrient,
  MAX_INGREDIENT_LENGTH,
  parseLabel,
  type Label,
  type Nutrient,
  type NutrientId,
  type Qualifier,
} from './label.ts';

// 보호자가 읽은 값을 고칠 때 쓰는 변환. 고치지 않은 값은 읽은 그대로 둔다.

export type LabelDraft = {
  productName: string;
  nutrients: Record<NutrientId, string>;
  ingredients: string;
  /** 원재료명을 끝까지 적었는지 보호자가 확인함 */
  ingredientsComplete: boolean;
  /** 비워 둔 항목은 포장에도 없다고 보호자가 확인함 */
  analysisComplete: boolean;
};

// 포장에 흔히 적는 방식. 읽은 값에 이상, 이하가 있으면 그쪽을 따른다.
const USUAL_QUALIFIER: Record<NutrientId, Qualifier> = {
  protein: 'min',
  fat: 'min',
  fiber: 'max',
  ash: 'max',
  moisture: 'max',
  calcium: 'min',
  phosphorus: 'min',
  sodium: 'unknown',
  calories: 'unknown',
};

/** 고친 값에 적용할 단위와 이상, 이하 */
export function editBasis(nutrient: Nutrient): { unit: string; qualifier: Qualifier } {
  if (nutrient.state === 'declared' && nutrient.unit) return { unit: nutrient.unit, qualifier: nutrient.qualifier };
  return { unit: nutrient.id === 'calories' ? 'kcal/100g' : '%', qualifier: USUAL_QUALIFIER[nutrient.id] };
}

export function toDraft(label: Label): LabelDraft {
  return {
    productName: label.productName ?? '',
    nutrients: Object.fromEntries(label.nutrients.map((n) => [n.id, n.value === null ? '' : String(n.value)])) as LabelDraft['nutrients'],
    ingredients: label.ingredients.join(', '),
    ingredientsComplete: label.ingredientsVisibility === 'complete',
    analysisComplete: label.analysisVisibility === 'complete',
  };
}

/** 괄호 안의 쉼표에서는 나누지 않는다. 괄호가 맞지 않거나 너무 길면 모든 쉼표에서 나눈다. */
export function splitIngredients(text: string): string[] {
  const clean = (items: string[]) => items.map((v) => v.trim()).filter(Boolean);
  const items = [''];
  let depth = 0;
  for (const char of text) {
    if ('([{（'.includes(char)) depth++;
    else if (')]}）'.includes(char)) depth--;
    if (depth < 0) break;
    if (char === '\n' || (depth === 0 && ',、，'.includes(char))) items.push('');
    else items[items.length - 1] += char;
  }
  const result = clean(items);
  if (depth !== 0 || result.some((v) => v.length > MAX_INGREDIENT_LENGTH)) return clean(text.split(/[,、，\n]/));
  return result;
}

function parseValue(raw: string, unit: string): number | null {
  const text = raw.trim().replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1');
  if (!/^\d{1,6}(?:\.\d{1,4})?$/.test(text)) return null;
  const value = Number(text);
  return unit === '%' && value > 100 ? null : value;
}

export type EditResult = { ok: true; label: Label } | { ok: false; invalid: NutrientId[] };

export function applyDraft(label: Label, draft: LabelDraft): EditResult {
  const before = toDraft(label);
  const invalid: NutrientId[] = [];

  const nutrients = label.nutrients.map((n): Nutrient => {
    const raw = draft.nutrients[n.id];
    const confirmedBlank = draft.analysisComplete && !before.analysisComplete && !raw.trim();
    if (raw.trim() === before.nutrients[n.id] && !confirmedBlank) return n;
    if (!raw.trim()) return { id: n.id, state: 'not_declared', value: null, unit: null, qualifier: 'unknown', evidence: null };

    const { unit, qualifier } = editBasis(n);
    const value = parseValue(raw, unit);
    if (value === null) {
      invalid.push(n.id);
      return n;
    }
    const edited: Nutrient = { id: n.id, state: 'declared', value, unit, qualifier, evidence: null };
    return { ...edited, evidence: `보호자 입력: ${formatNutrient(edited)}` };
  });
  if (invalid.length > 0) return { ok: false, invalid };

  const ingredients = draft.ingredients.trim() === before.ingredients.trim() ? label.ingredients : splitIngredients(draft.ingredients);
  const unfinished = label.ingredientsVisibility === 'complete' ? 'partial' : label.ingredientsVisibility;
  const checked = draft.ingredientsComplete && (!before.ingredientsComplete || ingredients !== label.ingredients);
  const next = parseLabel({
    ...label,
    productName: draft.productName,
    ingredients,
    uncertainIngredients: checked ? [] : label.uncertainIngredients,
    analysisVisibility: draft.analysisComplete ? 'complete' : label.analysisVisibility,
    // 직접 적은 원재료가 있는데 끝까지 적었다고 확인하지 않았으면 일부만 본 것이다.
    ingredientsVisibility: draft.ingredientsComplete ? 'complete' : ingredients.length > 0 ? 'partial' : unfinished,
    nutrients,
  });
  return next ? { ok: true, label: next } : { ok: false, invalid: [] };
}
