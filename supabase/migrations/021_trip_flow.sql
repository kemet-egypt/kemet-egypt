-- 021: trip stages + pickup code, share-my-trip link, reschedule requests, buffer time,
-- notification settings, 24h reminders and partner nudges. Free tier only. Safe to re-run.

alter table public.bookings add column if not exists trip_stage text check (trip_stage is null or trip_stage in ('on_way','arrived','started','finished'));
alter table public.bookings add column if not exists trip_stage_at timestamptz;
alter table public.bookings add column if not exists code_verified boolean not null default false;
alter table public.bookings add column if not exists rem24 boolean not null default false;
alter table public.bookings add column if not exists partner_nudged boolean not null default false;
alter table public.listings add column if not exists buffer_hours int not null default 0 check (buffer_hours between 0 and 48);

-- pickup codes live in their own table with no policies, so a partner can never read one
create table if not exists public.booking_codes(booking_id uuid primary key references public.bookings on delete cascade, code text not null, attempts int not null default 0);
alter table public.booking_codes enable row level security;
revoke all on public.booking_codes from anon, authenticated;

create or replace function public._code_for(b uuid) returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  select code into c from public.booking_codes where booking_id = b;
  if c is null then c := lpad((floor(random()*10000))::int::text, 4, '0'); insert into public.booking_codes(booking_id, code) values (b, c) on conflict do nothing; select code into c from public.booking_codes where booking_id = b; end if;
  return c;
end $$;
revoke all on function public._code_for(uuid) from public, anon, authenticated;

create or replace function public.my_pickup_code(p_booking uuid) returns text language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.bookings where id = p_booking and tourist_id = auth.uid() and status = 'confirmed') then return null; end if;
  return public._code_for(p_booking);
end $$;
revoke all on function public.my_pickup_code(uuid) from public, anon;
grant execute on function public.my_pickup_code(uuid) to authenticated;

create or replace function public._partner_booking(p_booking uuid) returns public.bookings language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype;
begin
  select bk.* into b from public.bookings bk join public.listings l on l.id = bk.listing_id join public.partners p on p.id = l.partner_id where bk.id = p_booking and p.user_id = auth.uid();
  if not found then raise exception 'Booking not found'; end if;
  return b;
end $$;
revoke all on function public._partner_booking(uuid) from public, anon;
grant execute on function public._partner_booking(uuid) to authenticated;

create or replace function public._stage_note(b public.bookings, st text) returns void language plpgsql security definer set search_path = public as $$
declare t text; ttl text;
begin
  select title into ttl from public.listings where id = b.listing_id;
  t := case st when 'on_way' then 'Your driver is on the way' when 'arrived' then 'Your driver has arrived' when 'started' then 'Your trip has started' else 'Your trip is finished' end;
  insert into public.notifications(user_id, title, body, link) values (b.tourist_id, t, coalesce(ttl,''), 'app.html#bookings');
end $$;
revoke all on function public._stage_note(public.bookings, text) from public, anon, authenticated;

create or replace function public.set_trip_stage(p_booking uuid, p_stage text) returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; ord text[] := array['on_way','arrived','started','finished'];
begin
  b := public._partner_booking(p_booking);
  if b.status <> 'confirmed' then raise exception 'Only a confirmed booking has trip stages'; end if;
  if p_stage <> all(ord) and not p_stage = any(ord) then raise exception 'Unknown stage'; end if;
  if b.trip_stage is not null and array_position(ord, p_stage) <= array_position(ord, b.trip_stage) then raise exception 'That stage was already reached'; end if;
  perform set_config('kemet.rpc','1',true);
  update public.bookings set trip_stage = p_stage, trip_stage_at = now() where id = p_booking;
  perform public._stage_note(b, p_stage);
end $$;
revoke all on function public.set_trip_stage(uuid, text) from public, anon;
grant execute on function public.set_trip_stage(uuid, text) to authenticated;

create or replace function public.verify_pickup_code(p_booking uuid, p_code text) returns boolean language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; c text; n int;
begin
  b := public._partner_booking(p_booking);
  if b.status <> 'confirmed' then raise exception 'Only a confirmed booking can be started'; end if;
  c := public._code_for(p_booking);
  select attempts into n from public.booking_codes where booking_id = p_booking;
  if n >= 5 then raise exception 'Too many wrong codes. Contact support.'; end if;
  if btrim(coalesce(p_code,'')) <> c then update public.booking_codes set attempts = attempts + 1 where booking_id = p_booking; return false; end if;
  perform set_config('kemet.rpc','1',true);
  update public.bookings set trip_stage = case when trip_stage = 'finished' then trip_stage else 'started' end, trip_stage_at = now(), code_verified = true where id = p_booking;
  perform public._stage_note(b, 'started');
  return true;
end $$;
revoke all on function public.verify_pickup_code(uuid, text) from public, anon;
grant execute on function public.verify_pickup_code(uuid, text) to authenticated;

-- ===== share my trip: a link family can open without an account, only while the trip is active =====
create table if not exists public.trip_shares(token uuid primary key default gen_random_uuid(), booking_id uuid not null references public.bookings on delete cascade, expires_at timestamptz not null, created_at timestamptz default now());
alter table public.trip_shares enable row level security;
revoke all on public.trip_shares from anon, authenticated;

create or replace function public.create_trip_share(p_booking uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; tk uuid;
begin
  select * into b from public.bookings where id = p_booking and tourist_id = auth.uid() and status in ('confirmed','done');
  if not found then raise exception 'Booking not found'; end if;
  delete from public.trip_shares where booking_id = p_booking;
  insert into public.trip_shares(booking_id, expires_at) values (p_booking, greatest(now(), coalesce(b.ends_at, b.starts_at, now())) + interval '1 day') returning token into tk;
  return tk;
end $$;
revoke all on function public.create_trip_share(uuid) from public, anon;
grant execute on function public.create_trip_share(uuid) to authenticated;

create or replace function public.stop_trip_share(p_booking uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.trip_shares s using public.bookings b where s.booking_id = b.id and b.id = p_booking and b.tourist_id = auth.uid();
end $$;
revoke all on function public.stop_trip_share(uuid) from public, anon;
grant execute on function public.stop_trip_share(uuid) to authenticated;

-- public view of a shared trip: service title, city, stage and the live position only. No names, phones or prices.
create or replace function public.shared_trip(p_token uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record; loc record;
begin
  select b.id, b.trip_stage, b.status, b.starts_at, l.title, l.city, s.expires_at into r from public.trip_shares s join public.bookings b on b.id = s.booking_id join public.listings l on l.id = b.listing_id where s.token = p_token and s.expires_at > now();
  if not found then return null; end if;
  select lat, lng, updated_at into loc from public.live_locations where booking_id = r.id and updated_at > now() - interval '10 minutes';
  return jsonb_build_object('title', r.title, 'city', r.city, 'stage', r.trip_stage, 'starts_at', r.starts_at, 'expires_at', r.expires_at, 'lat', loc.lat, 'lng', loc.lng, 'updated_at', loc.updated_at);
end $$;
revoke all on function public.shared_trip(uuid) from public;
grant execute on function public.shared_trip(uuid) to anon, authenticated;

-- ===== reschedule requests =====
create table if not exists public.reschedule_requests(
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.bookings on delete cascade,
  new_starts_at timestamptz not null, new_ends_at timestamptz, status text not null default 'pending' check (status in ('pending','accepted','declined')),
  reason text, created_at timestamptz default now(), decided_at timestamptz);
alter table public.reschedule_requests enable row level security;
drop policy if exists rr_read on public.reschedule_requests;
create policy rr_read on public.reschedule_requests for select using (exists (select 1 from public.bookings b left join public.listings l on l.id = b.listing_id left join public.partners p on p.id = l.partner_id where b.id = booking_id and (b.tourist_id = auth.uid() or p.user_id = auth.uid())));
revoke insert, update, delete on public.reschedule_requests from anon, authenticated;

create or replace function public.request_reschedule(p_booking uuid, p_start date) returns uuid language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; ns timestamptz; ne timestamptz; rid uuid; puid uuid; ttl text;
begin
  select * into b from public.bookings where id = p_booking and tourist_id = auth.uid() for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status <> 'confirmed' then raise exception 'Only a confirmed booking can be rescheduled'; end if;
  if b.starts_at is null or b.starts_at - now() < interval '24 hours' then raise exception 'Rescheduling closes 24 hours before the start'; end if;
  if p_start is null or p_start::timestamp < (now() at time zone 'Africa/Cairo')::date + 1 then raise exception 'Pick a future date'; end if;
  if exists (select 1 from public.reschedule_requests where booking_id = p_booking and status = 'pending') then raise exception 'You already have a pending request'; end if;
  ns := (p_start::timestamp + (b.starts_at at time zone 'Africa/Cairo')::time) at time zone 'Africa/Cairo';
  ne := case when b.ends_at is null then null else ns + (b.ends_at - b.starts_at) end;
  insert into public.reschedule_requests(booking_id, new_starts_at, new_ends_at) values (p_booking, ns, ne) returning id into rid;
  select p.user_id, l.title into puid, ttl from public.listings l join public.partners p on p.id = l.partner_id where l.id = b.listing_id;
  if puid is not null then insert into public.notifications(user_id, title, body, link) values (puid, 'Reschedule request', coalesce(ttl,'') || '. New date ' || to_char(ns at time zone 'Africa/Cairo', 'YYYY-MM-DD'), 'partner-dashboard.html'); end if;
  return rid;
end $$;
revoke all on function public.request_reschedule(uuid, date) from public, anon;
grant execute on function public.request_reschedule(uuid, date) to authenticated;

create or replace function public.respond_reschedule(p_request uuid, p_accept boolean, p_reason text default null) returns text language plpgsql security definer set search_path = public as $$
declare r public.reschedule_requests%rowtype; b public.bookings%rowtype; ttl text;
begin
  select * into r from public.reschedule_requests where id = p_request for update;
  if not found or r.status <> 'pending' then raise exception 'Request not found'; end if;
  b := public._partner_booking(r.booking_id);
  select title into ttl from public.listings where id = b.listing_id;
  if p_accept then
    if exists (select 1 from public.availability_blocks ab where ab.listing_id = b.listing_id and ab.start_date <= (coalesce(r.new_ends_at, r.new_starts_at) at time zone 'Africa/Cairo')::date and ab.end_date >= (r.new_starts_at at time zone 'Africa/Cairo')::date) then raise exception 'Those dates are blocked in your calendar'; end if;
    perform set_config('kemet.rpc','1',true);
    update public.bookings set starts_at = r.new_starts_at, ends_at = r.new_ends_at, trip_stage = null, rem24 = false where id = b.id;
    update public.reschedule_requests set status = 'accepted', decided_at = now() where id = p_request;
    insert into public.notifications(user_id, title, body, link) values (b.tourist_id, 'New date confirmed', coalesce(ttl,'') || '. Now ' || to_char(r.new_starts_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), 'app.html#bookings');
    return 'accepted';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 then raise exception 'Please give a short reason'; end if;
  update public.reschedule_requests set status = 'declined', reason = left(btrim(p_reason), 300), decided_at = now() where id = p_request;
  insert into public.notifications(user_id, title, body, link) values (b.tourist_id, 'Reschedule declined', coalesce(ttl,'') || '. Your original date stays. ' || left(btrim(p_reason), 120), 'app.html#bookings');
  return 'declined';
end $$;
revoke all on function public.respond_reschedule(uuid, boolean, text) from public, anon;
grant execute on function public.respond_reschedule(uuid, boolean, text) to authenticated;

-- ===== buffer time between bookings (partner sets hours per listing) =====
create or replace function public.set_buffer(p_listing uuid, p_hours int) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.listings l set buffer_hours = greatest(0, least(48, coalesce(p_hours,0))) from public.partners p where l.id = p_listing and p.id = l.partner_id and p.user_id = auth.uid();
  if not found then raise exception 'Listing not found'; end if;
end $$;
revoke all on function public.set_buffer(uuid, int) from public, anon;
grant execute on function public.set_buffer(uuid, int) to authenticated;

create or replace function public.bookings_buffer_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare buf int;
begin
  if new.status <> 'confirmed' or new.starts_at is null then return new; end if;
  select buffer_hours into buf from public.listings where id = new.listing_id;
  if coalesce(buf,0) > 0 and exists (select 1 from public.bookings x where x.listing_id = new.listing_id and x.id <> new.id and x.status = 'confirmed' and x.starts_at is not null
      and tstzrange(x.starts_at - buf * interval '1 hour', greatest(x.ends_at, x.starts_at + interval '1 hour') + buf * interval '1 hour') && tstzrange(new.starts_at, greatest(new.ends_at, new.starts_at + interval '1 hour')))
  then raise exception 'Too close to another confirmed booking (buffer of % hours)', buf; end if;
  return new;
end $$;
drop trigger if exists bookings_buffer_t on public.bookings;
create trigger bookings_buffer_t before insert or update of status, starts_at, ends_at on public.bookings for each row execute function public.bookings_buffer_guard();

-- ===== notification settings =====
create table if not exists public.notif_prefs(user_id uuid primary key references auth.users on delete cascade, email_enabled boolean not null default true, push_enabled boolean not null default true, quiet_from smallint check (quiet_from between 0 and 23), quiet_to smallint check (quiet_to between 0 and 23), updated_at timestamptz default now());
alter table public.notif_prefs enable row level security;
drop policy if exists np_own on public.notif_prefs;
create policy np_own on public.notif_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.notif_prefs to authenticated;

-- people who turned email off: mark the email as already handled so the sender skips it (in-app notification stays)
create or replace function public.notifications_prefs_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.notif_prefs where user_id = new.user_id and email_enabled = false) then new.emailed_at := coalesce(new.emailed_at, now()); end if;
  return new;
end $$;
drop trigger if exists notifications_prefs_t on public.notifications;
create trigger notifications_prefs_t before insert on public.notifications for each row execute function public.notifications_prefs_guard();

-- ===== reminders: 24h before the service (both sides), and a nudge when a request waits 12h =====
create or replace function public.remind_upcoming() returns int language plpgsql security definer set search_path = public as $$
declare b record; n int := 0;
begin
  for b in select bk.id, bk.tourist_id, bk.starts_at, l.title, p.user_id puid from public.bookings bk join public.listings l on l.id = bk.listing_id left join public.partners p on p.id = l.partner_id
    where bk.status = 'confirmed' and bk.rem24 = false and bk.starts_at > now() and bk.starts_at <= now() + interval '24 hours' loop
    insert into public.notifications(user_id, title, body, link) values (b.tourist_id, 'Reminder: your booking is within 24 hours', b.title || '. ' || to_char(b.starts_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), 'app.html#bookings');
    if b.puid is not null then insert into public.notifications(user_id, title, body, link) values (b.puid, 'Reminder: a booking starts within 24 hours', b.title || '. ' || to_char(b.starts_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), 'partner-dashboard.html'); end if;
    perform set_config('kemet.rpc','1',true);
    update public.bookings set rem24 = true where id = b.id; n := n + 1;
  end loop;
  for b in select bk.id, l.title, p.user_id puid from public.bookings bk join public.listings l on l.id = bk.listing_id join public.partners p on p.id = l.partner_id
    where bk.status = 'requested' and bk.partner_nudged = false and bk.created_at < now() - interval '12 hours' and (bk.respond_by is null or bk.respond_by > now()) loop
    insert into public.notifications(user_id, title, body, link) values (b.puid, 'A booking request is waiting for your answer', b.title, 'partner-dashboard.html');
    perform set_config('kemet.rpc','1',true);
    update public.bookings set partner_nudged = true where id = b.id; n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.remind_upcoming() from public, anon, authenticated;
select cron.schedule('kemet-remind-upcoming', '*/15 * * * *', 'select public.remind_upcoming()');
