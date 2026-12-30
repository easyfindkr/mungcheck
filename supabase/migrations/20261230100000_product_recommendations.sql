-- 대체 상품으로 추천할 제품. 대시보드에서만 넣고 고친다.
-- 성분은 승인한 product_labels의 것을 쓰므로, 승인하지 않은 제품은 줄을 넣어도 추천되지 않는다.
create table public.product_recommendations (
  product_id uuid primary key references public.product_labels (id) on delete restrict,
  active boolean not null default true,
  -- 구매처가 없으면 둘 다 비워 둔다.
  seller text check (btrim(seller) <> ''),
  purchase_url text check (purchase_url ~ '^https://[^\s]+$'),
  -- 구매하면 수수료를 받는 링크인지. 모르면 true로 두어 화면에 알린다.
  affiliate boolean not null default true,
  created_at timestamptz not null default now(),
  check ((seller is null) = (purchase_url is null))
);

alter table public.product_recommendations enable row level security;
revoke all on public.product_recommendations from anon, authenticated;
grant select on public.product_recommendations to anon, authenticated;
create policy "추천 제품 보기" on public.product_recommendations for select to anon, authenticated using (active);
