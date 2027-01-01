-- 검토용 SQL 초안: 실제 migration 파일이 아님. 운영 DB 실행 금지.
-- 실행 전 격리된 테스트 DB에서 기존 스키마 및 권한 확인.
-- JSON: data/rule-engine/v1.1/evidence-seed.json (동일 초기 데이터).
-- 기존 assessment_rules, products, profiles, affiliate 테이블은 변경하지 않는다.
BEGIN;

-- 기존 같은 이름의 스키마가 있다면 실패하여 전체 트랜잭션을 롤백한다.
CREATE SCHEMA rule_evidence;
REVOKE ALL ON SCHEMA rule_evidence FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE rule_evidence.evidence_sources (
  id text PRIMARY KEY,
  title text NOT NULL,
  publisher text NOT NULL,
  source_url text NOT NULL CHECK (source_url LIKE 'https://%'),
  license_id text NOT NULL,
  license_url text CHECK (license_url IS NULL OR license_url LIKE 'https://%'),
  commercial_use text NOT NULL CHECK (commercial_use IN ('allowed','unknown','restricted','withdrawn')),
  transformation_use text NOT NULL CHECK (transformation_use IN ('allowed','unknown','restricted','withdrawn')),
  scope_note text NOT NULL,
  attribution text NOT NULL,
  evidence_type text NOT NULL CHECK (evidence_type IN ('official_safety','peer_reviewed_review','clinical_reference')),
  checked_at date NOT NULL,
  CHECK (commercial_use <> 'allowed' OR license_url IS NOT NULL),
  CHECK (transformation_use <> 'allowed' OR license_url IS NOT NULL)
);
CREATE TABLE rule_evidence.rule_candidates (
  id text NOT NULL,
  version text NOT NULL,
  species text NOT NULL CHECK (species = 'dog'),
  proposed_status text NOT NULL CHECK (proposed_status IN ('red','amber','gray')),
  check_kind text NOT NULL CHECK (check_kind IN ('ingredient','ingredient_terms','physical_form','nutrient_limit')),
  existing_matcher text,
  condition_id text,
  disposition text NOT NULL CHECK (disposition IN ('eligible_reference','needs_policy_review','hold_rights_scope')),
  product_scope text[] NOT NULL CHECK (cardinality(product_scope) > 0 AND array_position(product_scope,NULL) IS NULL
    AND product_scope <@ ARRAY['treat','food','prescription_food','supplement']::text[]),
  scope_note text NOT NULL,
  clinical_review_status text NOT NULL CHECK (clinical_review_status IN ('pending','reviewed')),
  reviewed_at date,
  enabled boolean NOT NULL DEFAULT FALSE CHECK (enabled = FALSE),
  PRIMARY KEY (id,version),
  CHECK ((clinical_review_status = 'reviewed') = (reviewed_at IS NOT NULL)),
  CHECK (check_kind <> 'nutrient_limit' OR (condition_id IS NOT NULL AND proposed_status='amber'))
);
CREATE TABLE rule_evidence.rule_source_links (
  rule_id text NOT NULL,
  rule_version text NOT NULL,
  source_id text NOT NULL REFERENCES rule_evidence.evidence_sources(id) ON DELETE RESTRICT,
  evidence_role text NOT NULL CHECK (evidence_role IN ('primary','supporting')),
  source_locator text NOT NULL,
  PRIMARY KEY(rule_id,rule_version,source_id),
  FOREIGN KEY(rule_id,rule_version) REFERENCES rule_evidence.rule_candidates(id,version) ON DELETE RESTRICT
);
CREATE INDEX rule_source_links_source_idx ON rule_evidence.rule_source_links(source_id);
CREATE UNIQUE INDEX rule_source_links_one_primary_idx
  ON rule_evidence.rule_source_links(rule_id,rule_version) WHERE evidence_role='primary';

-- 전용 비공개 스키마, RLS 기본 거부. 이번 단계에서는 앱이나 서비스 역할에 권한을 주지 않는다.
ALTER TABLE rule_evidence.evidence_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE rule_evidence.rule_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE rule_evidence.rule_source_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA rule_evidence FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO rule_evidence.evidence_sources (id, title, publisher, source_url, license_id, license_url, commercial_use, transformation_use, scope_note, attribution, evidence_type, checked_at) VALUES
  ('FDA-XYLITOL', 'Paws Off! Xylitol is Toxic to Dogs', 'U.S. Food and Drug Administration', 'https://www.fda.gov/animal-veterinary/animal-health-literacy/paws-xylitol-toxic-dogs', 'FDA-PUBLIC-DOMAIN', 'https://www.fda.gov/about-fda/about-website/website-policies', 'allowed', 'allowed', 'FDA 자체 자료만. 반려견 자일리톨 위해 정보; 함량·급여량 판정 없음.', 'FDA, Paws Off! Xylitol is Toxic to Dogs. 한국어 요약 및 규칙은 얌얌체크 작성.', 'official_safety', '2027-01-01'),
  ('FDA-EDIBLE', 'Potentially Dangerous Items for Your Pet', 'U.S. Food and Drug Administration', 'https://www.fda.gov/animal-veterinary/animal-health-literacy/potentially-dangerous-items-your-pet', 'FDA-PUBLIC-DOMAIN', 'https://www.fda.gov/about-fda/about-website/website-policies', 'allowed', 'allowed', 'FDA 자체 자료의 반려동물 섭취 위해 정보; 개에게 해당하는 원료만 적용. 위해 정도는 섭취량 등에 따라 달라진다.', 'FDA, Potentially Dangerous Items for Your Pet. 한국어 요약 및 규칙은 얌얌체크 작성.', 'official_safety', '2027-01-01'),
  ('CC-BY-TOX-2016', 'Household Food Items Toxic to Dogs and Cats', 'C. Cortinovis & F. Caloni; Frontiers in Veterinary Science', 'https://doi.org/10.3389/fvets.2016.00026', 'CC-BY-4.0', 'https://creativecommons.org/licenses/by/4.0/', 'allowed', 'allowed', '2016년 반려견·반려묘 식품 위해 문헌 검토. 원료 존재에 따른 참고 경고; 독성량 추정에 사용하지 않음.', 'Cortinovis C, Caloni F (2016), Household Food Items Toxic to Dogs and Cats, Front. Vet. Sci. 3:26, doi:10.3389/fvets.2016.00026. CC BY 4.0. 한국어 요약·규칙화: 얌얌체크.', 'peer_reviewed_review', '2027-01-01'),
  ('TUFTS-CKD', 'What Treats Can I Give My Dog With Kidney Disease?', 'Tufts University Petfoodology', 'https://sites.tufts.edu/petfoodology/?p=9316', 'RIGHTS-UNCONFIRMED', NULL, 'unknown', 'unknown', '대부분의 만성 신장질환 환자 간식의 참고 문맥. 권리와 적용 범위 확인 전 신규 규칙으로 배포하지 않음.', 'Tufts Petfoodology (Deborah E. Linder; Megan Gibeley). 링크 및 출처만 저장.', 'clinical_reference', '2027-01-01'),
  ('TUFTS-HEART', 'Heart Disease - Nutrition', 'Tufts University Cummings School of Veterinary Medicine', 'https://vet.tufts.edu/foster-hospital-small-animals/specialty-services/cardiology/heartsmart/heart-disease-nutrition', 'RIGHTS-UNCONFIRMED', NULL, 'unknown', 'unknown', '투약용 간식 문맥의 기존 수치. 모든 심장질환 및 제품으로 확대하지 않음.', 'Tufts Cummings School of Veterinary Medicine. 링크 및 출처만 저장.', 'clinical_reference', '2027-01-01'),
  ('PURINA-PANC', 'Chronic Pancreatitis in Dogs', 'Purina Institute', 'https://www.purinainstitute.com/centresquare/therapeutic-nutrition/canine-chronic-pancreatitis', 'RIGHTS-UNCONFIRMED', NULL, 'unknown', 'unknown', '특정 회복기 식단 관련 자료. 모든 췌장염 환자나 간식에 일반화하지 않음.', 'Purina Institute. 링크 및 출처만 저장.', 'clinical_reference', '2027-01-01');

INSERT INTO rule_evidence.rule_candidates (id, version, species, proposed_status, check_kind, existing_matcher, condition_id, disposition, product_scope, scope_note, clinical_review_status, reviewed_at, enabled) VALUES
  ('toxic-xylitol', '1.1.0-draft.1', 'dog', 'red', 'ingredient', 'xylitol', NULL, 'eligible_reference', ARRAY['treat', 'food', 'prescription_food', 'supplement']::text[], '원재료 표시에서 실제 원료가 확실히 확인된 경우만. 향·부정표시·불확실 OCR은 별도 처리.', 'pending', NULL, FALSE),
  ('toxic-grape', '1.1.0-draft.1', 'dog', 'red', 'ingredient', 'grape', NULL, 'eligible_reference', ARRAY['treat', 'food', 'prescription_food', 'supplement']::text[], '원재료 표시에서 실제 원료가 확실히 확인된 경우만. 향·부정표시·불확실 OCR은 별도 처리. 포도당·포도씨는 제외.', 'pending', NULL, FALSE),
  ('toxic-chocolate', '1.1.0-draft.1', 'dog', 'red', 'ingredient', 'chocolate', NULL, 'eligible_reference', ARRAY['treat', 'food', 'prescription_food', 'supplement']::text[], '원재료 표시에서 실제 원료가 확실히 확인된 경우만. 향·부정표시·불확실 OCR은 별도 처리.', 'pending', NULL, FALSE),
  ('toxic-onion-garlic', '1.1.0-draft.1', 'dog', 'red', 'ingredient_terms', 'toxic-onion-garlic', NULL, 'eligible_reference', ARRAY['treat', 'food', 'prescription_food', 'supplement']::text[], '원재료 표시에서 실제 원료가 확실히 확인된 경우만. 향·부정표시·불확실 OCR은 별도 처리.', 'pending', NULL, FALSE),
  ('toxic-macadamia', '1.1.0-draft.1', 'dog', 'red', 'ingredient', 'macadamia', NULL, 'eligible_reference', ARRAY['treat', 'food', 'prescription_food', 'supplement']::text[], '원재료 표시에서 실제 원료가 확실히 확인된 경우만. 향·부정표시·불확실 OCR은 별도 처리.', 'pending', NULL, FALSE),
  ('toxic-allium', '1.1.0-draft.1', 'dog', 'red', 'ingredient_terms', 'toxic-allium', NULL, 'needs_policy_review', ARRAY['treat', 'food', 'prescription_food', 'supplement']::text[], '기존 gray에서 red 변경 제안. 원료 명확성·오탐 테스트와 제품 책임자 결정 필요.', 'pending', NULL, FALSE),
  ('physical-bone', '1.1.0-draft.1', 'dog', 'amber', 'physical_form', NULL, NULL, 'needs_policy_review', ARRAY['treat']::text[], '실제 뼈 형태 확인 필요. 골분·추출물과 별개. 형태 검출 방식 미구현.', 'pending', NULL, FALSE),
  ('kidney-phosphorus', '1.1.0-draft.1', 'dog', 'amber', 'nutrient_limit', 'kidney-phosphorus', 'kidney', 'hold_rights_scope', ARRAY['treat']::text[], '진단된 CKD 간식 참고. 기존 수치 이관 보류.', 'pending', NULL, FALSE),
  ('kidney-sodium', '1.1.0-draft.1', 'dog', 'amber', 'nutrient_limit', 'kidney-sodium', 'kidney', 'hold_rights_scope', ARRAY['treat']::text[], '진단된 CKD 간식 참고. 기존 수치 이관 보류.', 'pending', NULL, FALSE),
  ('heart-sodium', '1.1.0-draft.1', 'dog', 'amber', 'nutrient_limit', 'heart-sodium', 'heart', 'hold_rights_scope', ARRAY['treat']::text[], '투약용 간식 문맥 제한. 기존 수치 이관 보류.', 'pending', NULL, FALSE),
  ('pancreatitis-fat', '1.1.0-draft.1', 'dog', 'amber', 'nutrient_limit', 'pancreatitis-fat', 'pancreatitis', 'hold_rights_scope', ARRAY['food']::text[], '특정 회복기 식단에 한정. 기존 수치 이관 보류.', 'pending', NULL, FALSE);

INSERT INTO rule_evidence.rule_source_links (rule_id, rule_version, source_id, evidence_role, source_locator) VALUES
  ('toxic-xylitol', '1.1.0-draft.1', 'FDA-XYLITOL', 'primary', '본문 자일리톨 설명 및 병원 문의'),
  ('toxic-grape', '1.1.0-draft.1', 'FDA-EDIBLE', 'primary', 'Edible Dangers'),
  ('toxic-grape', '1.1.0-draft.1', 'CC-BY-TOX-2016', 'supporting', '원료별 위해 검토'),
  ('toxic-chocolate', '1.1.0-draft.1', 'FDA-EDIBLE', 'primary', 'Edible Dangers'),
  ('toxic-chocolate', '1.1.0-draft.1', 'CC-BY-TOX-2016', 'supporting', '원료별 위해 검토'),
  ('toxic-onion-garlic', '1.1.0-draft.1', 'FDA-EDIBLE', 'primary', 'Edible Dangers'),
  ('toxic-onion-garlic', '1.1.0-draft.1', 'CC-BY-TOX-2016', 'supporting', '원료별 위해 검토'),
  ('toxic-macadamia', '1.1.0-draft.1', 'FDA-EDIBLE', 'primary', 'Edible Dangers'),
  ('toxic-macadamia', '1.1.0-draft.1', 'CC-BY-TOX-2016', 'supporting', '원료별 위해 검토'),
  ('toxic-xylitol', '1.1.0-draft.1', 'CC-BY-TOX-2016', 'supporting', 'Xylitol'),
  ('toxic-allium', '1.1.0-draft.1', 'CC-BY-TOX-2016', 'primary', 'Allium spp.'),
  ('physical-bone', '1.1.0-draft.1', 'FDA-EDIBLE', 'primary', 'Edible Dangers: physical obstruction'),
  ('kidney-phosphorus', '1.1.0-draft.1', 'TUFTS-CKD', 'primary', '간식 영양성분 확인 관련 질문'),
  ('kidney-sodium', '1.1.0-draft.1', 'TUFTS-CKD', 'primary', '간식 영양성분 확인 관련 질문'),
  ('heart-sodium', '1.1.0-draft.1', 'TUFTS-HEART', 'primary', 'Food Suggestions for Giving Medications'),
  ('pancreatitis-fat', '1.1.0-draft.1', 'PURINA-PANC', 'primary', '회복기 식단 관련 Key Messages');

-- 초기 seed 무결성 테스트: 하나라도 실패하면 COMMIT 전 전체 롤백.
DO $$
BEGIN
  IF (SELECT count(*) FROM rule_evidence.evidence_sources) <> 6
     OR (SELECT count(*) FROM rule_evidence.rule_candidates) <> 11
     OR (SELECT count(*) FROM rule_evidence.rule_source_links) <> 16 THEN
    RAISE EXCEPTION 'unexpected seed row counts';
  END IF;
  IF EXISTS (SELECT 1 FROM rule_evidence.rule_candidates r
    WHERE NOT EXISTS (SELECT 1 FROM rule_evidence.rule_source_links l
      WHERE l.rule_id=r.id AND l.rule_version=r.version AND l.evidence_role='primary'))
  THEN RAISE EXCEPTION 'missing primary evidence'; END IF;
  IF EXISTS (SELECT 1 FROM rule_evidence.rule_candidates r
    JOIN rule_evidence.rule_source_links l ON l.rule_id=r.id AND l.rule_version=r.version
    JOIN rule_evidence.evidence_sources s ON s.id=l.source_id
    WHERE r.disposition='eligible_reference' AND
    (s.commercial_use <> 'allowed' OR s.transformation_use <> 'allowed'))
  THEN RAISE EXCEPTION 'unconfirmed source rights'; END IF;
  IF EXISTS (SELECT 1 FROM rule_evidence.rule_candidates WHERE enabled)
  THEN RAISE EXCEPTION 'draft rule enabled'; END IF;
  IF has_schema_privilege('anon','rule_evidence','USAGE')
     OR has_schema_privilege('authenticated','rule_evidence','USAGE')
     OR has_schema_privilege('service_role','rule_evidence','USAGE')
  THEN RAISE EXCEPTION 'private schema exposed'; END IF;
END $$;

COMMIT;
-- 검수 후 별도 마이그레이션에서 승인된 스냅샷과 서버 읽기/API 정책 설계.
-- 기존 엔진과 연결하는 단계에서 권리 철회·규칙 비활성 tombstone·누락/범위 확인 테스트 필수.
