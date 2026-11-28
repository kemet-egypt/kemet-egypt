create table if not exists public.contact_messages(
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) between 3 and 200),
  message text not null check (length(message) between 1 and 3000),
  created_at timestamptz default now(),
  handled boolean default false
);
alter table public.contact_messages enable row level security;
drop policy if exists cm_insert on public.contact_messages;
create policy cm_insert on public.contact_messages for insert to anon, authenticated with check (true);
drop policy if exists cm_admin on public.contact_messages;
create policy cm_admin on public.contact_messages for all using (public.is_admin()) with check (public.is_admin());
