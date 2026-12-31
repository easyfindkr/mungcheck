# Supabase 데이터 구조 및 캐시 명세

- 프로젝트: 얌얌체크 (YamYamCheck / 저장소 mungcheck)
- 문서 버전: v1.0 | 기준일: 2026-12-31 (KST)
- 상태: 코드·README 기반 확인; 실제 운영 DB 및 RLS 검증 전
- 코드 검토 기준: GitHub main [d02f780](https://github.com/easyfindkr/mungcheck/commit/d02f78017e82650923dd4580ec269b839823b7f8)

## 1. 원칙
운영 Supabase는 변경하지 않는다. 현재 migrations/와 TS 타입을 먼저 읽고 실제 테이블/권한/인덱스 목록을 read-only로 확인한다. 기존 스키마 초기화 금지. 아래는 확인된 이름/책임과 논리 설계, SQL 마이그레이션 아님.

## 2. 현재 확인된 데이터 구조
| 객체 | 현재 역할/확인된 필드 |
|---|---|
| assessment_rules | id, enabled, sort_order, target_kind/id, check_kind, ingredient/name/terms, nutrient, limit_basis/value/over, status, detail, reference_name, source, reviewed_at, updated_at |
| product_labels | id, label(JSON), name_key, approved, last_seen_at, changed_at, photo_count 등; 이름과 성분 버전으로 관리 |
| product_recommendations | product_id, seller, purchase_url, affiliate, active; 승인 제품 조인 |
| RPC submit_product_label | 새 추출 제품 검토 대기 저장; 접근 제한/입력 검사 확인 필요 |
| 사용자 기록 및 인증 | 기존 account.ts, Supabase auth/기록 동기화와 계정 삭제 마이그레이션; 실제 테이블 명/정책은 migrations 확인 |
| 견종 정보 | 기존 breeds/profile/diseaseGuide 데이터와 Supabase 조회; 실제 테이블 구조 재확인 |
| 스캔 이용량 | 기존 scan-limit 및 RPC; 키 로테이션과 장애 정책 검토 |

## 3. 제품 캐시 흐름
새 사진 → AI 두 읽기/교차 검증 → 제품명·원재료가 완전하고 결과 합치기/불일치가 없으면 검토 대기 저장 → 관리자 실제 포장 대조 후 approve → 이름 검색 → 현재 포장과 동일 여부 확인 → Label 재사용 → 현재 프로필/규칙으로 다시 assess. 이름 같아도 다른 성분이면 다른 버전. 리뉴얼 의심/1년 경과 제품은 추천·검색 제외 정책 유지 및 검증. 상품별 확인 날짜 표시.

## 4. 논리 모델 개선 후보 (신규 테이블 무조건 생성 금지)
- product_label_version: 기존 product_labels 확장 또는 호환 뷰. 바코드(선택), normalized name, content fingerprint, 원문 JSON, 출처, 최초/최근 확인, 승인 상태, 추출 스키마 버전. 바코드만 같다고 내용 동일 가정 금지.
- rule_source: source identifier, URL/DOI, 확인일, 연구 적용 범위, review_status, reviewed_by/at, 라이선스와 변경 기록. 현재 assessment_rules에 존재하는 출처/검수 컬럼과 중복하지 않도록 확장 방식 검토.
- breed_age_reference: breed, age band, condition, measure(유병률/상대위험/빈도 구분), 모집단/분모, source, checked_at, review_status. 실제 자료 확인 전 값 없음.
- history/bookmark: 기존 사용자 저장 구조 확장, user_id 소유권 기반. 제품 버전/규칙 버전과 판독 조건 표기; 개인 프로필을 공유 제품 DB와 분리. 비회원 저장/동기화/삭제 정책 점검. 익명화 데이터 분석은 동의·정책 확인 전 별도 수집하지 않음.
- affiliate offer: 기존 product_recommendations 이용, seller URL, active/affiliate, 검증 시각. 제휴 링크 호스트·HTTPS·광고 표기 검증. 클릭 지표는 최소 비식별 데이터만.

## 5. 보안 체크
RLS 활성 및 사용자별 SELECT/INSERT/UPDATE/DELETE 권한, anon에게 승인 전 제품/사용자 기록 노출 금지, admin 승인/규칙 수정 제한. RPC의 security definer/search_path, GRANT/REVOKE, 입력 크기/검증, 제한 우회 검토. 과거 정적 리뷰에서 공개 RPC 및 quota fail-open 가능성이 확인되었으나 실제 운영 정책/재현은 미확인. 서버 전용 비밀과 공개 anon key 구분. 우회 및 키 유출 테스트. 계정/기록 삭제 확인 및 백업/복구 계획.

## 6. 적용 절차
실제 read-only schema inventory → 기존 migration 충돌 검사 → 별도 Preview/test DB 또는 안전한 복제 환경 → SQL 리뷰/RLS 테스트 및 롤백 SQL → Hank 승인 → 운영 마이그레이션 → 결과 검증. 기존 Vercel Preview가 Production DB를 가리킬 수 있으므로 실제 연결값 확인 후 테스트.
