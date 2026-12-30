import type { Label, Nutrient, NutrientId } from './label.ts';

// 화면을 시험하기 위한 가상의 제품. 판정은 실제 판독 엔진이 한다.

const declared = (id: NutrientId, name: string, value: number, qualifier: 'min' | 'max'): Nutrient => ({
  id,
  state: 'declared',
  value,
  unit: '%',
  qualifier,
  evidence: `${name} ${value}% ${qualifier === 'min' ? '이상' : '이하'}`,
});

const notDeclared = (id: NutrientId): Nutrient => ({
  id,
  state: 'not_declared',
  value: null,
  unit: null,
  qualifier: 'unknown',
  evidence: null,
});

export const SAMPLES: { title: string; description: string; label: Label }[] = [
  {
    title: '닭고기 치즈 져키',
    description: '닭고기, 치즈, 밀 글루텐 · 지방 15% 이상',
    label: {
      productName: '닭고기 치즈 져키 (가상 제품)',
      ingredientsVisibility: 'complete',
      analysisVisibility: 'complete',
      ingredients: ['닭고기', '치즈분말', '밀글루텐', '정제소금', '글리세린'],
      nutrients: [
        declared('protein', '조단백', 32, 'min'),
        declared('fat', '조지방', 15, 'min'),
        declared('sodium', '나트륨', 0.8, 'max'),
        notDeclared('phosphorus'),
        declared('moisture', '수분', 18, 'max'),
      ],
    },
  },
  {
    title: '대구 고구마 바',
    description: '고구마, 대구살, 단호박 · 인 0.18% 이상',
    label: {
      productName: '대구 고구마 바 (가상 제품)',
      ingredientsVisibility: 'complete',
      analysisVisibility: 'complete',
      ingredients: ['고구마', '대구살', '감자전분', '단호박', '사과'],
      nutrients: [
        declared('protein', '조단백', 9, 'min'),
        declared('fat', '조지방', 1.8, 'min'),
        declared('sodium', '나트륨', 0.12, 'max'),
        declared('phosphorus', '인', 0.18, 'min'),
        declared('moisture', '수분', 15, 'max'),
      ],
    },
  },
];
