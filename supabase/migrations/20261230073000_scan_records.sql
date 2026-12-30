-- 스캔 기록. 로그인 전에는 Supabase 익명 사용자로 저장하고, 나중에 로그인을 연결하면 같은 user_id로 이어진다.
-- 먼저 있던 public.scan_history(반려견, 상품 연결용, 비어 있음)와는 다른 테이블이며 그 테이블은 바꾸지 않는다.
-- 적용 전에 Authentication 설정에서 Anonymous sign-ins를 켜야 한다.
-- 사진과 반려견의 질환, 알레르기 정보는 저장하지 않는다.

create table public.scan_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  status text not null check (status in ('red', 'gray', 'amber', 'green')),
  label jsonb not null check (jsonb_typeof(label) = 'object' and octet_length(label::text) <= 60000),
  scanned_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index scan_records_recent on public.scan_records (user_id, scanned_at desc);

alter table public.scan_records enable row level security;

-- 로그인하지 않은 anon 역할에는 아무 권한도 주지 않는다. 익명 사용자는 authenticated 역할이다.
revoke all on public.scan_records from anon, authenticated;
grant select, insert, update, delete on public.scan_records to authenticated;

create policy "자기 기록 보기" on public.scan_records
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "자기 기록 추가" on public.scan_records
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "자기 기록 고치기" on public.scan_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "자기 기록 지우기" on public.scan_records
  for delete to authenticated using ((select auth.uid()) = user_id);
