-- Trip sharing privacy: location is opt-in per share and coarse; links only work for live bookings.
alter table public.trip_shares add column if not exists share_location boolean not null default false;

drop function if exists public.create_trip_share(uuid);
create or replace function public.create_trip_share(p_booking uuid, p_location boolean default false) returns uuid language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; tk uuid;
begin
  select * into b from public.bookings where id = p_booking and tourist_id = auth.uid() and status in ('confirmed','done');
  if not found then raise exception 'Booking not found'; end if;
  delete from public.trip_shares where booking_id = p_booking;
  insert into public.trip_shares(booking_id, expires_at, share_location) values (p_booking, greatest(now(), coalesce(b.ends_at, b.starts_at, now())) + interval '6 hours', coalesce(p_location,false)) returning token into tk;
  return tk;
end $$;
revoke all on function public.create_trip_share(uuid, boolean) from public, anon;
grant execute on function public.create_trip_share(uuid, boolean) to authenticated;

create or replace function public.shared_trip(p_token uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record; la numeric; ln numeric; ua timestamptz;
begin
  select b.id, b.trip_stage, b.starts_at, l.title, l.city, s.expires_at, s.share_location into r from public.trip_shares s join public.bookings b on b.id = s.booking_id join public.listings l on l.id = b.listing_id where s.token = p_token and s.expires_at > now() and b.status in ('confirmed','done');
  if not found then return null; end if;
  if r.share_location then select round(lat::numeric,3), round(lng::numeric,3), updated_at into la, ln, ua from public.live_locations where booking_id = r.id and updated_at > now() - interval '10 minutes'; end if;
  return jsonb_build_object('title', r.title, 'city', r.city, 'stage', r.trip_stage, 'starts_at', r.starts_at, 'expires_at', r.expires_at, 'lat', la, 'lng', ln, 'updated_at', ua);
end $$;
revoke all on function public.shared_trip(uuid) from public;
grant execute on function public.shared_trip(uuid) to anon, authenticated;
