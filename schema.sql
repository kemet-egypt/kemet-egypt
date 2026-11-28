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
