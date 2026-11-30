-- 023: saved searches with new-listing alerts, and admin analytics. Free tier only.
create table if not exists public.saved_searches(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text, city text, min_usd numeric, max_usd numeric, q text,
  alerts boolean not null default true,
  created_at timestamptz default now()
);
alter table public.saved_searches enable row level security;
drop policy if exists ss_own on public.saved_searches;
create policy ss_own on public.saved_searches for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists saved_searches_user on public.saved_searches(user_id);

create or replace function public.saved_search_alert() returns trigger language plpgsql security definer set search_path = public as $$
declare s record; puid uuid;
begin
  if not new.active then return new; end if;
  if tg_op = 'UPDATE' and old.active then return new; end if;
  select user_id into puid from public.partners where id = new.partner_id;
  for s in select * from public.saved_searches where alerts
      and (kind is null or kind = new.kind)
      and (city is null or new.city ilike '%' || city || '%')
      and (min_usd is null or new.price_usd >= min_usd)
      and (max_usd is null or new.price_usd <= max_usd)
      and (q is null or new.title ilike '%' || q || '%' or coalesce(new.description,'') ilike '%' || q || '%')
      and user_id is distinct from puid loop
    insert into public.notifications(user_id, title, body, link) values (s.user_id, 'New match for your saved search', new.title || ' (' || s.name || ')', 'listing.html?id=' || new.id);
  end loop;
  return new;
end $$;
drop trigger if exists trg_saved_search_alert on public.listings;
create trigger trg_saved_search_alert after insert or update of active on public.listings for each row execute function public.saved_search_alert();

create or replace function public.admin_stats(p_days int default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(coalesce(p_days,30),1),365); r jsonb;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  select jsonb_build_object(
    'days', d,
    'funnel', (select jsonb_build_object('requested', count(*), 'accepted', count(*) filter (where b.status in ('confirmed','done')), 'paid', count(*) filter (where b.status in ('confirmed','done') and o.status='paid'), 'done', count(*) filter (where b.status='done'), 'declined', count(*) filter (where b.status='declined'), 'cancelled', count(*) filter (where b.status='cancelled'), 'expired', count(*) filter (where b.status='expired')) from public.bookings b left join public.orders o on o.id=b.order_id where b.created_at >= now() - make_interval(days => d)),
    'revenue', (select jsonb_build_object('gross', coalesce(sum(b.total_usd),0), 'fees', coalesce(sum(b.platform_fee_usd),0)) from public.bookings b join public.orders o on o.id=b.order_id where o.status='paid' and b.status in ('confirmed','done') and b.created_at >= now() - make_interval(days => d)),
    'daily', coalesce((select jsonb_agg(x order by x->>'day') from (select jsonb_build_object('day', to_char(g.day,'YYYY-MM-DD'), 'bookings', count(b.id), 'revenue', coalesce(sum(b.total_usd) filter (where b.status in ('confirmed','done')),0)) x from generate_series((current_date - (d-1))::timestamp, current_date::timestamp, interval '1 day') g(day) left join public.bookings b on b.created_at::date = g.day::date group by g.day) s),'[]'::jsonb),
    'top_listings', coalesce((select jsonb_agg(x) from (select jsonb_build_object('title', l.title, 'city', l.city, 'bookings', count(*)) x from public.bookings b join public.listings l on l.id=b.listing_id where b.created_at >= now() - make_interval(days => d) group by l.id, l.title, l.city order by count(*) desc limit 5) s),'[]'::jsonb),
    'top_cities', coalesce((select jsonb_agg(x) from (select jsonb_build_object('city', coalesce(l.city,'-'), 'bookings', count(*)) x from public.bookings b join public.listings l on l.id=b.listing_id where b.created_at >= now() - make_interval(days => d) group by l.city order by count(*) desc limit 5) s),'[]'::jsonb),
    'refunds', (select jsonb_build_object('requests', count(*), 'usd', coalesce(sum(refund_usd),0)) from public.refund_requests where created_at >= now() - make_interval(days => d)),
    'users', (select jsonb_build_object('total', count(*), 'new', count(*) filter (where created_at >= now() - make_interval(days => d))) from public.profiles),
    'partners', (select jsonb_build_object('total', count(*), 'approved', count(*) filter (where status='approved')) from public.partners),
    'listings', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where active)) from public.listings)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_stats(int) from public, anon;
grant execute on function public.admin_stats(int) to authenticated;
