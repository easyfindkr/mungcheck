import type { Label } from './label.ts';
import { STATUS_TEXT, UNCHECKED_TEXT, UNKNOWN_PRODUCT, VET_NOTICE } from './messages.ts';
import type { Assessment } from './rule-engine.ts';
import { isUnchecked, summarizeProfile, type DogProfile } from './saved-profile.ts';

/** 카카오톡 같은 곳에 붙여 넣을 결과 글. 받는 사람이 다른 반려견에게 적용하지 않도록 판정 조건을 함께 적는다. */
export function shareText(label: Label, assessment: Assessment, profile: DogProfile, url: string): string {
  // 받는 사람은 보호자가 "없어요"라고 답했는지 알 수 없으므로 확인한 범위만 적는다.
  const { label: verdict, summary } = assessment.status === 'green' && isUnchecked({ ...profile, noneKnown: false }) ? UNCHECKED_TEXT : STATUS_TEXT[assessment.status];
  const reasons = assessment.findings.map((f) => `- ${STATUS_TEXT[f.status].label} · ${f.title}`);
  return [
    `[얌얌체크] ${verdict}`,
    `제품: ${label.productName ?? UNKNOWN_PRODUCT}`,
    `판정 조건: ${summarizeProfile(profile) || '등록한 질환이나 알레르기 없음'}`,
    '',
    ...(reasons.length > 0 ? reasons : [summary]),
    '',
    `${VET_NOTICE.title}. 성분표를 정리한 참고 자료이며 진단이 아닙니다.`,
    url,
  ].join('\n');
}
