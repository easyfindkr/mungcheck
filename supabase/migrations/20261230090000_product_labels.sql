-- 제품 성분 자료. 사진에서 읽은 성분표를 검토 대기로 모으고, 승인한 것만 다른 이용자가 찾을 수 있다.
-- 승인: 대시보드의 Table Editor에서 포장과 비교한 뒤 approved를 true로 바꾼다.
-- 이름이 같아도 성분이 다르면 다른 줄이 된다(리뉴얼, 잘못 읽은 값).
-- 사진, 반려견 정보, 이용자 정보는 저장하지 않는다. photo_hash는 같은 사진을 두 번 세지 않으려는 값이다.
-- 먼저 있던 public.scanned_products는 제품명마다 한 줄만 둘 수 있어 쓰지 않으며, 바꾸지 않는다.

create table public.product_labels (
  id uuid primary key default gen_random_uuid(),
  approved boolean not null default false,
  product_name text not null,
  -- 검토할 때 보기 쉽게 적은 원재료
  ingredients_text text not null,
  -- 이 성분으로 읽힌 서로 다른 사진 수
  photo_count integer not null default 1,
  label jsonb not null check (jsonb_typeof(label) = 'object' and octet_length(label::text) <= 60000),
  name_key text not null,
  content_key text not null unique,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- 같은 이름이 다른 성분으로 처음 읽힌 때
  changed_at timestamptz
);
create index product_labels_name on public.product_labels (name_key);

create table public.product_label_photos (
  product_id uuid not null references public.product_labels (id) on delete cascade,
  photo_hash text not null,
  primary key (product_id, photo_hash)
);

alter table public.product_labels enable row level security;
alter table public.product_label_photos enable row level security;
revoke all on public.product_labels, public.product_label_photos from anon, authenticated;
grant select (id, approved, product_name, label, name_key, last_seen_at, changed_at) on public.product_labels to anon, authenticated;
create policy "승인한 제품 보기" on public.product_labels for select to anon, authenticated using (approved);

-- src/lib/product-cache.ts의 nameKey와 같아야 한다.
create function public.product_key(value text) returns text
  language sql immutable set search_path = ''
  as $$ select lower(regexp_replace(normalize(value, NFKC), '[\s!-/:-@\[-`{-~·]', '', 'g')) $$;

-- 앱이 읽은 성분표를 검토 대기로 넣는다. 이미 있는 줄의 성분이나 승인 여부는 바꾸지 못한다.
create function public.submit_product_label(p_label jsonb, p_photo_hash text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(p_label ->> 'productName');
  v_name_key text := public.product_key(v_name);
  v_content_key text;
  v_id uuid;
begin
  if jsonb_typeof(p_label) is distinct from 'object' or octet_length(p_label::text) > 60000
    or coalesce(v_name_key, '') = '' or length(v_name) > 100
    or p_label ->> 'ingredientsVisibility' is distinct from 'complete'
    or p_label ->> 'analysisVisibility' is distinct from 'complete'
    or jsonb_typeof(p_label -> 'ingredients') is distinct from 'array' or jsonb_typeof(p_label -> 'nutrients') is distinct from 'array'
    or jsonb_array_length(p_label -> 'ingredients') = 0
    or coalesce(p_photo_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid product label' using errcode = '22023';
  end if;

  select md5(jsonb_build_array(
    v_name_key,
    (select jsonb_agg(public.product_key(i.value) order by i.ordinality) from jsonb_array_elements_text(p_label -> 'ingredients') with ordinality i),
    (select jsonb_agg(jsonb_build_array(n -> 'id', n -> 'state', n -> 'value', n -> 'unit', n -> 'qualifier') order by n ->> 'id') from jsonb_array_elements(p_label -> 'nutrients') n)
  )::text) into v_content_key;

  select id into v_id from public.product_labels where content_key = v_content_key;
  if v_id is null then
    -- 누군가 마구 넣어도 표가 끝없이 커지지 않게 한다.
    if (select count(*) from public.product_labels where not approved) >= 5000 then return; end if;
    insert into public.product_labels (product_name, ingredients_text, label, name_key, content_key)
    values (v_name, (select string_agg(i.value, ', ' order by i.ordinality) from jsonb_array_elements_text(p_label -> 'ingredients') with ordinality i), p_label, v_name_key, v_content_key)
    on conflict (content_key) do nothing returning id into v_id;
    if v_id is null then return; end if;
    insert into public.product_label_photos values (v_id, p_photo_hash);
    update public.product_labels set changed_at = now() where name_key = v_name_key and id <> v_id;
    return;
  end if;

  insert into public.product_label_photos values (v_id, p_photo_hash) on conflict do nothing;
  if found then
    update public.product_labels set photo_count = photo_count + 1, last_seen_at = now() where id = v_id;
  end if;
end $$;
revoke execute on function public.submit_product_label(jsonb, text) from public;
grant execute on function public.submit_product_label(jsonb, text) to anon, authenticated;
