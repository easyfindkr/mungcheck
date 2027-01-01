# AI Provider — 추출 API 교체 및 비용 관리

- 프로젝트: 얌얌체크 (YamYamCheck / 저장소 mungcheck)
- 문서 버전: v1.0 | 기준일: 2026-12-31 (KST)
- 상태: 현재 어댑터 활용; 모델 선택/비용 최적화 검토 예정
- 코드 검토 기준: GitHub main [d02f780](https://github.com/easyfindkr/mungcheck/commit/d02f78017e82650923dd4580ec269b839823b7f8)

## 1. 기존 구현
src/lib/ai-extractor.ts에 LabelReader(name, read(image, signal) -> unknown), Gemini 기본/예비 모델 및 선택 Groq 어댑터, schema/prompt, checkReadings가 존재한다. 두 읽기를 이용해 불일치를 확인; 현재 코드의 default 모델 문자열은 운영 가용성 또는 실제 가격을 보증하지 않는다. README에 Groq 시험 모델의 작은 한글 환각 이슈가 기록됨. AI가 안전 여부를 판단하도록 변경 금지.

## 2. 개선 아키텍처
브라우저 이미지 품질/압축 → 서버 검증/쿼터 → provider adapter → 공통 JSON schema 검증/두 읽기 비교 → Label → Rule Engine → 결과. API 교체해도 Label과 Rule Engine 계약 고정. Gemini, Groq 등 기존 구현 재활용. 새 provider는 기존 SDK/adapter 구조와 test doubles에 맞춰 추가. 모델 이름/선택 순서/timeout/최대 호출수는 서버 구성으로 관리한다.

권장 인터페이스(개념): read(image: LabelImage, signal: AbortSignal): Promise<unknown>; provider 식별자와 model id, latency, usage/error category, extraction version을 비식별 운영 지표로 기록. 오류 종류 timeout/rate/busy/daily/invalid_schema로 구분; 재시도 횟수 상한, 중단/취소, 비용 한도. 공급 장애에서 근거 없는 결과를 만들어내지 않는다.

## 3. 환경변수 — 값은 절대 기록하지 않음
| 현재 | 용도 |
|---|---|
| GEMINI_API_KEY | Gemini 호출; 현재 scan-limit 비밀로도 사용되어 키 교체 시 횟수 초기화 위험 |
| GEMINI_MODEL, GEMINI_FALLBACK_MODELS | 모델 기본/예비 선택 |
| GROQ_API_KEY, GROQ_MODEL | 둘 다 설정 시 예비 판독 |
| NEXT_PUBLIC_SUPABASE_URL / ANON_KEY | 기존 DB 연결; 보안은 RLS/RPC 검증 |
| KAKAO_ADMIN_KEY | 기존 계정 삭제에 필요한 서버 전용 값 |
제안: 별도 SCAN_LIMIT_SECRET(키 교체와 이용량 분리), provider 우선순위·budget 설정. 기존 env 호환 유지 및 단계 전환, Preview/Production 분리 검증. 실제 키·프로덕션 환경 값 미수집.

## 4. 평가 및 비용 비교 (선택 미확정)
무료/저렴한 모델 후보는 비용만으로 선택하지 않는다. 최소 10장 실제 촬영(실물 포장), 확장 50~100장 다양한 라벨의 수동 정답 구축. 후보별 한국어 문자/숫자/단위/이상 이하/누락 상태 정확도, 유해 원료 false negative, 환각 false positive, p50/p95 지연, 429/timeout 비율, 이미지당 실효비용을 비교. 근거 없는 원료를 생성하는 후보는 배제. 공식 가격·무료한도·정책은 비교 시점 공식 문서 확인; 이 문서에 미검증 비용이나 모델 추천을 확정하지 않음.
실효 비용 = (요청당 호출 수 × 호출당 평균 비용 + 불일치/재시도 추가 비용) × 신규 사진 수. 캐시 적중/제품 검색은 AI 비용 없음(기타 인프라 비용은 별도). 모델별 관측값으로 월별 계산.

## 5. 이미지 최적화 및 캐시
현재 compressImage는 최장변 2400px, JPEG 품질 0.85 기본, 작은 글자 판독 검사. 서버는 4MiB 제한. 최초 기획 1024px를 무조건 적용하지 말고 글자 품질·비용 A/B 비교. 요청 크기 및 실제 이미지 포맷 검증 유지. 승인 제품 검색은 AI 0회; 새 촬영은 제품명만 일치한다고 저장 데이터 강제 적용 금지. 새 구현 시 동일 사진 해시/정확한 포장 버전 확인 후 재사용 가능성 검토. 수의학적 판독 결과는 제품 캐시에 저장하지 않는다.

## 6. 운영 및 개인정보
원본 사진은 제품 DB에 보관하지 않는 현재 정책을 유지하고 실제 provider 전송·보존·학습 정책과 UI 안내를 일치시킨다. 사용자 프로필/개인정보는 추출 모델에 보내지 않는다. 이미지 안 지시문은 비신뢰 데이터. 오류 로그에 base64, 키, 개인 식별자 저장 금지. 쿼터 장애 시 fail-open 비용 위험 점검. 한국 사용자에게 리셋 시각을 정확히 안내(현재 코드 태평양 시간 기준; KST 전환은 정책 승인 필요).
