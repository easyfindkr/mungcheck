# 얌얌체크 Rule Engine v1.1 — 상업적 활용 근거 및 적용 설계

작성: 2027-01-01 · 상태: 설계 제안(배포 전 검토) · 기존 Rule Engine v1.0의 보완 문서

## 1. 목적과 범위
- 기존 AI 성분 추출 / 독립 판독 엔진 / 상품 DB / 제휴 구매 기능의 분리 원칙을 유지한다.
- 상업 서비스에서 재사용 가능한 근거를 우선 사용한다. 공개 열람 가능 여부와 상업적 복제·변환 권한, 수의학적 근거 수준은 별도로 관리한다.
- 간식 중심, 사료 성분 확인 보조. 의료 진단, 처방식 대체, 질환 치료, 개별 급여량 결정은 범위 밖이다.
- 수의학 검수 날짜가 없더라도 신뢰할 수 있는 출처를 확인한 규칙은 참고 정보로 제시할 수 있다. 단, 적합한 적용 범위와 사용 권한이 있어야 하고 검수 상태를 표시한다.
- 본 문서는 원문 자료, 상품 사진, 데이터셋을 복제하지 않는다. 아직 운영 DB와 코드 변경을 수행하지 않았다.

## 2. 기존 코드와 변경 사항
- `src/lib/assessment-rules.ts`: 기본 규칙, 출처, 버전, 검수일.
- `src/lib/rule-engine.ts`: AI 호출 없는 판정, 원료/질환/알레르기 비교, 누락 처리.
- `src/lib/rule-store.ts`: Supabase `assessment_rules`에서 기본 규칙에 DB 규칙을 덮어씌우고 5분 캐시. 읽기 실패 시 마지막 정상 또는 기본 규칙.
- 기존에는 출처 URL 유무만으로 수치 규칙을 검사하고, 출처의 재사용 허락/적용 범위를 구조화하지 않는다. DB 규칙 삭제 시 기본값 재등장도 유의해야 한다.
- **[추가]** 근거 레지스트리, 허락 및 적용 범위, 규칙 상태, 판독 결과별 출처를 추가한다. 원문 복제 대신 독자적으로 작성한 한국어 설명과 출처 연결을 사용한다.

## 3. 근거 레지스트리 (초기 후보)
| ID | 출처 | 허락/유의 사항 | 적용 |
|---|---|---|---|
| FDA-XYLITOL | [FDA: Paws Off! Xylitol is Toxic to Dogs](https://www.fda.gov/animal-veterinary/animal-health-literacy/paws-xylitol-toxic-dogs) | [FDA 사이트 정책](https://www.fda.gov/about-fda/about-website/website-policies): 별도 표시 없는 FDA 제작물 public domain. 제3자 자료 제외. | 자일리톨 확인 경고 |
| FDA-EDIBLE | [FDA: Potentially Dangerous Items for Your Pet](https://www.fda.gov/animal-veterinary/animal-health-literacy/potentially-dangerous-items-your-pet) | 같은 정책. 원문 이미지 미사용, 기관 승인 표방 금지. | 포도·건포도, 초콜릿, 양파·마늘, 마카다미아. 뼈 형태는 물리적 위해 참고 |
| CC-BY-TOX-2016 | Cortinovis & Caloni (2016), [Household Food Items Toxic to Dogs and Cats](https://pmc.ncbi.nlm.nih.gov/articles/PMC4801869/), Frontiers in Veterinary Science, DOI 10.3389/fvets.2016.00026 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): 저자·원문·라이선스 및 변경 표시. | 위 유해 원료 보강, 대파·부추 등 Allium 참고 |
| TUFTS-CKD | [Tufts: What Treats Can I Give My Dog With Kidney Disease?](https://sites.tufts.edu/petfoodology/?p=9316) | 공개 열람, 사이트 All rights reserved. 출처 링크 및 독립적으로 정리한 사실 참고와 원문/표의 재사용 허락을 구분. 상업적 데이터 변환 허락은 미확인. | 기존 CKD 간식 수치의 근거; 배포 전 사용 방식 확인 |
| TUFTS-HEART | [Tufts: Heart Disease – Nutrition](https://vet.tufts.edu/foster-hospital-small-animals/specialty-services/cardiology/heartsmart/heart-disease-nutrition) | 공개 열람, 개방 라이선스 미확인. | 투약용 간식 맥락의 기존 수치, 전체 심장질환 제품 안전 기준으로 확대 금지 |
| PURINA-PANC | [Purina Institute: Chronic Pancreatitis in Dogs](https://www.purinainstitute.com/centresquare/therapeutic-nutrition/canine-chronic-pancreatitis) | 공개 열람, 개방 라이선스 미확인. 원문과 수치의 맥락 구분. | 특정 회복기 저지방 식단 참고; 모든 간식/췌장염 환자에 일괄 적용 금지 |
| NIAS-2024 | 국립축산과학원, 반려동물 사료 영양표준(2024) | 제공 PDF의 비상업/변경금지 표시 우선. [공공누리 조건](https://www.kogl.or.kr/info/faqList.do?dataGroup=2&mstIdx=KOGL_005) 참고. 별도 허락 없이는 표를 상업 DB로 이식하지 않는다. | 건강한 동물의 주식 영양 참고. 질환/간식 안전 규칙으로 사용하지 않는다. |
| RDA-RAW | 농사로 반려동물 사료정보(원료) 및 원료 영양 연구 | 자료별 이용조건 확인. 제3유형은 상업 이용 가능하나 변경 금지; CSV 정규화/재배포 등 허락 범위 확인. | 원료 정보 사전 후보. 완제품 함량 계산에는 사용 금지. |
| FDA-API | [openFDA](https://open.fda.gov/terms/) | 별도 표시 없는 자료 CC0; API 이용약관 준수. | 회수/안전 공지의 별도 데이터 후보. 이상사례만으로 인과관계나 위해 등급 결정 금지. |

확인일: 2027-01-01. 실제 이용조건/범위는 자료별로 확인한다. 저작권 보호 대상인 표현과 독립적으로 확인한 사실을 구분하되, 이용약관·DB 권리·제3자 권리는 별도 평가한다. 공개 링크만으로 상업 데이터 재사용 권한이 입증되지는 않는다.

## 4. 초기 규칙 적용표
| ID | 판독 대상 | 판독 방식 | 상태 |
|---|---|---|---|
| toxic-xylitol | 전체 개 | 확실한 원료 명시(동의어 포함): 급여 주의(red); 섭취 의심 시 즉시 병원 문의 | 기존 유지, FDA-XYLITOL |
| toxic-grape | 전체 개 | 포도/건포도 명시, 포도당·포도씨는 별도 처리 | 기존 상태 유지, FDA-EDIBLE + CC-BY-TOX-2016로 근거 보강 |
| toxic-chocolate | 전체 개 | 실제 카카오/초콜릿 명시, 단순 향 표시 구분 | 기존 유지, FDA-EDIBLE |
| toxic-onion-garlic | 전체 개 | 양파/마늘 명시 | 기존 유지, FDA-EDIBLE |
| toxic-macadamia | 전체 개 | 마카다미아 명시 | 기존 유지, FDA-EDIBLE |
| toxic-allium | 전체 개 | 대파/부추 등 명시; 기존 gray에서 red 변경 제안(근거 CC-BY-TOX-2016, 사용 전 정책 결정 및 오탐 테스트) | 신규 적용 후보; 변경 승인 전 상태 유지 |
| physical-bone | 전체 개 | 실제 뼈/뼈 형태 간식 확인 시 막힘 위험 참고; 골분/추출물 등 제외 | 신규 후보 amber, FDA-EDIBLE; 알맞은 형태 판별 필요 |
| allergy-* | 사용자가 확정/의심 등록 | 확정 일치 red, 의심 amber, 불명확한 동물성 원료 gray | 기존 유지; 알레르기 진단 아님 |
| avoid-ingredient | 사용자가 등록 | 기피 원료 명시 amber, OCR 불확실 gray | 기존 유지; 자일리톨과 다른 당알코올을 동일 독성으로 분류 금지 |
| kidney-phosphorus/sodium | 수의사 진단 CKD | 기존 참고값은 TUFTS-CKD 출처의 대부분 CKD 환자용 간식 비교. 인 150mg/100kcal, Na 100mg/100kcal 경계 이상 amber; 그 미만도 gray | 기존 설계 기록. 허용된 사용 방식·범위 검토 후 유지/대체; 주식에 동일 규칙 확대 금지 |
| heart-sodium | 수의사 진단 심장질환 | 기존 100mg/100kcal 참고값은 투약용 간식 문맥에 한정. 보통 간식은 Na 확인 안내, 수치 부족 시 gray | 범위 보완 제안, 재확인 전 신규 수치 적용 보류 |
| pancreatitis-fat | 수의사 진단 췌장염 | 기존 DM 15% 비교값은 고중성지방혈증 없는 회복기 식단의 사례. 일반 간식/단계 불명에 일괄 적용 금지; 지방 표기·수의사 확인 안내 | 범위 보완 제안, 임계값 보류/대체 검토 |
| 기타 질환/연령/품종 | 해당 프로필 | 나이·견종은 관리 포인트만. 진단/단계 추정 금지. 기준 부재 gray | 임의 수치 금지 |

권리 확인된 FDA 및 CC BY 근거의 기존 원료 경고는 우선 구현 후보이다. 질환별 기존 수치를 더 강하게 적용하거나 일반화하지 않는다. 소금에 대한 FDA 일반 주의 내용을 모든 사료의 소금 원료 red 경고로 확대하지 않는다.

## 5. 데이터 구조 제안
기존 `assessment_rules`를 유지하고 `evidence_sources` 및 `assessment_rule_evidence`를 추가할 수 있다(권한은 관리자만 쓰기, 앱은 공개 허가된 메타데이터만 읽기).
- evidence_sources: id, title, publisher, source_url, publication_date, checked_at, license_id, license_url, attribution, commercial_use (allowed/unknown/restricted), transformation_use (allowed/unknown/restricted), rights_use_mode (open_reuse/permission/independent_fact_reference/internal_only), rights_evidence, evidence_type, scope_note.
- assessment_rule_evidence: rule_id, source_id, rule_version, source_locator, application_scope, evidence_role(primary/supporting), note.
- assessment_rules 보완: source_status (verified/pending/restricted/withdrawn), clinical_review_status (pending/reviewed), reviewed_at, species, product_scope, condition_stage, enabled, effective_at, superseded_at, version.
- 판독 result: ruleVersion, findings[].ruleId, reference, evidenceIds, clinicalReviewStatus, scopeNote, inputEvidence, missingFields. 민감한 프로필은 상품 DB에 결합하지 않는다.
- source_status=verified는 수의사가 검수했다는 뜻이 아니다. 권리/근거/수의 검수 3개 상태를 혼동하지 않는다.
- 기본 규칙 및 DB override 모두 같은 활성화 정책 적용. 차단된 규칙이 fallback 또는 삭제로 재활성화되지 않도록 비활성 tombstone/허용 목록 유지. 새 필드 미존재 시 마이그레이션 완료 전 신규 규칙 비활성. 캐시는 마지막 정상 검증 세트와 만료 정책 사용.

## 6. 예외 처리와 판정 우선순위
1. 확실한 위험 원료/확정 알레르기 → red. 다른 정보가 없어도 확인된 경고를 숨기지 않는다.
2. 적용 범위가 맞고 비교 가능한 공개 참고 기준을 초과 → amber. 기존 우선순위 보존; 누락 정보가 함께 있어도 경고는 유지.
3. 성분표 누락, 값 미표기, 질환 기준 부족, 원료 식별 불확실, 규칙 적용 범위 불명 → gray.
4. 개인 기피 원료/의심 알레르기 → amber(필수 불확실성은 별도 표시).
5. 다른 경고/누락 없음 → green = 표시된 정보에서 등록 규칙 주의 항목 미발견. 안전 보증/질환 적합 인증 금지.
- '이상/이하/정확값', 단위, 수분/건물 기준, 열량의 동일 기준을 보존한다. 확정 가능한 범위만 기준과 비교하고 나머지는 gray. 인 '0.09% 이상'을 실제 0.09%로 처리 금지. 염분 원료로 나트륨 함량을 추정하지 않는다.
- 농사로 단일 원료 수치로 완제품 P/Na/지방을 채우지 않는다. 원료 배합비·가공 영향을 모르므로 미표기는 미표기 유지.
- 원료명 부정 문구, '향', 동의어, 복합 원료, 원재료 표시 전체의 유무를 확인한다. 신규 동의어는 오탐 테스트와 함께 등록.
- 처방식은 현재 수의사 처방을 변경하지 않으며, 질환별 적합성의 판단을 보류한다.
- 출처는 해당 finding 아래에 표시한다. 당시 사용한 규칙 버전을 기록하고 추후 업데이트 시 재판독 가능하게 한다.

## 7. 화면 및 수익 독립성
- 결과 설명: '제품에 표시된 성분을 기준으로 제공하는 참고 정보입니다. 수의학 검수: 미완료. 실제 급여 및 처방 변경은 담당 수의사와 상담하세요.'
- 경고 발생 시 어떤 원료/표기값, 어떤 근거, 어떤 정보가 빠졌는지 명시. 급성 위해 섭취 의심은 일반 면책 문구보다 즉시 병원 문의 안내를 우선한다.
- 제휴 링크는 독립된 상품/구매 제휴 테이블로 관리. 커미션은 판독 등급, 경고 누락, 추천 적격성에 영향 금지. 후보가 없으면 '조건에 맞는 확인된 상품 없음' 표시. gray인 질환 관련 상품은 적합 상품으로 추천하지 않는다. 일반 상품 탐색 광고가 필요한 경우 개인 맞춤 안전 추천과 명확히 분리하고 제휴 고지한다.

## 8. 개발 및 검증 순서
1. 새 근거 레지스트리와 상태 스키마 설계, 기존 규칙 출처 매핑. 기존 자료 접근/권리 확인은 별도 기록한다.
2. FDA/CC BY 기반 원료 사전 근거 교체와 결과 출처 출력. DB 병합/캐시/폴백의 차단 정책 테스트.
3. 기존 질환별 규칙의 사용 방식 및 적용 범위 결정. 임상 검수 전에는 출처 기반 참고로만 사용하되 대상 불명·범위 밖이면 gray. 새로운 임계값을 공개 자료 숫자만으로 생성하지 않는다.
4. 농사로/영양표준은 권리 확인 후 원료/건강견 참고 DB에 별도로 적용. 검수 요청 시 자료 증빙 확보.
5. 미리보기 배포, 테스트, 담당자 확인 후 운영 반영.

## 9. 인수 테스트(설계)
| 입력 | 기대 |
|---|---|
| 확실한 자일리톨 + Na 미표기 | red 및 즉시 상담 안내, 미표기 별도 표시 |
| 포도당만, 원료 전체 읽음 | 포도 독성 false positive 없음 |
| 소르비톨만 | 자일리톨 독성 규칙 미발동; 기피 등록에만 amber |
| 닭고기 확정 알레르기 + 닭가슴살 | red, 등록 일치 근거 |
| 닭고기 의심 + 닭가슴살 | amber; 진단 표방 금지 |
| CKD + 인 0.09% 이상, 열량 없음 | gray, 100kcal 단위 변환 불가 |
| CKD + 나트륨 미표기이나 정제소금 포함 | gray, Na 함량 추정하지 않음 |
| 데이터 동일, 품종/나이만 다름 | 진단되지 않은 질환 수치 적용 금지 |
| 대상 조건이 없는 질환별 수치(회복기/주식 등 범위 불일치) | gray, 수치 경고로 일반화 금지 |
| 권리 미확인/철회 신규 규칙 DB 등록 | 비활성, fallback으로 우회 불가 |
| 허락된 원료 규칙, 수의 검수 미완료 | 참고 경고와 근거/검수 상태 표시 |
| FDA/CC BY 원문 변경 또는 출처 만료 | 마지막 정상 정보와 관리자 재확인, 갱신 이력 유지 |
| 완제품 P 미표기 + 원료 DB P 존재 | P 미표기 유지 |
| 제휴 수수료가 달라짐 | 판독 등급 및 추천 적격성 불변 |

본 문서는 실행 코드/DB 변경이 아닌 구현 설계다. 위 테스트 시나리오는 아직 실행되지 않았다.
