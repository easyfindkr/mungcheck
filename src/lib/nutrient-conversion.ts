import { formatNutrient, type Label, type Nutrient, type NutrientId } from './label.ts';
import type { NutrientLimit } from './assessment-rules.ts';

// 라벨 수치를 공개 기준의 단위로 바꾼다. 표기되지 않은 값이나 열량은 추정하지 않는다.

const round = (n: number) => Number(n.toFixed(6));
const unitOf = (n: Nutrient) => (n.unit ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace('/1kg', '/kg');

/** 이미 수분을 뺀 값으로 표기했으면 다시 환산할 수 없다. */
export const isDryMatter = (n: Nutrient) => /건물|dry ?matter|\bdm\b/i.test(n.evidence ?? '');

function toPercent(n: Nutrient): number | null {
  if (n.value === null || isDryMatter(n)) return null;
  const divisor = { '%': 1, 'g/100g': 1, 'mg/100g': 1000, 'g/kg': 10, 'mg/kg': 10000, ppm: 10000 }[unitOf(n)];
  return divisor ? n.value / divisor : null;
}

function kcalPer100g(n: Nutrient): number | null {
  if (n.value === null) return null;
  const factor = { 'kcal/100g': 1, 'kcal/kg': 0.1, 'kcal/g': 100 }[unitOf(n)];
  const kcal = factor ? n.value * factor : 0;
  // 순수한 지방도 100g에 900kcal 안팎이다. 벗어나면 잘못 읽은 값이다.
  return kcal > 0 && kcal <= 950 ? kcal : null;
}

const declared = (label: Label, id: NutrientId) => label.nutrients.find((n) => n.id === id && n.state === 'declared');

/**
 * 비교하지 못한 이유. missing은 포장에 없는 정보, vague는 적혀 있어도 정확하지 않은 정보, unread는 사진에서 읽지 못한 정보다.
 */
export type Gap = { cause: 'missing' | 'vague' | 'unread'; title: string; detail: string };
type Converted = { kind: 'amount'; amount: number; text: string } | { kind: 'unknown'; gap: Gap };

const UNKNOWN_AMOUNT = '정확한 양을 알 수 없어요';
const NOT_COMPARABLE = '많은지 적은지 알 수 없어요';
const absent = (label: Label, id: NutrientId) => (label.nutrients.find((n) => n.id === id)?.state ?? 'not_declared') === 'not_declared';

/** 함량은 있지만 계산에 필요한 다른 값(열량, 수분)이 없을 때 */
function gapFrom(label: Label, nutrient: Nutrient, other: { id: NutrientId; name: string }): Gap {
  const shown = formatNutrient(nutrient);
  const missing = absent(label, other.id);
  const why = missing
    ? `${other.name} 적혀 있지 않아`
    : declared(label, other.id)
      ? `${other.name} 적힌 방식이 달라`
      : `${other.name} 사진에서 읽히지 않아`;
  const cause = missing ? 'missing' : declared(label, other.id) ? 'vague' : 'unread';
  if (nutrient.qualifier === 'min') return { cause, title: UNKNOWN_AMOUNT, detail: `포장에 ${shown}이라고만 적혀 있어 실제로는 더 많을 수 있어요. ${why} 많은 편인지도 계산할 수 없어요.` };
  return { cause, title: NOT_COMPARABLE, detail: `포장에 적힌 값은 ${shown}예요. ${why} 많은 편인지 계산할 수 없어요.` };
}

function convert(label: Label, id: NutrientId, basis: NutrientLimit['basis']): Converted {
  const nutrient = declared(label, id);
  if (!nutrient) {
    const gap: Gap = absent(label, id)
      ? { cause: 'missing', title: '포장에 적혀 있지 않아요', detail: '제조사에 함량을 물어봐 주세요.' }
      : { cause: 'unread', title: '사진에서 읽지 못했어요', detail: '포장에서 값을 직접 확인하거나 성분표를 다시 찍어 주세요.' };
    return { kind: 'unknown', gap };
  }
  const percent = toPercent(nutrient);
  if (percent === null) return { kind: 'unknown', gap: { cause: 'vague', title: NOT_COMPARABLE, detail: `포장에 적힌 ${formatNutrient(nutrient)}만으로는 많은 편인지 계산할 수 없어요.` } };

  if (basis === 'mg_per_100kcal') {
    const calories = declared(label, 'calories');
    const kcal = calories ? kcalPer100g(calories) : null;
    if (!calories || kcal === null) return { kind: 'unknown', gap: gapFrom(label, nutrient, { id: 'calories', name: '열량이' }) };
    // 열량이 "이상"이면 실제 열량이 더 높아 100kcal당 함량은 더 낮을 수 있다.
    if (calories.qualifier === 'min') return { kind: 'unknown', gap: { cause: 'vague', title: NOT_COMPARABLE, detail: `열량이 ${formatNutrient(calories)}이라고만 적혀 있어 많은 편인지 계산할 수 없어요.` } };
    const amount = round((percent * 1000 * 100) / kcal);
    return { kind: 'amount', amount, text: `100kcal당 약 ${Math.round(amount)}mg` };
  }
  const moisture = declared(label, 'moisture');
  const water = moisture ? toPercent(moisture) : null;
  if (water === null || water >= 100) return { kind: 'unknown', gap: gapFrom(label, nutrient, { id: 'moisture', name: '수분이' }) };
  const amount = round((percent / (100 - water)) * 100);
  return { kind: 'amount', amount, text: `수분을 빼면 약 ${Number(amount.toFixed(1))}%` };
}

export type Comparison =
  | { kind: 'over' | 'not_over'; amount: string }
  | { kind: 'unknown'; gap: Gap };

export function compareToLimit(label: Label, id: NutrientId, limit: NutrientLimit): Comparison {
  const converted = convert(label, id, limit.basis);
  if (converted.kind === 'unknown') return converted;
  const { amount, text } = converted;

  // "이하"는 최대치라서 실제로 기준을 넘었다고 볼 근거가 되지 않는다.
  const nutrient = declared(label, id);
  if (nutrient?.qualifier === 'max') {
    return { kind: 'unknown', gap: { cause: 'vague', title: UNKNOWN_AMOUNT, detail: `포장에 ${formatNutrient(nutrient)}라고만 적혀 있어 실제 양은 더 적을 수 있어요.` } };
  }
  const over = limit.over === 'above' ? amount > limit.value : amount >= limit.value;
  return { kind: over ? 'over' : 'not_over', amount: text };
}

const TABLE_BASIS: Partial<Record<NutrientId, NutrientLimit['basis']>> = {
  fat: 'dry_matter_percent',
  sodium: 'mg_per_100kcal',
  phosphorus: 'mg_per_100kcal',
};

/** 성분표 옆에 보여 줄 환산값. 판정이 아니며, 환산 대상이 아니면 null이다. */
export function describeConversion(label: Label, id: NutrientId): string | null {
  const basis = TABLE_BASIS[id];
  if (!basis || !declared(label, id)) return null;
  const converted = convert(label, id, basis);
  return converted.kind === 'amount' ? converted.text : '계산 불가';
}
