import type { Status } from './assessment-rules.ts';

// 화면과 공유 글에 함께 쓰는 문구

export const STATUS_TEXT: Record<Status, { label: string; summary: string }> = {
  green: { label: '확인된 주의사항 없음', summary: '확인 가능한 성분과 등록된 관리 기준에서 주의사항이 발견되지 않았습니다.' },
  amber: { label: '주의', summary: '건강 관리 목적이나 의심되는 알레르기, 피하고 싶은 원료에 해당합니다.' },
  red: { label: '급여 주의', summary: '유해 원료나 확인된 알레르기 원료가 발견되었습니다.' },
  gray: { label: '확인 필요', summary: '표기되지 않았거나 확인이 더 필요한 정보가 있어 판단할 수 없습니다.' },
};

/** 알레르기와 질환을 모르는 채 녹색이 나왔을 때 대신 쓰는 문구. 이름은 확인 필요와 같다. */
export const UNCHECKED_TEXT = { label: '확인 필요', summary: '표시된 원료를 일반 기준으로 확인했어요. 우리 아이의 알레르기와 질환에 맞는지는 아직 확인하지 않았습니다.' };

// 수의사와 협의한 뒤 다음 버전에서 문구를 바꾼다.
export const VET_NOTICE = {
  title: '먹이기 전에 수의사에게 확인하세요',
  body: '이 결과는 성분표에 표시된 정보를 정리한 참고 자료이며 진단이나 처방이 아닙니다. 질환이나 알레르기가 있거나 약을 먹고 있다면 수의사와 상의해 주세요.',
};

export const UNKNOWN_PRODUCT = '제품명을 읽지 못함';
