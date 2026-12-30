import type { Assessment } from './rule-engine.ts';

// 질환을 등록한 보호자에게 추천 상품 대신 보여 주는 질문. 판정 근거에서만 만들며, 답이나 급여량은 적지 않는다.

/** "인과 나트륨"처럼 앞말의 받침에 맞게 잇는다. */
const join = (names: string[]) =>
  names.reduce((all, name) => `${all}${(all.charCodeAt(all.length - 1) - 0xac00) % 28 > 0 ? '과' : '와'} ${name}`);

export function vetQuestions({ status, findings }: Assessment): string[] {
  const checked = new Map<string, Set<string>>();
  for (const { compared } of findings) {
    if (compared) checked.set(compared.condition, (checked.get(compared.condition) ?? new Set()).add(compared.nutrient));
  }
  const withoutRule = findings.flatMap(({ cause }) => (cause?.kind === 'no_rule' ? cause.conditions : []));
  if (checked.size === 0 && withoutRule.length === 0) return [];

  // 급여 주의인 제품은 먹여도 되는지 묻지 않는다.
  if (status === 'red') {
    return [
      '이 제품을 이미 먹었다면 어떻게 해야 하나요?',
      ...[...checked].map(([condition, names]) => `${condition}에 맞는 간식을 고를 때 ${join([...names])} 양은 어떻게 봐야 하나요?`),
      ...withoutRule.map((condition) => `${condition}에 맞는 간식을 고를 때 성분표에서 무엇을 봐야 하나요?`),
    ];
  }
  return [
    ...[...checked].map(([condition, names]) => `이 제품의 ${join([...names])} 양이 ${condition}에 괜찮은가요?`),
    ...withoutRule.map((condition) => `이 제품이 ${condition}에 괜찮은가요? 성분표에서 무엇을 봐야 하나요?`),
    '먹여도 된다면 하루에 얼마나 줄 수 있나요?',
  ];
}
