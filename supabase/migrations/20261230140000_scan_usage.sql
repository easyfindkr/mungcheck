-- 하루 사진 판독 횟수. 한국 시간 자정에 새로 센다. 횟수의 한도는 src/lib/scan-limit.ts에 있다.
-- key는 서버만 아는 값으로 바꾼 것이라 계정 번호나 IP 주소로 되돌릴 수 없고, 다른 사람의 횟수를 바꿀 수도 없다.

create table public.scan_usage (
  day date not null,
  key text not null check (key ~ '^[0-9a-f]{64}$'),
  used integer not null default 0 check (used >= 0),
  primary key (day, key)
);
alter table public.scan_usage enable row level security;
revoke all on public.scan_usage from anon, authenticated;

-- 모든 key가 한도 안이면 한 번씩 더하고 null을, 아니면 아무것도 더하지 않고 한도에 닿은 key를 돌려준다.
create function public.use_scan(p_keys text[], p_limits integer[]) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_blocked text;
begin
  if coalesce(cardinality(p_keys), 0) not between 1 and 2 or cardinality(p_limits) is distinct from cardinality(p_keys)
    or array_position(p_limits, null) is not null
    or exists (select 1 from unnest(p_keys) k where k is null or k !~ '^[0-9a-f]{64}$') then
    raise exception 'invalid scan usage' using errcode = '22023';
  end if;
  delete from public.scan_usage where day < v_day;
  -- 누군가 마구 불러도 표가 끝없이 커지지 않게 한다.
  if (select count(*) from public.scan_usage) >= 20000 then return null; end if;

  -- 같은 사람이 동시에 여러 장을 보내도 한도를 넘지 않게 줄을 잠근다. 서로 기다리지 않게 늘 같은 순서로 잠근다.
  insert into public.scan_usage (day, key) select distinct v_day, k from unnest(p_keys) k order by k on conflict do nothing;
  perform 1 from public.scan_usage where day = v_day and key = any (p_keys) order by key for update;

  select u.key into v_blocked
    from unnest(p_keys, p_limits) with ordinality as q (key, max, position)
    join public.scan_usage u on u.day = v_day and u.key = q.key
    where u.used >= q.max order by q.position limit 1;
  if v_blocked is null then
    update public.scan_usage set used = used + 1 where day = v_day and key = any (p_keys);
  end if;
  return v_blocked;
end $$;

-- 판독하지 못한 사진은 횟수에서 뺀다.
create function public.return_scan(p_keys text[]) returns void
  language sql security definer set search_path = ''
  as $$ update public.scan_usage set used = greatest(used - 1, 0) where day = (now() at time zone 'Asia/Seoul')::date and key = any (p_keys) $$;

revoke execute on function public.use_scan(text[], integer[]), public.return_scan(text[]) from public;
grant execute on function public.use_scan(text[], integer[]), public.return_scan(text[]) to anon, authenticated;
