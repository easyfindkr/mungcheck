-- 로그인한 사용자가 자기 계정을 지운다. scan_records의 기록도 함께 지워진다(on delete cascade).
-- 로그인할 때 기록을 새 계정으로 옮긴 뒤 이전 익명 사용자를 지우는 데에도 쓴다.
-- 받는 값이 없어 다른 사용자의 계정은 지울 수 없다.
create function public.delete_own_account() returns void
  language sql security definer set search_path = ''
  as $$ delete from auth.users where id = (select auth.uid()) $$;
revoke execute on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
