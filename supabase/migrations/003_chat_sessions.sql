create table if not exists public.chat_sessions(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Chat',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create index if not exists chat_sessions_user_idx on public.chat_sessions(user_id, updated_at desc);
alter table public.chat_sessions enable row level security;
drop policy if exists chat_sessions_own on public.chat_sessions;
create policy chat_sessions_own on public.chat_sessions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.chat_sessions from anon;
grant select, insert, update, delete on public.chat_sessions to authenticated;
