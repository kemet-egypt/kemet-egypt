-- 017: pay-by deadline, ranking, favorites, views, featured order, reply stats
alter table public.bookings add column if not exists pay_by timestamptz;
alter table public.bookings add column if not exists pay_reminded boolean default false;
alter table public.bookings add column if not exists expire_reason text;
alter table public.listings add column if not exists views int not null default 0;
alter table public.listings add column if not exists sort_order int not null default 0;
update public.platform_settings set value = value || '{"pay_hours": 24}'::jsonb where key = 'booking' and not (value ? 'pay_hours');

create or replace function public.bookings_set_payby() returns trigger language plpgsql security definer set search_path = public as $$
declare hrs numeric;
begin
  if new.status = 'confirmed' and old.status = 'requested' then
    select coalesce((value->>'pay_hours')::numeric, 24) into hrs from public.platform_settings where key = 'booking';
    hrs := coalesce(hrs, 24);
    new.pay_by := greatest(now() + interval '1 hour', least(now() + hrs * interval '1 hour', new.starts_at - interval '1 hour'));
  end if;
  return new;
end $$;
drop trigger if exists bookings_payby_t on public.bookings;
create trigger bookings_payby_t before update on public.bookings for each row execute function public.bookings_set_payby();

create or replace function public.notify_booking() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid; ltitle text; hrs text;
begin
  select p.user_id, l.title into owner, ltitle from public.listings l join public.partners p on p.id = l.partner_id where l.id = new.listing_id;
  if tg_op = 'INSERT' then
    if owner is not null then
      insert into public.notifications(user_id, title, body, link) values (owner, 'New booking request: accept or decline', ltitle || '. Please respond before ' || to_char(new.respond_by at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') || ' (Cairo time).', 'partner-dashboard.html');
    end if;
    insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Request sent, waiting for the partner', ltitle || '. You will pay and can chat once the partner accepts.', 'account.html');
  elsif new.status is distinct from old.status then
    if new.status = 'confirmed' then
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Booking accepted', ltitle || '. Accepted! Pay by ' || to_char(new.pay_by at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') || ' (Cairo time) or the booking is released. You can chat with the partner now.', 'account.html');
    elsif new.status = 'declined' then
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Booking declined', ltitle || '. Reason: ' || coalesce(new.decline_reason, '-') || '. Nothing is charged, or any payment is refunded in full.', 'account.html');
    elsif new.status = 'expired' and new.expire_reason = 'unpaid' then
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Booking released: not paid in time', ltitle || '. The payment deadline passed, so the dates were released. You can book again any time.', 'account.html');
      if owner is not null then insert into public.notifications(user_id, title, body, link) values (owner, 'Booking released: guest did not pay', ltitle || '. The guest did not pay in time, so the dates are free again.', 'partner-dashboard.html'); end if;
    elsif new.status = 'expired' then
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Request expired', ltitle || '. The partner did not respond in time. Nothing is charged, or any payment is refunded in full.', 'account.html');
      if owner is not null then insert into public.notifications(user_id, title, body, link) values (owner, 'Booking request expired', ltitle || '. You did not respond in time and the dates were released.', 'partner-dashboard.html'); end if;
    else
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Booking ' || new.status, ltitle, 'account.html');
      if new.status = 'cancelled' and owner is not null then
        insert into public.notifications(user_id, title, body, link) values (owner, 'Booking cancelled', ltitle, 'partner-dashboard.html');
      end if;
    end if;
  end if;
  return null;
end $$;

create or replace function public.admin_set_response_hours(p_hours int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_hours < 1 or p_hours > 168 then raise exception 'Choose between 1 and 168 hours'; end if;
  insert into public.platform_settings(key, value) values ('booking', jsonb_build_object('response_hours', p_hours, 'pay_hours', 24))
  on conflict (key) do update set value = public.platform_settings.value || jsonb_build_object('response_hours', p_hours);
end $$;
grant execute on function public.admin_set_response_hours(int) to authenticated;
create or replace function public.admin_set_pay_hours(p_hours int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_hours < 1 or p_hours > 168 then raise exception 'Choose between 1 and 168 hours'; end if;
  insert into public.platform_settings(key, value) values ('booking', jsonb_build_object('response_hours', 24, 'pay_hours', p_hours))
  on conflict (key) do update set value = public.platform_settings.value || jsonb_build_object('pay_hours', p_hours);
end $$;
grant execute on function public.admin_set_pay_hours(int) to authenticated;

create or replace function public.order_pay_state(p_order uuid) returns json language plpgsql stable security definer set search_path = public as $$
declare pend int; conf int; dead int;
begin
  if not exists (select 1 from public.orders where id = p_order and (tourist_id = auth.uid() or public.is_admin())) then raise exception 'Order not found'; end if;
  select count(*) filter (where status = 'requested'), count(*) filter (where status in ('confirmed','done')), count(*) filter (where status in ('declined','expired','cancelled'))
    into pend, conf, dead from public.bookings where order_id = p_order;
  return json_build_object('pending', pend, 'accepted', conf, 'closed', dead, 'payable', pend = 0 and conf > 0,
    'respond_by', (select min(respond_by) from public.bookings where order_id = p_order and status = 'requested'),
    'pay_by', (select min(pay_by) from public.bookings where order_id = p_order and status = 'confirmed'));
end $$;
grant execute on function public.order_pay_state(uuid) to authenticated;

-- accepted but unpaid past the deadline: release the dates
create or replace function public.expire_unpaid_bookings() returns int language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; n int := 0;
begin
  for b in select bk.* from public.bookings bk join public.orders o on o.id = bk.order_id
    where bk.status = 'confirmed' and bk.pay_by is not null and bk.pay_by < now() and o.status <> 'paid' for update of bk skip locked loop
    perform set_config('kemet.rpc', '1', true);
    update public.bookings set status = 'expired', expire_reason = 'unpaid', responded_at = coalesce(responded_at, now()) where id = b.id;
    perform public._release_booking_order(b, 'Not paid in time');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.expire_unpaid_bookings() from public, anon, authenticated;

create or replace function public.remind_unpaid_bookings() returns int language plpgsql security definer set search_path = public as $$
declare b record; n int := 0;
begin
  for b in select bk.id, bk.tourist_id, bk.pay_by, l.title, bk.order_id from public.bookings bk join public.orders o on o.id = bk.order_id join public.listings l on l.id = bk.listing_id
    where bk.status = 'confirmed' and coalesce(bk.pay_reminded, false) = false and bk.pay_by is not null and bk.pay_by > now() and bk.pay_by < now() + interval '6 hours' and o.status <> 'paid' loop
    insert into public.notifications(user_id, title, body, link) values (b.tourist_id, 'Reminder: pay to keep your booking', b.title || '. Pay before ' || to_char(b.pay_by at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') || ' (Cairo time) or the dates are released.', 'invoice.html?id=' || b.order_id);
    update public.bookings set pay_reminded = true where id = b.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.remind_unpaid_bookings() from public, anon, authenticated;
select cron.schedule('kemet-expire-unpaid', '*/10 * * * *', 'select public.expire_unpaid_bookings(); select public.remind_unpaid_bookings()');

-- partner reply speed (last 90 days)
create or replace view public.partner_reply_stats as
  select l.partner_id, count(*)::int as replied, round(avg(extract(epoch from (b.responded_at - b.created_at)) / 3600)::numeric, 1) as avg_hours
  from public.bookings b join public.listings l on l.id = b.listing_id
  where b.responded_at is not null and b.status in ('confirmed','declined','done') and b.created_at > now() - interval '90 days'
  group by l.partner_id;

-- ranked public listing feed: verified, rated, fast replies, complete listings first
create or replace view public.listings_ranked as
  select l.*, (pp.id is not null) as p_verified, rs.avg_hours as reply_hours, coalesce(rs.replied, 0) as replied_n,
    (coalesce(rs.replied, 0) >= 2 and rs.avg_hours <= 6) as fast_reply,
    (case when pp.id is not null then 30 else 0 end
     + case when coalesce(l.rating_count, 0) > 0 then l.rating_avg * 8 + least(l.rating_count, 20) else 0 end
     + case when coalesce(rs.replied, 0) >= 2 and rs.avg_hours <= 6 then 12 else 0 end
     + case when cardinality(coalesce(l.photos, '{}')) > 0 then 10 else -25 end
     + case when l.price_usd is not null then 10 else -25 end
     + greatest(0, 10 - extract(epoch from (now() - l.created_at)) / 86400 / 6)) as rank_score
  from public.listings l
  left join public.public_partners pp on pp.id = l.partner_id
  left join public.partner_reply_stats rs on rs.partner_id = l.partner_id
  where l.active;
grant select on public.listings_ranked, public.partner_reply_stats to anon, authenticated;

-- favorites
create table if not exists public.favorites(
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  listing_id uuid not null references public.listings on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, listing_id));
alter table public.favorites enable row level security;
drop policy if exists fav_own on public.favorites;
create policy fav_own on public.favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.favorites to authenticated;

-- view counter (one count per visitor session, called by the listing page)
create or replace function public.track_listing_view(p_listing uuid) returns void language sql security definer set search_path = public as $$
  update public.listings set views = views + 1 where id = p_listing and active $$;
grant execute on function public.track_listing_view(uuid) to anon, authenticated;
