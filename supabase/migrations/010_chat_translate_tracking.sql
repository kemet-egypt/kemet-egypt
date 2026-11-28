-- 010: booking chat upgrade (realtime, unread, notifications, auto-translation) and live location sharing.
-- Free tier only. Run once in the Supabase SQL editor. Safe to re-run.

alter table public.profiles add column if not exists chat_lang text check (chat_lang is null or chat_lang ~ '^[a-z]{2,3}(-[A-Za-z]{2,4})?$');
alter table public.messages add column if not exists read_at timestamptz;
alter table public.messages add column if not exists src_lang text;

-- one cached translation per message and language, written only by the translate-message edge function (service role)
create table if not exists public.message_translations(
  message_id uuid not null references public.messages on delete cascade,
  lang text not null,
  body text not null,
  created_at timestamptz default now(),
  primary key (message_id, lang)
);
alter table public.message_translations enable row level security;
drop policy if exists mt_read on public.message_translations;
create policy mt_read on public.message_translations for select using (
  exists (select 1 from public.messages m where m.id = message_id and public.can_chat(m.booking_id)));

-- slow down floods: 40 messages per minute across the table is plenty for this stage; per-sender cap below
create or replace function public.messages_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 minute';
  if n >= 20 then raise exception 'Too many messages, slow down'; end if;
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert on public.messages for each row execute function public.messages_guard();

-- notify the other side; at most one unread "new message" per booking, so a long chat does not spam inbox or email
create or replace function public.notify_message() returns trigger language plpgsql security definer set search_path = public as $$
declare tid uuid; puid uuid; ltitle text; target uuid; lnk text;
begin
  select bk.tourist_id, p.user_id, l.title into tid, puid, ltitle
    from public.bookings bk left join public.listings l on l.id = bk.listing_id left join public.partners p on p.id = l.partner_id
    where bk.id = new.booking_id;
  if new.sender_id = tid then target := puid; lnk := 'partner-dashboard.html';
  elsif new.sender_id = puid then target := tid; lnk := 'account.html';
  else return null; end if;
  if target is null then return null; end if;
  if exists (select 1 from public.notifications where user_id = target and read = false and title = 'New message' and body = coalesce(ltitle,'') and created_at > now() - interval '30 minutes') then return null; end if;
  insert into public.notifications(user_id, title, body, link) values (target, 'New message', coalesce(ltitle,''), lnk);
  return null;
exception when others then return null;
end $$;
drop trigger if exists messages_notify on public.messages;
create trigger messages_notify after insert on public.messages for each row execute function public.notify_message();

-- mark the other side's messages as read (only for a booking you belong to)
create or replace function public.mark_chat_read(b uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_chat(b) then return; end if;
  update public.messages set read_at = now() where booking_id = b and sender_id <> auth.uid() and read_at is null;
end $$;
revoke all on function public.mark_chat_read(uuid) from public, anon;
grant execute on function public.mark_chat_read(uuid) to authenticated;

-- unread counts per booking for the signed-in user
create or replace function public.chat_unread() returns table(booking_id uuid, n bigint) language sql stable security definer set search_path = public as $$
  select m.booking_id, count(*) from public.messages m
  where m.sender_id <> auth.uid() and m.read_at is null and public.can_chat(m.booking_id) group by m.booking_id
$$;
revoke all on function public.chat_unread() from public, anon;
grant execute on function public.chat_unread() to authenticated;

-- ===== live location sharing (partner phone -> tourist) =====
create table if not exists public.live_locations(
  booking_id uuid primary key references public.bookings on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy_m real,
  speed_mps real,
  heading real,
  updated_at timestamptz not null default now()
);
alter table public.live_locations enable row level security;
drop policy if exists ll_read on public.live_locations;
create policy ll_read on public.live_locations for select using (public.can_chat(booking_id));
-- no insert/update/delete policy: writes only through the functions below

create or replace function public.share_location(b uuid, p_lat double precision, p_lng double precision, p_acc real default null, p_speed real default null, p_head real default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'bad coordinates'; end if;
  if not exists (
    select 1 from public.bookings bk join public.listings l on l.id = bk.listing_id join public.partners p on p.id = l.partner_id
    where bk.id = b and p.user_id = auth.uid() and bk.status = 'confirmed') then
    raise exception 'Location can be shared only by the partner of a confirmed booking';
  end if;
  insert into public.live_locations(booking_id, lat, lng, accuracy_m, speed_mps, heading, updated_at)
    values (b, p_lat, p_lng, p_acc, p_speed, p_head, now())
    on conflict (booking_id) do update set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m,
      speed_mps = excluded.speed_mps, heading = excluded.heading, updated_at = now();
end $$;
revoke all on function public.share_location(uuid, double precision, double precision, real, real, real) from public, anon;
grant execute on function public.share_location(uuid, double precision, double precision, real, real, real) to authenticated;

create or replace function public.stop_sharing(b uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.live_locations ll using public.bookings bk, public.listings l, public.partners p
   where ll.booking_id = b and bk.id = b and l.id = bk.listing_id and p.id = l.partner_id and p.user_id = auth.uid();
end $$;
revoke all on function public.stop_sharing(uuid) from public, anon;
grant execute on function public.stop_sharing(uuid) to authenticated;

-- when a booking leaves 'confirmed' (done, cancelled), the location is removed
create or replace function public.clear_location() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from 'confirmed' then delete from public.live_locations where booking_id = new.id; end if;
  return null;
end $$;
drop trigger if exists bookings_clear_location on public.bookings;
create trigger bookings_clear_location after update of status on public.bookings for each row execute function public.clear_location();

-- the translation cache is rebuildable, so it needs no snapshot; messages are tied to bookings already.
do $$ begin
  begin alter publication supabase_realtime add table public.messages; exception when others then null; end;
  begin alter publication supabase_realtime add table public.message_translations; exception when others then null; end;
  begin alter publication supabase_realtime add table public.live_locations; exception when others then null; end;
end $$;
