-- 020: private chat presence + honest trust claims
-- A. Presence channel kcp-<booking> becomes private: only the booking's tourist and partner user (status confirmed/done).
create or replace function public.can_presence(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings bk
    left join public.listings l on l.id = bk.listing_id
    left join public.partners p on p.id = l.partner_id
    where bk.id = b and bk.status in ('confirmed','done')
      and (bk.tourist_id = auth.uid() or p.user_id = auth.uid()));
$$;
revoke all on function public.can_presence(uuid) from public, anon;
grant execute on function public.can_presence(uuid) to authenticated;

drop policy if exists kcp_read on realtime.messages;
drop policy if exists kcp_write on realtime.messages;
create policy kcp_read on realtime.messages for select to authenticated
  using (realtime.topic() ~ '^kcp-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         and public.can_presence(substr(realtime.topic(),5)::uuid));
create policy kcp_write on realtime.messages for insert to authenticated
  with check (realtime.topic() ~ '^kcp-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         and public.can_presence(substr(realtime.topic(),5)::uuid));

-- B. Badges and counts use real activity only: never sample listings, never test accounts (@example.invalid).
create or replace function public.is_real_booking(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bookings bo
    join public.listings l on l.id = bo.listing_id
    join auth.users u on u.id = bo.tourist_id
    where bo.id = b and coalesce(l.attributes->>'sample','') <> 'true'
      and u.email not ilike '%@example.invalid' and u.email not ilike '%@example.test');
$$;
revoke all on function public.is_real_booking(uuid) from public, anon, authenticated;

create or replace view public.partner_trips as
  select l.partner_id, (count(*))::integer as trips_done
  from public.bookings b join public.listings l on l.id = b.listing_id
  where b.status = 'done' and public.is_real_booking(b.id) group by l.partner_id;

create or replace function public.listing_social(p_listing uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.listings where id=p_listing and coalesce(attributes->>'sample','')='true')
    then jsonb_build_object('views_today',0,'views_week',0,'saves',0,'booked_week',0)
    else jsonb_build_object(
      'views_today', coalesce((select n from public.listing_views_daily where listing_id=p_listing and day=current_date),0),
      'views_week', coalesce((select sum(n) from public.listing_views_daily where listing_id=p_listing and day>current_date-7),0),
      'saves', (select count(*) from public.favorites f join auth.users u on u.id=f.user_id where f.listing_id=p_listing and u.email not ilike '%@example.invalid'),
      'booked_week', (select count(*) from public.bookings bo where bo.listing_id=p_listing and bo.created_at>now()-interval '7 days' and bo.status in ('requested','confirmed','done') and public.is_real_booking(bo.id))) end
$$;

create or replace view public.listings_ranked as
SELECT l.id, l.partner_id, l.kind, l.title, l.description, l.city, l.price_usd, l.price_unit, l.attributes, l.photos, l.active, l.created_at, l.lat, l.lng, l.rating_avg, l.rating_count, l.price_locked, l.views, l.sort_order,
 (pp.id IS NOT NULL AND coalesce(l.attributes->>'sample','') <> 'true') AS p_verified,
 rs.avg_hours AS reply_hours, COALESCE(rs.replied, 0) AS replied_n,
 ((COALESCE(rs.replied, 0) >= 2) AND (rs.avg_hours <= (6)::numeric) AND coalesce(l.attributes->>'sample','') <> 'true') AS fast_reply,
 (((((( CASE WHEN (pp.id IS NOT NULL) THEN 30 ELSE 0 END)::numeric + CASE WHEN (COALESCE(l.rating_count, 0) > 0) THEN ((l.rating_avg * (8)::numeric) + (LEAST(l.rating_count, 20))::numeric) ELSE (0)::numeric END) + ( CASE WHEN ((COALESCE(rs.replied, 0) >= 2) AND (rs.avg_hours <= (6)::numeric)) THEN 12 ELSE 0 END)::numeric) + ( CASE WHEN (cardinality(COALESCE(l.photos, '{}'::text[])) > 0) THEN 10 ELSE '-25'::integer END)::numeric) + ( CASE WHEN (l.price_usd IS NOT NULL) THEN 10 ELSE '-25'::integer END)::numeric) + GREATEST((0)::numeric, ((10)::numeric - ((EXTRACT(epoch FROM (now() - l.created_at)) / (86400)::numeric) / (6)::numeric)))) AS rank_score,
 CASE WHEN coalesce(l.attributes->>'sample','') = 'true' THEN 0 ELSE COALESCE(pt.trips_done, 0) END AS trips_done,
 ((COALESCE(l.rating_count, 0) >= 3) AND (l.rating_avg >= 4.7) AND coalesce(l.attributes->>'sample','') <> 'true') AS top_rated
FROM (((listings l LEFT JOIN public_partners pp ON ((pp.id = l.partner_id))) LEFT JOIN partner_reply_stats rs ON ((rs.partner_id = l.partner_id))) LEFT JOIN partner_trips pt ON ((pt.partner_id = l.partner_id)))
WHERE l.active;

-- Fix: views and rpcs that call is_real_booking run for anon/authenticated, so they need execute (returns only a boolean).
grant execute on function public.is_real_booking(uuid) to anon, authenticated;
