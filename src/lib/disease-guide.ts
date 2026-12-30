import type { ConditionId } from './profile.ts';

// 견종과 나이에 따라 "진단받은 적이 있나요?"라고 물어볼 질환. 판정에는 쓰지 않는다.
// 보호자가 "있어요"라고 답한 질환만 프로필에 들어가 판정에 쓰인다.

/** 화면에는 이름만 보인다. 공공누리 자료는 링크를 달아야 하므로 url이 있으면 이름을 눌렀을 때 원문을 연다. */
export type GuideSource = { name: string; url?: string };
const GUIDE_SOURCES: Record<'age' | 'breed', GuideSource> = {
  // 반려견 생애주기별 다빈도 질환(2026-05-06 발표, 공공누리 출처표시)
  age: { name: '농림축산식품부·농촌진흥청(2026)', url: 'https://www.mafra.go.kr/bbs/home/792/577832/artclView.do' },
  // 반려동물 건강관리 가이드 https://www.knia.or.kr/m/consumer/pet/pet_main
  breed: { name: '손해보험협회' },
};

/** 나이대별 많은 질환 1~10위. 진료 기록의 순위라 "많은 질환"이라고 쓸 수 있다. 발표문의 표를 그대로 옮겼다. */
const BY_AGE: { from: number; to: number; name: string; diseases: string[] }[] = [
  { from: 1, to: 1, name: '1세', diseases: ['외이염', '슬개골 탈구', '유치잔존', '피부염', '앞다리 골절', '화농성 피부염', '뒷다리 골절', '잠복고환', '호흡부전', '곰팡이성 피부염'] },
  { from: 2, to: 5, name: '2~5세', diseases: ['외이염', '슬개골 탈구', '피부염', '곰팡이성 피부염', '지간피부염', '화농성 피부염', '호흡부전', '결막염', '외상', '위장염'] },
  { from: 6, to: 10, name: '6~10세', diseases: ['외이염', '슬개골 탈구', '피부염', '곰팡이성 피부염', '지간피부염', '화농성 피부염', '방광결석증', '이첨판폐쇄부전', '전신 고혈압', '신장결석증'] },
  { from: 11, to: Infinity, name: '11세 이상', diseases: ['이첨판폐쇄부전', '외이염', '전신 고혈압', '신장결석증', '만성 신장질환', '백내장', '췌장염', '심장부전', '슬개골 탈구', '피부염'] },
];

type Band = 'young' | 'mature' | 'senior';
/** 가이드의 구간은 8~12세와 12세 이상으로 12세가 겹친다. 12세는 "12세 이상"으로 본다. 1세 미만은 나이를 고를 수 없어 뺐다. */
const BANDS: { id: Band; from: number; name: string }[] = [
  { id: 'senior', from: 12, name: '12세 이상' },
  { id: 'mature', from: 8, name: '8~12세' },
  { id: 'young', from: 1, name: '1~7세' },
];

/** 견종 × 나이대의 "다빈도·고위험 질환". 비율이 없는 자료라 "주의할 질환"이라고만 쓴다. */
const BY_BREED: Record<string, { name: string } & Record<Band, string[]>> = {
  maltese: {
    name: '말티즈',
    young: ['요로결석', '슬개골 탈구', '백내장'],
    mature: ['유선종양', '요로결석', '슬개골 탈구', '건성각결막염'],
    senior: ['유선종양', '이첨판 질환', '요로결석', '슬개골 탈구', '건성각결막염', '백내장'],
  },
  poodle: {
    name: '푸들',
    young: ['말라세지아성 피부염/외이염', '당뇨', '부신피질기능항진증', '요로결석', '슬개골 탈구', '대퇴골두 무혈성괴사', '환축추 아탈구/불안정', '전십자인대 질환', '고관절 이형성', '백내장', '이열첩모', '각막이영양증', '진행성 망막 위축증'],
    mature: ['유선종양', '말라세지아성 피부염/외이염', '기관허탈', '이첨판 질환', '요로결석', '슬개골 탈구', '환축추 아탈구/불안정', '전십자인대 질환', '고관절 이형성', '추간판탈출증', '백내장', '수정체 탈구', '각막이영양증', '이열첩모'],
    senior: ['유선종양', '말라세지아성 피부염/외이염', '당뇨', '부신피질기능항진증', '기관허탈', '이첨판 질환', '요로결석', '슬개골 탈구', '환축추 아탈구/불안정', '전십자인대 질환', '추간판탈출증', '백내장', '수정체 탈구', '각막이영양증', '이열첩모'],
  },
  pomeranian: {
    name: '포메라니안',
    young: ['탈모', '요로결석', '슬개골 탈구', '대퇴골두 무혈성괴사', '환축추 아탈구/불안정', '고관절 이형성', '백내장', '망막 위축증'],
    mature: ['비만', '탈모', '기관허탈', '요로결석', '슬개골 탈구', '환축추 아탈구/불안정', '고관절 이형성', '추간판탈출증', '백내장'],
    senior: ['비만', '탈모', '기관허탈', '요로결석', '슬개골 탈구', '환축추 아탈구/불안정', '추간판탈출증', '백내장'],
  },
  shih_tzu: {
    name: '시츄',
    young: ['서혜부/배꼽 탈장', '단두종증후군', '말라세지아성 피부염', '귀 감염', '요로결석', '슬개골 탈구', '고관절 이형성', '과밀치아', '백내장', '녹내장', '건성각결막염', '첩모질환', '유루증', '안검내번', '각막궤양', '각막이영양증', '망막박리', '망막 위축증'],
    mature: ['비만', '단두종증후군', '말라세지아성 피부염/외이염', '귀 감염', '기관허탈', '이첨판 질환', '요로결석', '슬개골 탈구', '고관절 이형성', '추간판탈출증', '과밀치아', '백내장', '녹내장', '건성각결막염', '첩모질환', '유루증', '안검내번', '각막궤양', '각막이영양증', '망막변성'],
    senior: ['비만', '단두종증후군', '말라세지아성 피부염', '귀 감염', '기관허탈', '이첨판 질환', '요로결석', '슬개골 탈구', '추간판탈출증', '과밀치아', '백내장', '녹내장', '건성각결막염', '첩모질환', '유루증', '안검내번', '각막궤양', '각막이영양증', '망막변성'],
  },
  bichon_frise: {
    name: '비숑프리제',
    young: ['요로결석', '슬개골 탈구', '전십자인대 질환', '대퇴골두 무혈성괴사', '고관절 이형성', '백내장', '이열첩모', '유루증'],
    mature: ['아토피성 피부염', '요로결석', '슬개골 탈구', '고관절 이형성', '전십자인대 질환', '백내장', '이열첩모', '유루증'],
    senior: ['유선종양', '아토피성 피부염', '요로결석', '슬개골 탈구', '전십자인대 질환', '백내장', '이열첩모', '유루증'],
  },
  yorkshire_terrier: {
    name: '요크셔테리어',
    young: ['아토피성 피부염', '당뇨', '부신피질기능항진증', '자가면역성 갑상선염', '요로결석', '슬개골 탈구', '전십자인대 질환', '대퇴골두 무혈성괴사', '환축추 아탈구/불안정', '고관절 이형성', '이열첩모', '선천성 건성각결막염', '백내장', '녹내장', '망막 위축증'],
    mature: ['회음부 탈장', '유선종양', '아토피성 피부염', '당뇨', '부신피질기능항진증', '기관허탈', '이첨판 질환', '염증성 장질환', '신장질환', '요로결석', '슬개골 탈구', '전십자인대 질환', '환축추 아탈구/불안정', '추간판탈출증', '고관절 이형성', '이열첩모', '건성각결막염', '백내장', '녹내장', '수정체 탈구'],
    senior: ['회음부 탈장', '유선종양', '아토피성 피부염', '당뇨', '부신피질기능항진증', '기관허탈', '이첨판 질환', '염증성 장질환', '신장질환', '요로결석', '슬개골 탈구', '전십자인대 질환', '환축추 아탈구/불안정', '추간판탈출증', '이열첩모', '건성각결막염', '백내장', '녹내장', '수정체 탈구'],
  },
  jindo: {
    name: '진도견',
    young: ['식이 알레르기', '슬개골 탈구', '고관절 이형성', '백내장', '녹내장'],
    mature: ['식이 알레르기', '염증성 장질환', '슬개골 탈구', '고관절 이형성', '백내장', '녹내장'],
    senior: ['식이 알레르기', '염증성 장질환', '슬개골 탈구', '백내장', '녹내장'],
  },
  chihuahua: {
    name: '치와와',
    young: ['요로결석', '슬개골 탈구', '대퇴골두 무혈성괴사', '환축추 아탈구/불안정', '백내장', '각막궤양', '각막이영양증', '망막 위축증'],
    mature: ['기관허탈', '이첨판 질환', '요로결석', '슬개골 탈구', '환축추 아탈구/불안정', '백내장', '각막이영양증', '각막궤양'],
    senior: ['기관허탈', '이첨판 질환', '요로결석', '슬개골 탈구', '환축추 아탈구/불안정', '백내장', '각막이영양증', '각막궤양'],
  },
  japanese_spitz: {
    name: '스피츠',
    young: ['당뇨', '슬개골 탈구', '고관절 이형성', '백내장'],
    mature: ['당뇨', '슬개골 탈구', '고관절 이형성', '골관절염', '백내장'],
    senior: ['당뇨', '슬개골 탈구', '골관절염', '백내장'],
  },
  dachshund: {
    name: '닥스훈트',
    young: ['비만', '아토피성 피부염', '요로결석', '슬개골 탈구', '추간판탈출증', '백내장', '표층점상각막염', '각막이영양증', '망막 위축증', '망막병증 연관 세로이드 리포푸신증'],
    mature: ['비만', '아토피성 피부염', '이첨판 질환', '요로결석', '슬개골 탈구', '추간판탈출증', '백내장', '표층점상각막염', '각막이영양증', '망막병증 연관 세로이드 리포푸신증'],
    senior: ['비만', '아토피성 피부염', '이첨판 질환', '요로결석', '슬개골 탈구', '추간판탈출증', '백내장', '표층점상각막염', '각막이영양증', '망막병증 연관 세로이드 리포푸신증'],
  },
};
/** 같은 자료를 쓰는 견종. 가이드의 푸들은 소형이라 스탠다드 푸들과 믹스견은 넣지 않는다. */
const SAME_BREED: Record<string, string> = { poodle_toy: 'poodle' };

/** 자료의 질환 이름을 프로필의 질환 선택지와 잇는다. 여기에 없는 질환은 이름만 보여 준다. */
const CONDITION_OF: Record<string, ConditionId> = {
  이첨판폐쇄부전: 'heart',
  '이첨판 질환': 'heart',
  심장부전: 'heart',
  '만성 신장질환': 'kidney',
  신장질환: 'kidney',
  췌장염: 'pancreatitis',
  요로결석: 'urolithiasis',
  방광결석증: 'urolithiasis',
  신장결석증: 'urolithiasis',
  당뇨: 'diabetes',
  부신피질기능항진증: 'cushing',
  '자가면역성 갑상선염': 'thyroid',
  비만: 'obesity',
  '슬개골 탈구': 'joint',
  골관절염: 'joint',
  '고관절 이형성': 'joint',
  '전십자인대 질환': 'joint',
  '대퇴골두 무혈성괴사': 'joint',
};
/** 성분 기준이 있어 판정에 바로 쓰이는 질환을 먼저 묻는다. */
const ORDER: ConditionId[] = ['heart', 'kidney', 'pancreatitis', 'urolithiasis', 'diabetes', 'cushing', 'thyroid', 'obesity', 'joint'];
const FOOD_ALLERGY = '식이 알레르기';

export type DiseaseQuestion = { id: ConditionId; diseases: string[]; reasons: string[] };
export type DiseaseGuide = {
  questions: DiseaseQuestion[];
  /** 프로필의 선택지와 이어지지 않는 질환 */
  others: string[];
  foodAllergy: boolean;
  /** 자료를 만든 기관 */
  sources: GuideSource[];
};

/** 견종도 나이도 모르거나 자료가 없으면 null이다. */
export function diseaseGuide(breedId: string | null, age: number | null): DiseaseGuide | null {
  const ages = age === null ? undefined : BY_AGE.find(({ from, to }) => age >= from && age <= to);
  const breed = breedId === null || !Object.hasOwn(BY_BREED, SAME_BREED[breedId] ?? breedId) ? undefined : BY_BREED[SAME_BREED[breedId] ?? breedId];
  const band = age === null ? undefined : BANDS.find(({ from }) => age >= from);
  if (!ages && !breed) return null;

  const ofAge = ages?.diseases ?? [];
  const ofBreed = breed ? (band ? breed[band.id] : [...new Set([...breed.young, ...breed.mature, ...breed.senior])]) : [];
  const all = [...new Set([...ofAge, ...ofBreed])];
  const questions = ORDER.flatMap((id): DiseaseQuestion[] => {
    const diseases = all.filter((name) => CONDITION_OF[name] === id);
    if (diseases.length === 0) return [];
    const rank = ofAge.findIndex((name) => CONDITION_OF[name] === id);
    return [{
      id,
      // 두 자료가 같은 질환을 다르게 부르면 더 자세한 이름만 남긴다.
      diseases: diseases.filter((name) => !(name === '이첨판 질환' && diseases.includes('이첨판폐쇄부전')) && !(name === '신장질환' && diseases.includes('만성 신장질환'))),
      reasons: [
        ...(rank >= 0 ? [`${ages!.name}에 많은 질환 ${rank + 1}위`] : []),
        ...(ofBreed.some((name) => CONDITION_OF[name] === id) ? [`${band ? `${band.name} ` : ''}${breed!.name}의 주의할 질환`] : []),
      ],
    }];
  });
  return {
    questions,
    others: all.filter((name) => !CONDITION_OF[name] && name !== FOOD_ALLERGY),
    foodAllergy: all.includes(FOOD_ALLERGY),
    sources: [...(ages ? [GUIDE_SOURCES.age] : []), ...(breed ? [GUIDE_SOURCES.breed] : [])],
  };
}
