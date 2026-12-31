# Rule Engine v1.0 — 판독 로직

- 프로젝트: 얌얌체크 (YamYamCheck / 저장소 mungcheck)
- 문서 버전: v1.0 | 기준일: 2026-12-31 (KST)
- 상태: 현재 코드 기반 명세 + 개선 제안; 수의학적 검수 전
- 코드 검토 기준: GitHub main [d02f780](https://github.com/easyfindkr/mungcheck/commit/d02f78017e82650923dd4580ec269b839823b7f8)

## 1. 책임과 현재 구현
- src/lib/rule-engine.ts: assess(label, profile, ruleSet) → Assessment {status, summary?, findings[], ruleVersion}. AI 호출 없음.
- src/lib/assessment-rules.ts: 원료 사전, 기본 규칙 및 출처. RuleSet version, target(all/condition/allergy), check(ingredient/ingredient_terms/nutrient_limit), status, detail, source, reviewedAt.
- src/lib/rule-store.ts: Supabase assessment_rules를 기본 규칙 위에 병합, 5분 캐시, 실패 시 마지막 정상/기본 규칙; enabled=false로 비활성. 삭제하면 기본 규칙이 살아날 수 있음.
- src/lib/nutrient-conversion.ts: 비교 가능한 단위 환산 및 불확실성 처리. 현재 영양 수치 규칙 대상은 신장·췌장염·심장질환; 그 외 진단은 규칙 부족으로 회색.
- src/lib/profile.ts, saved-profile.ts: 확인된 진단/알레르기와 의심/기피 원료 구분; 견종·나이는 참고만. noneKnown은 보호자가 직접 선택한 경우만 true.

## 2. 판독의 입력/출력 계약
JSON Label의 원재료 가시성(complete/partial/not_visible), nutrient state(declared/not_declared/unreadable/ambiguous), value/unit/qualifier/evidence, uncertainIngredients를 사용. 읽을 수 없는 값은 null, not_declared를 0으로 취급하지 않는다. 원료명만으로 수치 추정 금지. 결과의 ruleset 버전, 근거 원문, 적용된 프로필 정보(표시 범위), 재판독 시각을 기록할 수 있어야 한다.

## 3. 우선순위 — 기존 코드 확인 결과
| 우선 | 상태 | 의미 |
|---|---|---|
| 1 | red | 확인된 위해 원료/확인된 알레르기 등 기존 중대 규칙 |
| 2 | amber (reference 포함) | 출처 있는 공개 영양 기준 초과; 다른 성분 미표기가 주의를 가리지 않도록 하는 코드의 예외 |
| 3 | gray | 미확인, 누락, 불명확 원료, 질환 근거 없음 또는 공개 수치 미초과 |
| 4 | amber (일반) | 의심 알레르기, 기피 원료 등 |
| 5 | green | 적용 기준 내 findings 없음; UI 역시 프로필 미확인이면 녹색 표시 금지 |
위 순서는 현재 rank()의 동작이다. 앞선 기획에서 gray가 일반 amber보다 먼저라는 원칙과 일치하되, reference amber 예외가 있다. 이 예외를 유지하고 Figma/테스트에 명시; 변경은 별도 승인. 모든 findings는 상태와 별개로 표시. 기존 green 내부값과 사용자 표시 상태의 불일치가 상품 추천에 영향을 주지 않도록 검증.

## 4. 판독 단계
1. Label/프로필 유효성 검사; 잘못된 형식은 조용히 삭제하지 말고 오류.
2. NFKC·대소문자·한글 공백 정규화, 영어 단어 경계, 원재료 목록 교차 검증. 광고 문구, 무첨가/미첨가, 동음이의(포도당 등), 옥수수글루텐 등 예외를 회귀 테스트한다.
3. 모든 반려견 적용 규칙과 명시적 confirmed condition/allergy만 평가. 의심 알레르기 일치 amber, 불명확 원료는 gray; 기피 원료 일치 amber. 연령/품종은 진단 자동 추가 금지.
4. 수치 규칙은 원문 단위, 최소/최대/정확 여부와 필요한 수분·열량을 고려. 비교 불가능/미표기/최솟값만으로 보장 불가 → gray. 공개 기준 초과만 amber(최대), 낮다는 이유로 green 금지. 다른 중대 위해가 있으면 red 유지.
5. 근거 없는 질환, 불완전 원재료 가시성, 애매하거나 AI 두 읽기 불일치 → gray. 하나라도 확인된 red이면 red + 나머지 미확인 표시.
6. findings 정렬 및 summary 작성, 실제 규칙 버전 저장. 제품/프로필 수정은 재추출 없이 재판독. 재판독 이전 값을 구분.

## 5. 출처·검수 관리
현재 기본 규칙의 FDA/AKC 및 Tufts 등의 URL은 코드에 포함되어 있지만 이 문서 작업에서 원문/현행성/수치/라이선스를 새로 검증하지 않았다. 링크 존재 자체를 검증으로 간주하지 않는다. 실제 등록은 출처명, URL/DOI, 발행일, 확인일, 적용 종/질환/조건, 기준량/단위, 한계, 검수 상태, reviewer/date를 기록한다. 사용자가 정한 정책: 신뢰 가능한 출처를 확인해 참고용으로 적용하되 '수의학적 검수 전'을 명시. 새 숫자나 자동 위험 판정은 임의로 만들지 않는다. 수의학 검수 전에는 영양 수치 규칙 red/green 부여 금지. 기존 승인 규칙 외 수정은 근거 확인/테스트 후.

## 6. 견종·연령 데이터
연구 후보: [DailyVet 기사](https://www.dailyvet.co.kr/news/industry/197446), [RVC VetCompass 논문·자료](https://www.rvc.ac.uk/vetcompass/papers-and-data), 농림축산식품부/농촌진흥청 원자료, AI-Hub 반려동물 건강정보, The Dog API, HonestDog 등. 출처 실제 접근·표본·기간·연령군·국가·질환 정의·라이선스 확인 전 수치 및 API 존재를 확정하지 않는다. 빈도와 상대위험을 구분. 국내 데이터 우선, 외국 자료의 적용 한계 표시. breed_id/age_band/condition_id/measure/value/denominator/study_population/source/version/review_status 구조 제안. 정보는 참고 카드만; 실제 진단 여부는 보호자가 선택. 노령 기준은 단일 나이로 강제하지 말고 자료별 정의 활용.

## 7. 예외 처리 및 개선 필요
- 책임 분리: 원료 사전/알레르기 사전 확장, 당류·당알코올·감미료 추출 필요성은 별도 스키마와 수의학 자료 검토. 인간 저당 신호등을 반려견에 그대로 적용 금지.
- 캐시: 룰 버전 변경해도 제품 원문 데이터 재사용 가능; 사용자별 과거 결과를 일반 캐시에 넣지 않음.
- rules 로드 실패/오래된 버전의 사용자 안내 및 운영 알림. 검증된 fallback 정책 유지, 안전 영향 있는 누락이 생기면 회색 우선.
- 추천: 기존 recommend()의 green-only 필터 및 무프로필 UI 상태 일치 검증. 질환별 임의 추천 확대 금지; 비교 정보만 공개 가능할지 제품 책임자 검토.
- 수의학적 기준과 실제 데이터 확인은 별도 작업. 숫자 임계값은 본 문서에서 신설하지 않음.
