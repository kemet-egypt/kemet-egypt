-- Kemet platform - database schema
-- Paste the whole file into the Supabase SQL Editor and run it once.
-- Safe to re-run: tables, indexes and policies are guarded.

-- ============ TABLES ============

create table if not exists public.profiles(
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  phone text,
  nationality text,
  passport text,
  avatar_path text,
  role text not null default 'tourist',
  created_at timestamptz default now()
);

create table if not exists public.partners(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  category text not null check (category in ('driver','hotel','guide','property')),
  business_name text,
  city text,
  details jsonb default '{}',
  documents jsonb default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz default now()
);

create table if not exists public.listings(
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners on delete cascade,
  kind text not null check (kind in ('car','room','property','guide_service','restaurant','activity')),
  title text not null,
  description text,
  city text,
  price_usd numeric(10,2),
  price_unit text default 'per_booking', -- per_night, per_hour, per_trip
  attributes jsonb default '{}',
  photos text[] default '{}',
  active boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.bookings(
  id uuid primary key default gen_random_uuid(),
  tourist_id uuid not null references auth.users,
  listing_id uuid not null references public.listings,
  starts_at timestamptz,
  ends_at timestamptz,
  total_usd numeric(10,2),
  platform_fee_usd numeric(10,2),
  status text default 'requested',
  payment_ref text,
  created_at timestamptz default now()
);

create table if not exists public.destination_bookings(
  id uuid primary key default gen_random_uuid(),
  tourist_id uuid not null references auth.users on delete cascade,
  destination text not null,
  visit_date date not null,
  slot text not null,
  guests int default 1,
  status text default 'requested',
  created_at timestamptz default now()
);

-- ============ NEW-USER TRIGGER ============
-- Copies signup metadata into public.profiles automatically.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, full_name, phone, nationality, passport, role)
  values(
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'nationality',
    new.raw_user_meta_data->>'passport',
    coalesce(new.raw_user_meta_data->>'role', 'tourist')
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ INDEXES ============

create index if not exists partners_user_id_idx on public.partners(user_id);
create index if not exists listings_partner_id_idx on public.listings(partner_id);
create index if not exists listings_active_idx on public.listings(active) where active;
create index if not exists bookings_tourist_id_idx on public.bookings(tourist_id);
create index if not exists bookings_listing_id_idx on public.bookings(listing_id);
create index if not exists destination_bookings_tourist_id_idx on public.destination_bookings(tourist_id);

-- ============ ROW LEVEL SECURITY ============

alter table public.profiles enable row level security;
alter table public.partners enable row level security;
alter table public.listings enable row level security;
alter table public.bookings enable row level security;
alter table public.destination_bookings enable row level security;

-- profiles: each user reads and updates only their own row
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update using (auth.uid() = id);

-- partners: each user reads and creates only their own registration
drop policy if exists "own partner read" on public.partners;
create policy "own partner read" on public.partners
  for select using (auth.uid() = user_id);
drop policy if exists "own partner insert" on public.partners;
create policy "own partner insert" on public.partners
  for insert with check (auth.uid() = user_id);

-- listings: anyone can read active listings; approved partners manage their own
drop policy if exists "public active listings" on public.listings;
create policy "public active listings" on public.listings
  for select using (
    active
    or partner_id in (select id from public.partners where user_id = auth.uid())
  );
drop policy if exists "partner manage listings" on public.listings;
create policy "partner manage listings" on public.listings
  for all
  using (partner_id in (select id from public.partners where user_id = auth.uid() and status = 'approved'))
  with check (partner_id in (select id from public.partners where user_id = auth.uid() and status = 'approved'));

-- bookings: tourists read and create their own
drop policy if exists "tourist own bookings" on public.bookings;
create policy "tourist own bookings" on public.bookings
  for select using (auth.uid() = tourist_id);
drop policy if exists "tourist create booking" on public.bookings;
create policy "tourist create booking" on public.bookings
  for insert with check (auth.uid() = tourist_id);

-- destination bookings: tourists read and create their own
drop policy if exists "own dest bookings read" on public.destination_bookings;
create policy "own dest bookings read" on public.destination_bookings
  for select using (auth.uid() = tourist_id);
drop policy if exists "own dest bookings insert" on public.destination_bookings;
create policy "own dest bookings insert" on public.destination_bookings
  for insert with check (auth.uid() = tourist_id);

-- ============ STORAGE (private buckets) ============

insert into storage.buckets(id, name, public)
values ('avatars', 'avatars', false), ('verification-docs', 'verification-docs', false)
on conflict do nothing;

-- avatars: each user manages files under their own id folder
drop policy if exists "avatars own" on storage.objects;
create policy "avatars own" on storage.objects
  for all
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- verification documents: partner uploads and reads only their own files
drop policy if exists "docs own insert" on storage.objects;
create policy "docs own insert" on storage.objects
  for insert
  with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "docs own read" on storage.objects;
create policy "docs own read" on storage.objects
  for select
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============ ADMIN DASHBOARD ============
-- Adds an admin role check and the policies the admin page needs.
-- After running this file, mark the owner account as admin (see the note at the end).

alter table public.profiles add column if not exists email text;

-- keep profiles.email in sync with the signup email
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, email, full_name, phone, nationality, passport, role)
  values(
    new.id,
    new.email,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'nationality',
    new.raw_user_meta_data->>'passport',
    coalesce(new.raw_user_meta_data->>'role', 'tourist')
  );
  return new;
end $$;

-- backfill emails for accounts created before this column existed
update public.profiles p set email = u.email
from auth.users u
where p.id = u.id and (p.email is null or p.email = '');

-- admin check used by the policies below
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- profiles: admins read every profile (customer names and contact details)
drop policy if exists "admin read profiles" on public.profiles;
create policy "admin read profiles" on public.profiles
  for select using (public.is_admin());

-- partners: admins read every application and change its status
drop policy if exists "admin read partners" on public.partners;
create policy "admin read partners" on public.partners
  for select using (public.is_admin());
drop policy if exists "admin update partners" on public.partners;
create policy "admin update partners" on public.partners
  for update using (public.is_admin()) with check (public.is_admin());

-- destination bookings: admins read every booking and confirm or decline it
drop policy if exists "admin read dest bookings" on public.destination_bookings;
create policy "admin read dest bookings" on public.destination_bookings
  for select using (public.is_admin());
drop policy if exists "admin update dest bookings" on public.destination_bookings;
create policy "admin update dest bookings" on public.destination_bookings
  for update using (public.is_admin()) with check (public.is_admin());

-- service bookings: admins read every booking and change its status
drop policy if exists "admin read bookings" on public.bookings;
create policy "admin read bookings" on public.bookings
  for select using (public.is_admin());
drop policy if exists "admin update bookings" on public.bookings;
create policy "admin update bookings" on public.bookings
  for update using (public.is_admin()) with check (public.is_admin());

-- listings: admins read every listing
drop policy if exists "admin read listings" on public.listings;
create policy "admin read listings" on public.listings
  for select using (public.is_admin());

-- verification documents: admins can open the files partners uploaded
drop policy if exists "docs admin read" on storage.objects;
create policy "docs admin read" on storage.objects
  for select
  using (bucket_id = 'verification-docs' and public.is_admin());

-- TO MAKE YOURSELF THE ADMIN, run this once with your own login email:
--   update public.profiles set role = 'admin' where email = 'you@example.com';

-- ============ PARTNER FLOW (light signup, verification inside the dashboard) ============
-- A partner signs up with basic data only. The dashboard collects the business type,
-- the description of the service and the documents, which moves the record to
-- 'under_review'. Only an admin can move it to 'approved' or 'rejected'. Only an
-- approved partner can create or publish listings.

alter table public.partners add column if not exists country text;
alter table public.partners add column if not exists phone text;
alter table public.partners add column if not exists description text;
alter table public.partners add column if not exists services jsonb default '[]';
alter table public.partners add column if not exists submitted_at timestamptz;
alter table public.partners add column if not exists reviewed_at timestamptz;
alter table public.partners add column if not exists review_note text;

-- widen the status list: draft -> under_review -> approved / rejected
alter table public.partners drop constraint if exists partners_status_check;
update public.partners set status = 'under_review' where status = 'pending';
alter table public.partners add constraint partners_status_check
  check (status in ('draft','under_review','approved','rejected'));

-- partners may edit their own application while it is a draft, under review or rejected
drop policy if exists "own partner update" on public.partners;
create policy "own partner update" on public.partners
  for update using (
    auth.uid() = user_id and status in ('draft','under_review','rejected')
  ) with check (auth.uid() = user_id);

-- a partner can never approve themselves: only an admin may set 'approved'
create or replace function public.guard_partner_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    if new.status is distinct from old.status then
      new.reviewed_at := now();
    end if;
    return new;
  end if;
  -- not an admin: the owner may only move their own record to draft or under review
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed';
  end if;
  if new.status not in ('draft','under_review') then
    new.status := 'under_review';
  end if;
  if new.status = 'under_review' then
    new.submitted_at := coalesce(new.submitted_at, now());
  end if;
  new.reviewed_at := null;
  new.review_note := null;
  return new;
end $$;

drop trigger if exists partners_guard_status on public.partners;
create trigger partners_guard_status
  before update on public.partners
  for each row execute function public.guard_partner_status();

-- partner signup with basic data only: allow the insert that the signup form makes
drop policy if exists "own partner insert" on public.partners;
create policy "own partner insert" on public.partners
  for insert with check (auth.uid() = user_id and status in ('draft','under_review'));

-- an approved partner manages their own listings (insert/update/delete)
drop policy if exists "approved partner insert listings" on public.listings;
create policy "approved partner insert listings" on public.listings
  for insert with check (
    partner_id in (select id from public.partners where user_id = auth.uid() and status = 'approved')
  );

-- verification documents: an admin can also remove a rejected file if needed
drop policy if exists "docs admin write" on storage.objects;
create policy "docs admin write" on storage.objects
  for delete using (bucket_id = 'verification-docs' and public.is_admin());

-- business type is chosen inside the dashboard, and restaurants are a partner type too
alter table public.partners alter column category drop not null;
alter table public.partners drop constraint if exists partners_category_check;
alter table public.partners add constraint partners_category_check
  check (category is null or category in ('driver','hotel','guide','property','restaurant'));

-- public photos for published listings
insert into storage.buckets(id, name, public)
values ('listing-photos', 'listing-photos', true)
on conflict do nothing;

drop policy if exists "listing photos own write" on storage.objects;
create policy "listing photos own write" on storage.objects
  for insert with check (
    bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "listing photos own delete" on storage.objects;
create policy "listing photos own delete" on storage.objects
  for delete using (
    bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "listing photos public read" on storage.objects;
create policy "listing photos public read" on storage.objects
  for select using (bucket_id = 'listing-photos');

-- ============ PUBLIC MARKETPLACE ============
-- Approved partners' display fields, readable by anyone so listings can show who offers them.
create or replace view public.public_partners as
  select id, business_name, city, category
  from public.partners
  where status = 'approved';

grant select on public.public_partners to anon, authenticated;

-- ============ MARKETPLACE: LOCATION, AVAILABILITY, RATINGS ============
alter table public.listings add column if not exists lat double precision;
alter table public.listings add column if not exists lng double precision;
alter table public.listings add column if not exists rating_avg numeric(3,2) default 0;
alter table public.listings add column if not exists rating_count int default 0;

create table if not exists public.reviews(
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  booking_id uuid unique references public.bookings on delete set null,
  tourist_id uuid not null references auth.users on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text,
  created_at timestamptz default now()
);
create index if not exists reviews_listing_idx on public.reviews(listing_id);
alter table public.reviews enable row level security;
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select using (true);
drop policy if exists reviews_insert on public.reviews;
create policy reviews_insert on public.reviews for insert with check (
  auth.uid() = tourist_id and exists (
    select 1 from public.bookings b
    where b.id = booking_id and b.tourist_id = auth.uid() and b.status in ('confirmed','done')
  )
);
drop policy if exists reviews_update on public.reviews;
create policy reviews_update on public.reviews for update using (auth.uid() = tourist_id) with check (auth.uid() = tourist_id);
drop policy if exists reviews_delete on public.reviews;
create policy reviews_delete on public.reviews for delete using (auth.uid() = tourist_id or public.is_admin());

-- keep the cached rating on the listing in sync
create or replace function public.refresh_listing_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  if tg_op = 'DELETE' then lid := old.listing_id; else lid := new.listing_id; end if;
  update public.listings l set
    rating_avg = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.listing_id = lid), 0),
    rating_count = (select count(*) from public.reviews r where r.listing_id = lid)
  where l.id = lid;
  return null;
end $$;
drop trigger if exists reviews_rating on public.reviews;
create trigger reviews_rating after insert or update or delete on public.reviews
  for each row execute function public.refresh_listing_rating();

-- booked ranges, so search can hide a listing that is taken on the requested dates
create or replace view public.listing_availability as
  select listing_id, starts_at, ends_at from public.bookings
  where status in ('confirmed','done') and listing_id is not null;
grant select on public.listing_availability to anon, authenticated;

-- ============ TOURIST ACCOUNT: manage own bookings ============
-- A tourist may cancel their own booking while it is still open. Nothing else about it can change.
create or replace function public.guard_booking_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if auth.uid() = old.tourist_id then
    if new.status <> 'cancelled' or old.status not in ('requested','confirmed') then
      raise exception 'You can only cancel an open booking';
    end if;
    new.tourist_id := old.tourist_id; new.listing_id := old.listing_id;
    new.starts_at := old.starts_at; new.ends_at := old.ends_at;
    new.total_usd := old.total_usd; new.platform_fee_usd := old.platform_fee_usd;
    new.payment_ref := old.payment_ref;
    return new;
  end if;
  return new;
end $$;
drop trigger if exists bookings_guard on public.bookings;
create trigger bookings_guard before update on public.bookings for each row execute function public.guard_booking_update();
drop policy if exists "tourist cancel booking" on public.bookings;
create policy "tourist cancel booking" on public.bookings for update using (auth.uid() = tourist_id) with check (auth.uid() = tourist_id);

create or replace function public.guard_destbooking_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if auth.uid() = old.tourist_id then
    if new.status <> 'cancelled' or old.status not in ('requested','confirmed') then
      raise exception 'You can only cancel an open booking';
    end if;
    new.destination := old.destination; new.visit_date := old.visit_date;
    new.slot := old.slot; new.guests := old.guests; new.tourist_id := old.tourist_id;
  end if;
  return new;
end $$;
drop trigger if exists destbookings_guard on public.destination_bookings;
create trigger destbookings_guard before update on public.destination_bookings for each row execute function public.guard_destbooking_update();
drop policy if exists "tourist cancel dest booking" on public.destination_bookings;
create policy "tourist cancel dest booking" on public.destination_bookings for update using (auth.uid() = tourist_id) with check (auth.uid() = tourist_id);

-- ============ TRIPS, ORDERS, SETTINGS, NOTIFICATIONS, MESSAGES, REPORTS ============
create table if not exists public.platform_settings(
  key text primary key, value jsonb not null, updated_at timestamptz default now()
);
alter table public.platform_settings enable row level security;
drop policy if exists settings_read on public.platform_settings;
create policy settings_read on public.platform_settings for select using (true);
drop policy if exists settings_admin on public.platform_settings;
create policy settings_admin on public.platform_settings for all using (public.is_admin()) with check (public.is_admin());
insert into public.platform_settings(key, value) values
 ('fx', '{"base":"USD","as_of":"2026-11-28","note":"Indicative rates, set by the admin","rates":{"USD":1,"EGP":50,"EUR":0.92,"GBP":0.79,"SAR":3.75,"AED":3.67}}'),
 ('fees', '{"platform_fee_pct":10}')
on conflict (key) do nothing;

create table if not exists public.trips(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null default 'My trip',
  status text not null default 'draft' check (status in ('draft','booked','cancelled')),
  created_at timestamptz default now()
);
create table if not exists public.trip_items(
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  listing_id uuid not null references public.listings on delete cascade,
  day date not null,
  nights int not null default 1 check (nights between 1 and 60),
  guests int not null default 1 check (guests between 1 and 50),
  note text,
  created_at timestamptz default now()
);
create index if not exists trip_items_trip_idx on public.trip_items(trip_id);
alter table public.trips enable row level security;
alter table public.trip_items enable row level security;
drop policy if exists trips_own on public.trips;
create policy trips_own on public.trips for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists trip_items_own on public.trip_items;
create policy trip_items_own on public.trip_items for all
  using (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid() and t.status = 'draft'));

create sequence if not exists public.invoice_seq start 1001;
create table if not exists public.orders(
  id uuid primary key default gen_random_uuid(),
  tourist_id uuid not null references auth.users on delete cascade,
  trip_id uuid references public.trips on delete set null,
  currency text not null default 'USD',
  fx_rate numeric(12,6) not null default 1,
  subtotal_usd numeric(12,2) not null,
  fee_usd numeric(12,2) not null,
  total_usd numeric(12,2) not null,
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment','paid','cancelled','refunded')),
  payment_provider text default 'offline',
  payment_ref text,
  invoice_no text not null default ('KMT-' || nextval('public.invoice_seq')),
  created_at timestamptz default now()
);
alter table public.orders enable row level security;
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select using (auth.uid() = tourist_id or public.is_admin());
drop policy if exists orders_admin_update on public.orders;
create policy orders_admin_update on public.orders for update using (public.is_admin()) with check (public.is_admin());
alter table public.bookings add column if not exists order_id uuid references public.orders on delete set null;
alter table public.bookings add column if not exists guests int default 1;

-- the booking engine: prices come from the database, never from the browser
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
    if it.kind in ('room','property','car') and exists (
      select 1 from public.bookings b
      where b.listing_id = it.listing_id and b.status = 'confirmed'
        and b.starts_at::date <= e and coalesce(b.ends_at, b.starts_at)::date >= s
    ) then raise exception '"%" is already booked on those dates', it.title; end if;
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

create table if not exists public.notifications(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null, body text, link text,
  read boolean default false, created_at timestamptz default now()
);
alter table public.notifications enable row level security;
drop policy if exists notif_own on public.notifications;
create policy notif_own on public.notifications for select using (auth.uid() = user_id);
drop policy if exists notif_mark on public.notifications;
create policy notif_mark on public.notifications for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.notify_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; ltitle text;
begin
  select p.user_id, l.title into owner, ltitle from public.listings l join public.partners p on p.id = l.partner_id where l.id = new.listing_id;
  if tg_op = 'INSERT' then
    if owner is not null then
      insert into public.notifications(user_id, title, body, link) values (owner, 'New booking request', ltitle, 'partner-dashboard.html');
    end if;
  elsif new.status is distinct from old.status then
    insert into public.notifications(user_id, title, body, link)
      values (new.tourist_id, 'Booking ' || new.status, ltitle, 'account.html');
    if new.status = 'cancelled' and owner is not null then
      insert into public.notifications(user_id, title, body, link) values (owner, 'Booking cancelled', ltitle, 'partner-dashboard.html');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists bookings_notify on public.bookings;
create trigger bookings_notify after insert or update on public.bookings for each row execute function public.notify_booking();

create table if not exists public.messages(
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings on delete cascade,
  sender_id uuid not null references auth.users on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz default now()
);
create index if not exists messages_booking_idx on public.messages(booking_id, created_at);
alter table public.messages enable row level security;
create or replace function public.can_chat(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings bk
    left join public.listings l on l.id = bk.listing_id
    left join public.partners p on p.id = l.partner_id
    where bk.id = b and (bk.tourist_id = auth.uid() or p.user_id = auth.uid() or public.is_admin())
  )
$$;
drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select using (public.can_chat(booking_id));
drop policy if exists messages_send on public.messages;
create policy messages_send on public.messages for insert with check (auth.uid() = sender_id and public.can_chat(booking_id));

create table if not exists public.reports(
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users on delete cascade,
  target_type text not null check (target_type in ('listing','partner','review','user')),
  target_id text not null,
  reason text not null check (length(reason) between 3 and 1000),
  status text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at timestamptz default now()
);
alter table public.reports enable row level security;
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert with check (auth.uid() = reporter_id);
drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select using (auth.uid() = reporter_id or public.is_admin());
drop policy if exists reports_admin on public.reports;
create policy reports_admin on public.reports for update using (public.is_admin()) with check (public.is_admin());

-- bookings are created only by the booking engine (checkout_trip), so prices cannot be forged from the browser
drop policy if exists "tourist create booking" on public.bookings;

-- ============ PARTNER OPERATIONS, ORDER ACTIONS, MODERATION ============
drop policy if exists "partner read own bookings" on public.bookings;
create policy "partner read own bookings" on public.bookings for select using (
  exists (select 1 from public.listings l join public.partners p on p.id = l.partner_id
          where l.id = listing_id and p.user_id = auth.uid()));
drop policy if exists "admin update listings" on public.listings;
create policy "admin update listings" on public.listings for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete listings" on public.listings;
create policy "admin delete listings" on public.listings for delete using (public.is_admin());

create or replace function public.guard_booking_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() or current_setting('kemet.rpc', true) = '1' then return new; end if;
  if auth.uid() = old.tourist_id then
    if new.status <> 'cancelled' or old.status not in ('requested','confirmed') then
      raise exception 'You can only cancel an open booking';
    end if;
    new.tourist_id := old.tourist_id; new.listing_id := old.listing_id;
    new.starts_at := old.starts_at; new.ends_at := old.ends_at;
    new.total_usd := old.total_usd; new.platform_fee_usd := old.platform_fee_usd;
    new.payment_ref := old.payment_ref; new.order_id := old.order_id; new.guests := old.guests;
    return new;
  end if;
  raise exception 'Not allowed';
end $$;

create or replace function public.partner_respond(p_booking uuid, p_action text) returns text
language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; l public.listings%rowtype; ok boolean; newst text;
begin
  select * into b from public.bookings where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;
  select * into l from public.listings where id = b.listing_id;
  select exists(select 1 from public.partners p where p.id = l.partner_id and p.user_id = auth.uid()) into ok;
  if not ok then raise exception 'Not your booking'; end if;
  if p_action = 'confirm' then
    if b.status <> 'requested' then raise exception 'Only a new request can be confirmed'; end if;
    if l.kind in ('room','property','car') and exists (
      select 1 from public.bookings x where x.listing_id = b.listing_id and x.id <> b.id and x.status = 'confirmed'
        and x.starts_at::date <= coalesce(b.ends_at, b.starts_at)::date and coalesce(x.ends_at, x.starts_at)::date >= b.starts_at::date)
    then raise exception 'Another confirmed booking overlaps these dates'; end if;
    newst := 'confirmed';
  elsif p_action = 'decline' then
    if b.status not in ('requested','confirmed') then raise exception 'This booking is closed'; end if;
    newst := 'declined';
  elsif p_action = 'complete' then
    if b.status <> 'confirmed' then raise exception 'Only a confirmed booking can be completed'; end if;
    if b.starts_at::date > current_date then raise exception 'The service date has not arrived yet'; end if;
    newst := 'done';
  else raise exception 'Unknown action'; end if;
  perform set_config('kemet.rpc', '1', true);
  update public.bookings set status = newst where id = p_booking;
  return newst;
end $$;
revoke all on function public.partner_respond(uuid, text) from public, anon;
grant execute on function public.partner_respond(uuid, text) to authenticated;

create or replace function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order and tourist_id = auth.uid();
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'awaiting_payment' then raise exception 'Only an unpaid order can be cancelled here'; end if;
  perform set_config('kemet.rpc', '1', true);
  update public.bookings set status = 'cancelled' where order_id = p_order and status in ('requested','confirmed');
  update public.orders set status = 'cancelled' where id = p_order;
end $$;
revoke all on function public.cancel_order(uuid) from public, anon;
grant execute on function public.cancel_order(uuid) to authenticated;

-- payment adapter (offline for now): the admin records a payment received outside the site
create or replace function public.admin_set_order(p_order uuid, p_status text, p_ref text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('awaiting_payment','paid','cancelled','refunded') then raise exception 'Bad status'; end if;
  update public.orders set status = p_status, payment_ref = coalesce(p_ref, payment_ref) where id = p_order;
  if p_status in ('cancelled','refunded') then
    perform set_config('kemet.rpc', '1', true);
    update public.bookings set status = 'cancelled' where order_id = p_order and status in ('requested','confirmed');
  end if;
  insert into public.notifications(user_id, title, body, link)
    select tourist_id, 'Order ' || invoice_no || ' ' || p_status, null, 'account.html' from public.orders where id = p_order;
end $$;
revoke all on function public.admin_set_order(uuid, text, text) from public, anon;
grant execute on function public.admin_set_order(uuid, text, text) to authenticated;

-- activities, tours and attraction tickets
alter table public.listings drop constraint if exists listings_kind_check;
alter table public.listings add constraint listings_kind_check check (kind in ('car','room','property','guide_service','restaurant','activity'));
