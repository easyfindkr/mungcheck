import type { Label, Nutrient, NutrientId } from './label.ts';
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

type Converted = { kind: 'amount'; amount: number; text: string } | { kind: 'unknown'; reason: string };

function convert(label: Label, id: NutrientId, basis: NutrientLimit['basis']): Converted {
  const nutrient = declared(label, id);
  if (!nutrient) return { kind: 'unknown', reason: '함량이 표기되지 않았거나 읽을 수 없습니다.' };
  const percent = toPercent(nutrient);
  if (percent === null) return { kind: 'unknown', reason: '표기된 단위로는 기준과 비교할 수 없습니다.' };

  if (basis === 'mg_per_100kcal') {
    const calories = declared(label, 'calories');
    const kcal = calories ? kcalPer100g(calories) : null;
    if (!calories || kcal === null) return { kind: 'unknown', reason: '열량(kcal/100g)이 없어 기준과 비교할 수 없습니다.' };
    // 열량이 "이상"이면 실제 열량이 더 높아 100kcal당 함량은 더 낮을 수 있다.
    if (calories.qualifier === 'min') return { kind: 'unknown', reason: '열량이 최소치로만 표기되어 비교할 수 없습니다.' };
    const amount = round((percent * 1000 * 100) / kcal);
    return { kind: 'amount', amount, text: `100kcal당 약 ${Math.round(amount)}mg` };
  }
  const moisture = declared(label, 'moisture');
  const water = moisture ? toPercent(moisture) : null;
  if (water === null || water >= 100) return { kind: 'unknown', reason: '수분 함량이 없어 기준과 비교할 수 없습니다.' };
  const amount = round((percent / (100 - water)) * 100);
  return { kind: 'amount', amount, text: `수분을 빼면 약 ${Number(amount.toFixed(1))}%` };
}

export type Comparison =
  | { kind: 'over' | 'not_over'; amount: string }
  | { kind: 'unknown'; reason: string };

export function compareToLimit(label: Label, id: NutrientId, limit: NutrientLimit): Comparison {
  const converted = convert(label, id, limit.basis);
  if (converted.kind === 'unknown') return converted;
  const { amount, text } = converted;

  // "이하"는 최대치라서 실제로 기준을 넘었다고 볼 근거가 되지 않는다.
  if (declared(label, id)?.qualifier === 'max') return { kind: 'unknown', reason: `최대치로만 표기되어 실제 함량을 알 수 없습니다(${text}).` };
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
