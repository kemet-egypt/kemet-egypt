-- Phases 11, 13, 16, 20, 27, 37, 43: availability, inventory, assignment, pickup, reports. Repeatable.
create table if not exists public.availability_blocks(
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  reason text,
  created_at timestamptz default now()
);
create index if not exists availability_blocks_listing_idx on public.availability_blocks(listing_id, start_date, end_date);
alter table public.availability_blocks enable row level security;
drop policy if exists "read blocks" on public.availability_blocks;
create policy "read blocks" on public.availability_blocks for select using (
  exists (select 1 from public.listings l where l.id = listing_id and (l.active or l.partner_id in (select id from public.partners where user_id = auth.uid()))));
drop policy if exists "partner manage blocks" on public.availability_blocks;
create policy "partner manage blocks" on public.availability_blocks for all
  using (exists (select 1 from public.listings l join public.partners p on p.id = l.partner_id where l.id = listing_id and p.user_id = auth.uid() and p.status = 'approved'))
  with check (exists (select 1 from public.listings l join public.partners p on p.id = l.partner_id where l.id = listing_id and p.user_id = auth.uid() and p.status = 'approved'));

alter table public.bookings add column if not exists pickup_place text;
alter table public.bookings add column if not exists dropoff_place text;
alter table public.bookings add column if not exists pickup_time text;
alter table public.bookings add column if not exists contact_phone text;
alter table public.bookings add column if not exists driver_name text;
alter table public.bookings add column if not exists vehicle_label text;

create or replace function public.set_pickup(p_booking uuid, p_pickup text, p_dropoff text, p_time text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('kemet.rpc','1',true);
  update public.bookings set pickup_place = left(p_pickup,200), dropoff_place = left(p_dropoff,200),
    pickup_time = left(p_time,40), contact_phone = left(p_phone,40)
  where id = p_booking and tourist_id = auth.uid() and status in ('requested','confirmed');
  if not found then raise exception 'Booking not found or can no longer be changed'; end if;
end $$;
revoke all on function public.set_pickup(uuid,text,text,text,text) from public, anon;
grant execute on function public.set_pickup(uuid,text,text,text,text) to authenticated;

create or replace function public.assign_driver(p_booking uuid, p_driver text, p_vehicle text) returns void
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  select bk.*, l.partner_id into b from public.bookings bk join public.listings l on l.id = bk.listing_id where bk.id = p_booking;
  if not found or not exists (select 1 from public.partners p where p.id = b.partner_id and p.user_id = auth.uid() and p.status = 'approved') then
    raise exception 'Booking not found'; end if;
  if b.status not in ('requested','confirmed') then raise exception 'This booking is not active'; end if;
  if coalesce(trim(p_driver),'') <> '' and exists (
    select 1 from public.bookings o join public.listings l2 on l2.id = o.listing_id
    where l2.partner_id = b.partner_id and o.id <> b.id and o.status in ('requested','confirmed')
      and lower(o.driver_name) = lower(trim(p_driver))
      and o.starts_at::date <= coalesce(b.ends_at, b.starts_at)::date and coalesce(o.ends_at, o.starts_at)::date >= b.starts_at::date)
  then raise exception 'Driver % is already assigned to another booking on those dates', trim(p_driver); end if;
  if coalesce(trim(p_vehicle),'') <> '' and exists (
    select 1 from public.bookings o join public.listings l2 on l2.id = o.listing_id
    where l2.partner_id = b.partner_id and o.id <> b.id and o.status in ('requested','confirmed')
      and lower(o.vehicle_label) = lower(trim(p_vehicle))
      and o.starts_at::date <= coalesce(b.ends_at, b.starts_at)::date and coalesce(o.ends_at, o.starts_at)::date >= b.starts_at::date)
  then raise exception 'Vehicle % is already assigned to another booking on those dates', trim(p_vehicle); end if;
  perform set_config('kemet.rpc','1',true);
  update public.bookings set driver_name = nullif(left(trim(p_driver),80),''), vehicle_label = nullif(left(trim(p_vehicle),80),'') where id = p_booking;
end $$;
revoke all on function public.assign_driver(uuid,text,text) from public, anon;
grant execute on function public.assign_driver(uuid,text,text) to authenticated;

-- listings available for a date range (availability-aware search)
create or replace function public.available_listing_ids(p_from date, p_to date) returns setof uuid
language sql stable security definer set search_path = public as $$
  select l.id from public.listings l where l.active
   and not exists (select 1 from public.availability_blocks ab where ab.listing_id = l.id and ab.start_date <= p_to and ab.end_date >= p_from)
   and (l.kind not in ('room','property','car','guide_service') or (
     select count(*) from public.bookings b where b.listing_id = l.id and b.status in ('confirmed','requested')
       and b.starts_at::date <= p_to and coalesce(b.ends_at, b.starts_at)::date >= p_from)
     < greatest(coalesce((l.attributes->>'inventory')::int,1),1));
$$;
grant execute on function public.available_listing_ids(date,date) to anon, authenticated;

-- admin financial report
create or replace function public.admin_report(p_from date, p_to date) returns table(month text, kind text, bookings bigint, gross_usd numeric, fees_usd numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query select to_char(date_trunc('month', b.created_at),'YYYY-MM'), l.kind, count(*), coalesce(sum(b.total_usd),0), coalesce(sum(b.platform_fee_usd),0)
    from public.bookings b join public.listings l on l.id = b.listing_id
    where b.status in ('requested','confirmed','done') and b.created_at::date between p_from and p_to
    group by 1,2 order by 1 desc, 2;
end $$;
revoke all on function public.admin_report(date,date) from public, anon;
grant execute on function public.admin_report(date,date) to authenticated;

create or replace function public.checkout_trip(p_trip uuid, p_currency text default 'USD') returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  tr public.trips%rowtype;
  it record;
  fx jsonb; rate numeric; pct numeric;
  qty int; line numeric; sub numeric := 0; fee numeric; oid uuid; n int := 0;
  s date; e date;
begin
  if uid is null then raise exception 'Please sign in'; end if;
  select * into tr from public.trips where id = p_trip and user_id = uid;
  if not found then raise exception 'Trip not found'; end if;
  if tr.status <> 'draft' then raise exception 'This trip is already booked'; end if;
  select value into fx from public.platform_settings where key = 'fx';
  rate := coalesce((fx->'rates'->>upper(p_currency))::numeric, 0);
  if rate <= 0 then raise exception 'Unsupported currency'; end if;
  select coalesce((value->>'platform_fee_pct')::numeric, 10) into pct from public.platform_settings where key = 'fees';
  pct := coalesce(pct, 10);
  -- validate and price every item first
  for it in
    select ti.*, l.title, l.price_usd, l.price_unit, l.kind, l.active
    from public.trip_items ti join public.listings l on l.id = ti.listing_id
    where ti.trip_id = p_trip
  loop
    n := n + 1;
    if not it.active then raise exception '"%" is no longer available', it.title; end if;
    if it.price_usd is null then raise exception '"%" has no fixed price yet. Remove it or request it separately', it.title; end if;
    if it.day < current_date then raise exception '"%" has a date in the past', it.title; end if;
    qty := case when it.price_unit = 'per_night' then it.nights else 1 end;
    line := it.price_usd * qty;
    sub := sub + line;
    s := it.day; e := it.day + (case when it.price_unit = 'per_night' then it.nights else 0 end);
    if exists (select 1 from public.availability_blocks ab
               where ab.listing_id = it.listing_id and ab.start_date <= e and ab.end_date >= s)
    then raise exception '"%" is not available on those dates', it.title; end if;
    if it.kind in ('room','property','car','guide_service') and (
      select count(*) from public.bookings b
      where b.listing_id = it.listing_id and b.status in ('confirmed','requested')
        and b.starts_at::date <= e and coalesce(b.ends_at, b.starts_at)::date >= s
    ) >= greatest(coalesce((select (attributes->>'inventory')::int from public.listings where id = it.listing_id), 1), 1)
    then raise exception '"%" is fully booked on those dates', it.title; end if;
  end loop;
  if n = 0 then raise exception 'Your trip is empty'; end if;
  fee := round(sub * pct / 100, 2);
  insert into public.orders(tourist_id, trip_id, currency, fx_rate, subtotal_usd, fee_usd, total_usd)
    values (uid, p_trip, upper(p_currency), rate, round(sub,2), fee, round(sub + fee, 2)) returning id into oid;
  for it in
    select ti.*, l.price_usd, l.price_unit from public.trip_items ti join public.listings l on l.id = ti.listing_id where ti.trip_id = p_trip
  loop
    qty := case when it.price_unit = 'per_night' then it.nights else 1 end;
    insert into public.bookings(tourist_id, listing_id, starts_at, ends_at, total_usd, platform_fee_usd, status, order_id, guests)
      values (uid, it.listing_id, it.day, it.day + (case when it.price_unit = 'per_night' then it.nights else 0 end),
              round(it.price_usd * qty, 2), round(it.price_usd * qty * pct / 100, 2), 'requested', oid, it.guests);
  end loop;
  update public.trips set status = 'booked' where id = p_trip;
  return oid;
end $$;
revoke all on function public.checkout_trip(uuid, text) from public, anon;
grant execute on function public.checkout_trip(uuid, text) to authenticated;
