-- 판독 기준. 앱은 5분 안에 바뀐 내용을 반영한다(src/lib/rule-store.ts).
-- 고치기: Supabase 대시보드의 Table Editor. 앱 이용자는 읽기만 할 수 있다.
-- 끄기: enabled를 false로 바꾼다. 줄을 지우면 코드에 든 기본 규칙이 다시 쓰인다.
-- 수치 기준은 출처가 있는 공개 자료만 넣을 수 있고, 주의(amber)까지만 내린다.

create table public.assessment_rules (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  enabled boolean not null default true,
  sort_order integer not null default 1000,

  -- 적용 대상: all 모든 반려견, condition 질환, allergy 알레르기
  target_kind text not null check (target_kind in ('all', 'condition', 'allergy')),
  target_id text,

  -- 확인 조건: ingredient 원료 사전, ingredient_terms 직접 적은 낱말, nutrient_limit 수치
  check_kind text not null check (check_kind in ('ingredient', 'ingredient_terms', 'nutrient_limit')),
  ingredient text,
  ingredient_name text,
  ingredient_terms text[],
  nutrient text,
  limit_basis text,
  limit_value double precision,
  limit_over text,

  -- 판독 결과: red 급여 주의, gray 확인 필요, amber 주의
  status text not null check (status in ('red', 'gray', 'amber')),
  detail text not null check (btrim(detail) <> ''),
  reference_name text,
  source text not null check (btrim(source) <> ''),
  -- 수의학 검수 날짜. 비어 있으면 검수 전이다.
  reviewed_at date,
  updated_at timestamptz not null default now(),

  constraint assessment_rules_target check (case target_kind
    when 'all' then target_id is null
    when 'condition' then coalesce(target_id in ('kidney', 'pancreatitis', 'heart', 'diabetes', 'liver', 'urolithiasis', 'joint', 'cushing', 'thyroid', 'obesity'), false)
    else coalesce(target_id in ('chicken', 'beef', 'gluten', 'egg'), false) end),
  constraint assessment_rules_check check (case check_kind
    when 'ingredient' then coalesce(ingredient in ('xylitol', 'grape', 'chocolate', 'allium', 'macadamia', 'chicken', 'beef', 'gluten', 'egg'), false)
    when 'ingredient_terms' then coalesce(btrim(ingredient_name) <> '' and cardinality(ingredient_terms) > 0
      and array_position(ingredient_terms, null) is null and array_position(ingredient_terms, '') is null, false)
    else coalesce(nutrient in ('protein', 'fat', 'fiber', 'ash', 'moisture', 'calcium', 'phosphorus', 'sodium', 'calories')
      and limit_basis in ('mg_per_100kcal', 'dry_matter_percent') and limit_value > 0 and limit_over in ('at_or_above', 'above')
      and status = 'amber' and btrim(reference_name) <> '' and source like 'https://%', false) end)
);

comment on table public.assessment_rules is '멍체크 판독 기준. 끄려면 enabled를 false로. 줄을 지우면 코드의 기본 규칙이 다시 쓰임.';

create function public.touch_assessment_rule() returns trigger
  language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
revoke execute on function public.touch_assessment_rule() from public, anon, authenticated;
create trigger touch before update on public.assessment_rules
  for each row execute function public.touch_assessment_rule();

alter table public.assessment_rules enable row level security;
revoke all on public.assessment_rules from anon, authenticated;
grant select on public.assessment_rules to anon, authenticated;
create policy "누구나 기준 보기" on public.assessment_rules for select to anon, authenticated using (true);

-- 2026-12-30에 코드에 있던 규칙을 그대로 옮긴 것
insert into public.assessment_rules
  (id, sort_order, target_kind, target_id, check_kind, ingredient, nutrient, limit_basis, limit_value, limit_over, status, detail, reference_name, source)
values
  ('toxic-xylitol', 10, 'all', null, 'ingredient', 'xylitol', null, null, null, null, 'red', '반려견에게 위험할 수 있는 원료입니다. 이미 먹었다면 바로 동물병원에 문의하세요.', null, 'https://www.fda.gov/animal-veterinary/animal-health-literacy/paws-xylitol-toxic-dogs'),
  ('toxic-grape', 20, 'all', null, 'ingredient', 'grape', null, null, null, null, 'red', '반려견에게 위험할 수 있는 원료입니다. 이미 먹었다면 바로 동물병원에 문의하세요.', null, '기획서 v1.0, https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns'),
  ('toxic-chocolate', 30, 'all', null, 'ingredient', 'chocolate', null, null, null, null, 'red', '반려견에게 위험할 수 있는 원료입니다. 이미 먹었다면 바로 동물병원에 문의하세요.', null, '기획서 v1.0, https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns'),
  ('toxic-allium', 40, 'all', null, 'ingredient', 'allium', null, null, null, null, 'gray', '반려견에게 해로울 수 있다고 알려진 원료입니다. 이미 먹었다면 동물병원에 문의하세요.', null, 'https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns'),
  ('toxic-macadamia', 50, 'all', null, 'ingredient', 'macadamia', null, null, null, null, 'gray', '반려견에게 해로울 수 있다고 알려진 원료입니다. 이미 먹었다면 동물병원에 문의하세요.', null, 'https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns'),
  ('allergy-chicken', 60, 'allergy', 'chicken', 'ingredient', 'chicken', null, null, null, null, 'red', '등록한 알레르기 원료가 원재료명에 있습니다.', null, '제품 책임자 요청 2026-12-30'),
  ('allergy-beef', 70, 'allergy', 'beef', 'ingredient', 'beef', null, null, null, null, 'red', '등록한 알레르기 원료가 원재료명에 있습니다.', null, '제품 책임자 요청 2026-12-30'),
  ('allergy-gluten', 80, 'allergy', 'gluten', 'ingredient', 'gluten', null, null, null, null, 'red', '등록한 알레르기 원료가 원재료명에 있습니다.', null, '제품 책임자 요청 2026-12-30'),
  ('allergy-egg', 90, 'allergy', 'egg', 'ingredient', 'egg', null, null, null, null, 'red', '등록한 알레르기 원료가 원재료명에 있습니다.', null, '제품 책임자 요청 2026-12-30'),
  ('kidney-phosphorus', 100, 'condition', 'kidney', 'nutrient_limit', null, 'phosphorus', 'mg_per_100kcal', 150, 'at_or_above', 'amber', '신장질환 간식 공개 기준은 100kcal당 인 150mg 미만입니다.', 'Tufts 수의영양', 'https://sites.tufts.edu/petfoodology/?p=9316'),
  ('kidney-sodium', 110, 'condition', 'kidney', 'nutrient_limit', null, 'sodium', 'mg_per_100kcal', 100, 'at_or_above', 'amber', '신장질환 간식 공개 기준은 100kcal당 나트륨 100mg 미만입니다.', 'Tufts 수의영양', 'https://sites.tufts.edu/petfoodology/?p=9316'),
  ('heart-sodium', 120, 'condition', 'heart', 'nutrient_limit', null, 'sodium', 'mg_per_100kcal', 100, 'at_or_above', 'amber', '심장질환 공개 기준은 100kcal당 나트륨 100mg 미만입니다. 약을 숨겨 먹이는 간식에 대한 수치입니다.', 'Tufts 심장', 'https://vet.tufts.edu/foster-hospital-small-animals/specialty-services/cardiology/heartsmart/heart-disease-nutrition'),
  ('pancreatitis-fat', 130, 'condition', 'pancreatitis', 'nutrient_limit', null, 'fat', 'dry_matter_percent', 15, 'above', 'amber', '췌장염 공개 기준 중 Purina의 수분 제외 지방 15% 이하를 적용했습니다. MSD 수의 매뉴얼은 이보다 엄격합니다.', 'Purina Institute', 'https://www.purinainstitute.com/sites/default/files/2022-03/Chronic-Pancreatitis-in-Dogs.pdf');
