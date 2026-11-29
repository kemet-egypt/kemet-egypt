-- 019: trust stats, social proof, reminders, partner weekly report, admin growth, smart search, special prices
create extension if not exists pg_trgm with schema extensions;

-- ===== trust: trips done + top rated =====
create or replace view public.partner_trips as
  select l.partner_id, count(*)::int as trips_done
  from public.bookings b join public.listings l on l.id = b.listing_id
  where b.status = 'done' group by l.partner_id;
grant select on public.partner_trips to anon, authenticated;
create or replace view public.listings_ranked as
  select l.*, (pp.id is not null) as p_verified, rs.avg_hours as reply_hours, coalesce(rs.replied, 0) as replied_n,
    (coalesce(rs.replied, 0) >= 2 and rs.avg_hours <= 6) as fast_reply,
    (case when pp.id is not null then 30 else 0 end
     + case when coalesce(l.rating_count, 0) > 0 then l.rating_avg * 8 + least(l.rating_count, 20) else 0 end
     + case when coalesce(rs.replied, 0) >= 2 and rs.avg_hours <= 6 then 12 else 0 end
     + case when cardinality(coalesce(l.photos, '{}')) > 0 then 10 else -25 end
     + case when l.price_usd is not null then 10 else -25 end
     + greatest(0, 10 - extract(epoch from (now() - l.created_at)) / 86400 / 6)) as rank_score,
    coalesce(pt.trips_done, 0) as trips_done,
    (coalesce(l.rating_count, 0) >= 3 and l.rating_avg >= 4.7) as top_rated
  from public.listings l
  left join public.public_partners pp on pp.id = l.partner_id
  left join public.partner_reply_stats rs on rs.partner_id = l.partner_id
  left join public.partner_trips pt on pt.partner_id = l.partner_id
  where l.active;
grant select on public.listings_ranked to anon, authenticated;

-- ===== honest social proof: views today, saves, trips done =====
create table if not exists public.listing_views_daily(
  listing_id uuid not null references public.listings on delete cascade,
  day date not null default current_date,
  n int not null default 0,
  primary key (listing_id, day));
alter table public.listing_views_daily enable row level security;
create or replace function public.track_listing_view(p_listing uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.listings set views = views + 1 where id = p_listing and active;
  if found then
    insert into public.listing_views_daily(listing_id, day, n) values (p_listing, current_date, 1)
    on conflict (listing_id, day) do update set n = public.listing_views_daily.n + 1;
  end if;
end $$;
grant execute on function public.track_listing_view(uuid) to anon, authenticated;
create or replace function public.listing_social(p_listing uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'views_today', coalesce((select n from public.listing_views_daily where listing_id = p_listing and day = current_date), 0),
    'views_week', coalesce((select sum(n) from public.listing_views_daily where listing_id = p_listing and day > current_date - 7), 0),
    'saves', (select count(*) from public.favorites where listing_id = p_listing),
    'booked_week', (select count(*) from public.bookings where listing_id = p_listing and created_at > now() - interval '7 days' and status in ('requested','confirmed','done')))
$$;
grant execute on function public.listing_social(uuid) to anon, authenticated;

-- ===== reminders for saved listings (once, after 3 days, if never booked) =====
alter table public.favorites add column if not exists reminded_at timestamptz;
create or replace function public.remind_saved_listings() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select f.user_id, f.listing_id, l.title from public.favorites f join public.listings l on l.id = f.listing_id and l.active
    where f.reminded_at is null and f.created_at < now() - interval '3 days'
      and not exists (select 1 from public.bookings b where b.tourist_id = f.user_id and b.listing_id = f.listing_id)
      and (select count(*) from public.notifications x where x.user_id = f.user_id and x.title = 'Still thinking about it?' and x.created_at > now() - interval '7 days') = 0
    limit 200
  loop
    insert into public.notifications(user_id, title, body, link) values (r.user_id, 'Still thinking about it?', 'You saved "' || r.title || '". Dates fill up fast. Open it to check availability.', 'listing.html?id=' || r.listing_id);
    update public.favorites set reminded_at = now() where user_id = r.user_id and listing_id = r.listing_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.remind_saved_listings() from public, anon, authenticated;

-- ===== partner weekly report (in-app notification) =====
create or replace function public.partner_weekly_report() returns int language plpgsql security definer set search_path = public as $$
declare p record; req int; acc int; dn int; vw int; earn numeric; n int := 0; tip text; ls int; nophoto int;
begin
  for p in select id, user_id from public.partners where status = 'approved' loop
    select count(*) into ls from public.listings where partner_id = p.id and active;
    continue when ls = 0;
    select count(*), count(*) filter (where b.status in ('confirmed','done')), count(*) filter (where b.status = 'done'), coalesce(sum(b.total_usd) filter (where b.status = 'done'), 0)
      into req, acc, dn, earn
      from public.bookings b join public.listings l on l.id = b.listing_id where l.partner_id = p.id and b.created_at > now() - interval '7 days';
    select coalesce(sum(d.n), 0) into vw from public.listing_views_daily d join public.listings l on l.id = d.listing_id where l.partner_id = p.id and d.day > current_date - 7;
    select count(*) into nophoto from public.listings where partner_id = p.id and active and cardinality(coalesce(photos, '{}')) = 0;
    tip := case when nophoto > 0 then 'Tip: ' || nophoto || ' listing(s) have no photos. Listings with photos rank higher.'
                when req = 0 and vw > 0 then 'Tip: guests are viewing your listings but not requesting. Check your prices and add more photos.'
                when req > acc then 'Tip: reply fast to requests. Quick replies earn the "Replies fast" badge.'
                else 'Keep it up. Fast replies and good reviews move you up the list.' end;
    insert into public.notifications(user_id, title, body, link) values (p.user_id, 'Your week on Kemet',
      vw || ' views, ' || req || ' new requests, ' || acc || ' accepted, ' || dn || ' trips done ($' || round(earn, 2) || ' booked). ' || tip, 'partner-dashboard.html');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.partner_weekly_report() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('kemet-saved-remind', 'kemet-partner-weekly');
    perform cron.schedule('kemet-saved-remind', '0 7 * * *', 'select public.remind_saved_listings()');
    perform cron.schedule('kemet-partner-weekly', '0 5 * * 0', 'select public.partner_weekly_report()');
  end if;
end $$;

-- ===== admin growth dashboard =====
create or replace function public.admin_growth(p_days int default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz := now() - make_interval(days => d); r jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select jsonb_build_object(
    'days', d,
    'signups', (select count(*) from public.profiles where created_at > since and role = 'tourist'),
    'new_partners', (select count(*) from public.partners where created_at > since),
    'requests', (select count(*) from public.bookings where created_at > since),
    'accepted', (select count(*) from public.bookings where created_at > since and status in ('confirmed','done')),
    'declined', (select count(*) from public.bookings where created_at > since and status = 'declined'),
    'expired', (select count(*) from public.bookings where created_at > since and status = 'expired'),
    'done', (select count(*) from public.bookings where created_at > since and status = 'done'),
    'paid_orders', (select count(*) from public.orders where created_at > since and status = 'paid'),
    'gross_usd', (select coalesce(sum(total_usd), 0) from public.orders where created_at > since and status = 'paid'),
    'views', (select coalesce(sum(n), 0) from public.listing_views_daily where day > current_date - d),
    'avg_reply_hours', (select round(avg(avg_hours)::numeric, 1) from public.partner_reply_stats),
    'top_cities', coalesce((select jsonb_agg(x) from (select l.city, count(*) n from public.bookings b join public.listings l on l.id = b.listing_id where b.created_at > since group by l.city order by n desc limit 5) x), '[]'::jsonb),
    'top_listings', coalesce((select jsonb_agg(x) from (select l.title, l.views from public.listings l where l.active order by l.views desc limit 5) x), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(x order by x.day) from (select g::date as day, (select count(*) from public.bookings b where b.created_at::date = g::date) as requests, (select coalesce(sum(n),0) from public.listing_views_daily v where v.day = g::date) as views from generate_series(current_date - least(d, 30) + 1, current_date, interval '1 day') g) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_growth(int) from public, anon;
grant execute on function public.admin_growth(int) to authenticated;

-- ===== smart search (typos, Arabic words, city/kind) =====
create table if not exists public.search_synonyms(term text primary key, en text not null);
alter table public.search_synonyms enable row level security;
drop policy if exists syn_read on public.search_synonyms;
create policy syn_read on public.search_synonyms for select using (true);
insert into public.search_synonyms(term, en) values
 ('اهرامات','pyramids'),('الاهرامات','pyramids'),('هرم','pyramid'),('الهرم','pyramid'),('الاقصر','luxor'),('الأقصر','luxor'),('اسوان','aswan'),('أسوان','aswan'),
 ('القاهرة','cairo'),('الجيزة','giza'),('اسكندرية','alexandria'),('الاسكندرية','alexandria'),('الإسكندرية','alexandria'),('شرم','sharm'),('الغردقة','hurghada'),('دهب','dahab'),('سيوة','siwa'),
 ('فندق','hotel'),('اوضة','room'),('أوضة','room'),('غرفة','room'),('شقة','apartment'),('عربية','car'),('سيارة','car'),('سواق','driver'),('مرشد','guide'),('جايد','guide'),('مطعم','restaurant'),
 ('رحلة','tour'),('جولة','tour'),('نيل','nile'),('النيل','nile'),('بحر','sea'),('البحر','sea'),('غوص','diving'),('سفاري','safari'),('متحف','museum'),('معبد','temple'),('كشري','koshari'),('مطار','airport')
on conflict (term) do nothing;
create or replace function public.search_listings(p_q text, p_limit int default 60) returns setof public.listings_ranked
language plpgsql stable security definer set search_path = public, extensions as $$
declare q text := lower(btrim(coalesce(p_q, ''))); w text; ex text := ''; en text;
begin
  if length(q) < 2 then return; end if;
  foreach w in array regexp_split_to_array(q, '\s+') loop
    select s.en into en from public.search_synonyms s where s.term = w;
    ex := ex || ' ' || coalesce(en, w);
  end loop;
  ex := btrim(ex);
  return query
    select lr.* from public.listings_ranked lr
    where greatest(
      word_similarity(ex, lower(coalesce(lr.title,'') || ' ' || coalesce(lr.city,'') || ' ' || coalesce(lr.kind,'') || ' ' || coalesce(lr.description,''))),
      case when lower(coalesce(lr.title,'') || ' ' || coalesce(lr.city,'') || ' ' || coalesce(lr.description,'')) like '%' || q || '%' then 1 else 0 end
    ) >= 0.45
    order by greatest(
      word_similarity(ex, lower(coalesce(lr.title,'') || ' ' || coalesce(lr.city,'') || ' ' || coalesce(lr.kind,''))),
      case when lower(coalesce(lr.title,'') || ' ' || coalesce(lr.city,'')) like '%' || q || '%' then 1 else 0 end) desc, lr.rank_score desc
    limit least(coalesce(p_limit, 60), 100);
end $$;
grant execute on function public.search_listings(text, int) to anon, authenticated;

-- ===== special prices: weekend, season, last minute =====
create table if not exists public.price_rules(
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  kind text not null check (kind in ('weekend','season','last_minute')),
  pct numeric not null check (pct between -60 and 100 and pct <> 0),
  date_from date, date_to date,
  days_ahead int check (days_ahead is null or days_ahead between 0 and 30),
  active boolean not null default true,
  created_at timestamptz default now(),
  check (kind <> 'season' or (date_from is not null and date_to is not null and date_to >= date_from)),
  check (kind <> 'last_minute' or days_ahead is not null));
alter table public.price_rules enable row level security;
drop policy if exists pr_read on public.price_rules;
create policy pr_read on public.price_rules for select using (active or exists (select 1 from public.listings l join public.partners p on p.id = l.partner_id where l.id = listing_id and p.user_id = auth.uid()));
drop policy if exists pr_write on public.price_rules;
create policy pr_write on public.price_rules for all
  using (exists (select 1 from public.listings l join public.partners p on p.id = l.partner_id where l.id = listing_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.listings l join public.partners p on p.id = l.partner_id where l.id = listing_id and p.user_id = auth.uid()));
grant select on public.price_rules to anon, authenticated;
grant insert, update, delete on public.price_rules to authenticated;

-- price for a given day. Matching rules add up, limited to -60% .. +100%. Admin-locked prices are not touched.
create or replace function public.eff_price(p_listing uuid, p_day date, p_base numeric) returns numeric language sql stable security definer set search_path = public as $$
  select case when p_base is null then null else round(p_base * (1 + greatest(-60, least(100, coalesce((
    select sum(r.pct) from public.price_rules r
    where r.listing_id = p_listing and r.active and not coalesce((select price_locked from public.listings where id = p_listing), false)
      and ((r.kind = 'weekend' and extract(dow from p_day) in (5, 6))
        or (r.kind = 'season' and p_day between r.date_from and r.date_to)
        or (r.kind = 'last_minute' and p_day >= current_date and p_day - current_date <= r.days_ahead))
  ), 0))) / 100), 2) end
$$;
grant execute on function public.eff_price(uuid, date, numeric) to anon, authenticated;

-- checkout uses the day price
do $$ declare def text; def2 text;
begin
  def := pg_get_functiondef('public.checkout_trip(uuid,text)'::regprocedure);
  def2 := replace(def, 'line := it.price_usd * qty;', 'line := public.eff_price(it.listing_id, it.day, it.price_usd) * qty;');
  def2 := replace(def2, 'round(it.price_usd * qty, 2), round(it.price_usd * qty * pct / 100, 2)', 'round(public.eff_price(it.listing_id, it.day, it.price_usd) * qty, 2), round(public.eff_price(it.listing_id, it.day, it.price_usd) * qty * pct / 100, 2)');
  if def2 = def or position('eff_price' in def2) = 0 then raise exception 'checkout_trip patch did not apply'; end if;
  execute def2;
end $$;
