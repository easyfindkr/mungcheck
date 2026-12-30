-- 제품 책임자 결정 2026-12-30: 마늘, 양파, 마카다미아는 급여 주의.
-- 같은 규칙에 묶여 있던 대파, 쪽파, 부추는 정하지 않았으므로 확인 필요로 남긴다.
update public.assessment_rules
  set check_kind = 'ingredient_terms', ingredient = null, ingredient_name = '대파·부추류',
      ingredient_terms = array['대파', '쪽파', '부추', 'leek', 'leeks', 'chive', 'chives']
  where id = 'toxic-allium';

insert into public.assessment_rules (id, sort_order, target_kind, check_kind, ingredient_name, ingredient_terms, status, detail, source)
values ('toxic-onion-garlic', 35, 'all', 'ingredient_terms', '양파·마늘', array['양파', '어니언', '마늘', '갈릭', 'onion', 'onions', 'garlic'], 'red',
  '반려견에게 위험할 수 있는 원료입니다. 이미 먹었다면 바로 동물병원에 문의하세요.',
  '제품 책임자 결정 2026-12-30, https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns');

update public.assessment_rules
  set status = 'red', detail = '반려견에게 위험할 수 있는 원료입니다. 이미 먹었다면 바로 동물병원에 문의하세요.',
      source = '제품 책임자 결정 2026-12-30, https://www.akc.org/expert-advice/health/dont-feed-your-dog-these-foods-fda-warns'
  where id = 'toxic-macadamia';
