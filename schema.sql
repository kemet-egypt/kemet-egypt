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
  kind text not null check (kind in ('car','room','property','guide_service','restaurant')),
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
