import type { Label, Nutrient, NutrientId } from './label.ts';
import type { NutrientLimit } from './assessment-rules.ts';

// 라벨 수치를 공개 기준의 단위로 바꾼다. 표기되지 않은 값이나 열량은 추정하지 않는다.

const round = (n: number) => Number(n.toFixed(6));
const unitOf = (n: Nutrient) => (n.unit ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace('/1kg', '/kg');

function toPercent(n: Nutrient): number | null {
  if (n.value === null || /건물|dry ?matter|\bdm\b/i.test(n.evidence ?? '')) return null;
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

export type Comparison =
  | { kind: 'over' | 'not_over'; amount: string }
  | { kind: 'unknown'; reason: string };

export function compareToLimit(label: Label, id: NutrientId, limit: NutrientLimit): Comparison {
  const find = (target: NutrientId) => label.nutrients.find((n) => n.id === target && n.state === 'declared');

  const nutrient = find(id);
  if (!nutrient) return { kind: 'unknown', reason: '함량이 표기되지 않았거나 읽을 수 없습니다.' };
  const percent = toPercent(nutrient);
  if (percent === null) return { kind: 'unknown', reason: '표기된 단위로는 기준과 비교할 수 없습니다.' };

  let amount: number;
  let text: string;
  if (limit.basis === 'mg_per_100kcal') {
    const calories = find('calories');
    const kcal = calories ? kcalPer100g(calories) : null;
    if (!calories || kcal === null) return { kind: 'unknown', reason: '열량(kcal/100g)이 없어 기준과 비교할 수 없습니다.' };
    // 열량이 "이상"이면 실제 열량이 더 높아 100kcal당 함량은 더 낮을 수 있다.
    if (calories.qualifier === 'min') return { kind: 'unknown', reason: '열량이 최소치로만 표기되어 비교할 수 없습니다.' };
    amount = round((percent * 1000 * 100) / kcal);
    text = `100kcal당 약 ${Math.round(amount)}mg`;
  } else {
    const moisture = find('moisture');
    const water = moisture ? toPercent(moisture) : null;
    if (water === null || water >= 100) return { kind: 'unknown', reason: '수분 함량이 없어 기준과 비교할 수 없습니다.' };
    amount = round((percent / (100 - water)) * 100);
    text = `수분을 빼면 약 ${Number(amount.toFixed(1))}%`;
  }

  // "이하"는 최대치라서 실제로 기준을 넘었다고 볼 근거가 되지 않는다.
  if (nutrient.qualifier === 'max') return { kind: 'unknown', reason: `최대치로만 표기되어 실제 함량을 알 수 없습니다(${text}).` };
  const over = limit.over === 'above' ? amount > limit.value : amount >= limit.value;
  return { kind: over ? 'over' : 'not_over', amount: text };
}
