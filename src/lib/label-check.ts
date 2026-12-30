import type { Label, Nutrient, Visibility } from './label.ts';

// 같은 사진을 두 번 읽은 결과를 맞춰 본다.
// AI는 글자가 작거나 흐리면 없는 원료를 지어내고도 끝까지 읽었다고 답한다. 지어낸 글자는 읽을 때마다 달라진다.

export const textKey = (text: string) => text.normalize('NFKC').replace(/[\s\p{P}]/gu, '').toLowerCase();
const joined = (names: string[]) => names.map(textKey).join('');

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** names 가운데 others에 똑같이 없는 것. near는 한두 글자만 다른 표기, missing은 아예 없는 것이다. */
export function compareIngredients(names: string[], others: string[]): { near: string[]; missing: string[] } {
  // 괄호나 쉼표에서 나누는 방식은 읽을 때마다 달라서, 이어 붙인 글에서 찾는다.
  const text = joined(others);
  const keys = others.map(textKey);
  const near: string[] = [];
  const missing: string[] = [];
  for (const name of names) {
    const key = textKey(name);
    if (text.includes(key)) continue;
    (keys.some((other) => distance(key, other) <= Math.floor(key.length / 4)) ? near : missing).push(name);
  }
  return { near, missing };
}

const unitKey = (unit: string | null) => unit?.replace(/\s/g, '').toLowerCase();
export const sameAmount = (a: Nutrient, b: Nutrient) => a.value === b.value && unitKey(a.unit) === unitKey(b.unit);

const VISIBILITY_ORDER: Visibility[] = ['not_visible', 'partial', 'complete'];
const worse = (a: Visibility, b: Visibility) => VISIBILITY_ORDER[Math.min(VISIBILITY_ORDER.indexOf(a), VISIBILITY_ORDER.indexOf(b))];

function checkNutrient(first: Nutrient, second: Nutrient): Nutrient {
  if (first.state !== 'declared' && second.state !== 'declared') return first;
  if (first.state === 'declared' && second.state === 'declared' && sameAmount(first, second)) {
    return first.qualifier === second.qualifier ? first : { ...first, qualifier: 'unknown' };
  }
  return { id: first.id, state: 'ambiguous', value: null, unit: null, qualifier: 'unknown', evidence: first.evidence ?? second.evidence };
}

/**
 * 두 번 다 읽힌 것만 읽은 값으로 두고, 한 번만 읽힌 원재료는 uncertainIngredients로 옮긴다.
 * 두 번째로 읽지 못했으면 원재료를 끝까지 확인했다고 보지 않는다.
 * agreed는 두 결과가 모두 같다는 뜻이다. 다른 이용자와 함께 쓸 자료는 이때만 모은다.
 */
export function checkReadings(first: Label, second: Label | null): { label: Label; agreed: boolean } {
  if (!second) return { label: { ...first, ingredientsVisibility: worse(first.ingredientsVisibility, 'partial') }, agreed: false };

  const a = compareIngredients(first.ingredients, second.ingredients);
  const b = compareIngredients(second.ingredients, first.ingredients);
  const missing = [...a.missing, ...b.missing];
  const uncertain = [...new Set([...missing, ...b.near])];
  const ingredients = first.ingredients.filter((name) => !a.missing.includes(name));
  const visibility = worse(first.ingredientsVisibility, second.ingredientsVisibility);
  const nutrients = first.nutrients.map((n) => checkNutrient(n, second.nutrients.find((other) => other.id === n.id) ?? n));

  const label: Label = {
    productName: first.productName ?? second.productName,
    ingredientsVisibility: ingredients.length === 0 ? 'not_visible' : missing.length > 0 ? 'partial' : visibility,
    analysisVisibility: worse(first.analysisVisibility, second.analysisVisibility),
    ingredients,
    ...(uncertain.length > 0 && { uncertainIngredients: uncertain }),
    nutrients,
  };
  const sameName = first.productName !== null && second.productName !== null && textKey(first.productName) === textKey(second.productName);
  return { label, agreed: sameName && uncertain.length === 0 && nutrients.every((n, i) => n.state === first.nutrients[i].state && n.qualifier === first.nutrients[i].qualifier) };
}
