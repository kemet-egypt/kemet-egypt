-- 011: Support system. Tickets (optionally linked to a booking), chat with translation, attachments, internal notes,
-- canned replies, status steps, dispute decisions, auto-close and a satisfaction rating. Free tier only. Safe to re-run.

create table if not exists public.support_tickets(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  booking_id uuid references public.bookings on delete set null,
  subject text not null check (length(subject) between 2 and 120),
  category text not null default 'general' check (category in ('general','booking','payment','complaint','report','dispute','other')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_user','resolved','closed')),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  closed_at timestamptz,
  csat int check (csat between 1 and 5), csat_note text,
  dispute_pct_suggested int, dispute_decision_pct int, dispute_note text, decided_at timestamptz
);
create index if not exists support_tickets_user on public.support_tickets(user_id, last_message_at desc);
alter table public.support_tickets enable row level security;
drop policy if exists st_read on public.support_tickets;
create policy st_read on public.support_tickets for select using (user_id = auth.uid() or public.is_admin());

create table if not exists public.support_messages(
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets on delete cascade,
  sender_id uuid references auth.users on delete set null,
  from_support boolean not null default false,
  internal boolean not null default false,
  system boolean not null default false,
  body text not null default '' check (length(body) <= 2000),
  attach_path text, attach_name text, attach_type text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  src_lang text,
  check (length(body) > 0 or attach_path is not null)
);
create index if not exists support_messages_idx on public.support_messages(ticket_id, created_at);
alter table public.support_messages enable row level security;
drop policy if exists sm_read on public.support_messages;
create policy sm_read on public.support_messages for select using (
  public.is_admin() or (internal = false and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = auth.uid())));

create table if not exists public.support_translations(
  message_id uuid not null references public.support_messages on delete cascade,
  lang text not null, body text not null, created_at timestamptz default now(),
  primary key (message_id, lang)
);
alter table public.support_translations enable row level security;
drop policy if exists sx_read on public.support_translations;
create policy sx_read on public.support_translations for select using (
  exists (select 1 from public.support_messages m where m.id = message_id));

-- canned replies (admin only). The samples are plain starter text, edit or delete them in the console.
create table if not exists public.support_canned(id uuid primary key default gen_random_uuid(), title text not null, body text not null, created_at timestamptz default now());
alter table public.support_canned enable row level security;
drop policy if exists sc_admin on public.support_canned;
create policy sc_admin on public.support_canned for all using (public.is_admin()) with check (public.is_admin());
insert into public.support_canned(title, body)
select * from (values
 ('Received','Thank you for contacting Kemet Support. We received your message and are looking into it now.'),
 ('Need details','Could you share a few more details, such as the date, the place and what exactly went wrong? A photo helps too.'),
 ('Refund policy','Our refund policy: 100% if the service is 48 hours or more away, 50% between 24 and 48 hours, and no refund under 24 hours. We review every dispute case by case.'),
 ('Resolved','We have fixed this. If anything is still wrong, just reply here and we will reopen it.'),
 ('Sorry','We are sorry about this experience and we are working to make it right.')) v(title, body)
where not exists (select 1 from public.support_canned);

-- attachments: private bucket, 5 MB, images and PDF. Folder = the ticket owner's user id.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('support-files', 'support-files', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'];
drop policy if exists "support files insert" on storage.objects;
create policy "support files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'support-files' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "support files read" on storage.objects;
create policy "support files read" on storage.objects for select to authenticated
  using (bucket_id = 'support-files' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- open a ticket. A user opens their own. An admin can pass p_user to start a conversation with that user.
create or replace function public.support_open_ticket(p_subject text, p_category text, p_booking uuid, p_body text, p_user uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid; adm boolean := public.is_admin() and p_user is not null; tid uuid; b text := btrim(coalesce(p_body,'')); s text := btrim(coalesce(p_subject,'')); n int; st timestamptz; hrs numeric; pct int; ok boolean;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if length(s) < 2 or length(s) > 120 then raise exception 'Add a short subject'; end if;
  if length(b) < 1 or length(b) > 2000 then raise exception 'Write a message (up to 2000 characters)'; end if;
  uid := case when adm then p_user else auth.uid() end;
  if not exists (select 1 from auth.users where id = uid) then raise exception 'Unknown user'; end if;
  if p_category not in ('general','booking','payment','complaint','report','dispute','other') then p_category := 'general'; end if;
  select count(*) into n from public.support_tickets where user_id = uid and created_at > now() - interval '1 hour';
  if n >= 10 then raise exception 'Too many tickets, please continue in an existing one'; end if;
  if p_booking is not null then
    select starts_at into st from public.bookings where id = p_booking;
    select exists (select 1 from public.bookings bk join public.listings l on l.id = bk.listing_id left join public.partners p on p.id = l.partner_id
      where bk.id = p_booking and (bk.tourist_id = uid or p.user_id = uid)) into ok;
    if not ok then raise exception 'That booking is not yours'; end if;
  end if;
  if p_category = 'dispute' and p_booking is null then raise exception 'Choose the booking you are disputing'; end if;
  if p_category = 'dispute' then
    hrs := extract(epoch from (st - now())) / 3600;
    pct := case when st is null then 0 when hrs >= 48 then 100 when hrs >= 24 then 50 else 0 end;
  end if;
  insert into public.support_tickets(user_id, booking_id, subject, category, status, dispute_pct_suggested)
    values (uid, p_booking, s, p_category, case when adm then 'waiting_user' else 'open' end, pct) returning id into tid;
  insert into public.support_messages(ticket_id, sender_id, from_support, body) values (tid, auth.uid(), adm, b);
  return tid;
end $$;
revoke all on function public.support_open_ticket(text, text, uuid, text, uuid) from public, anon;
grant execute on function public.support_open_ticket(text, text, uuid, text, uuid) to authenticated;

create or replace function public.support_send(p_ticket uuid, p_body text, p_internal boolean default false, p_path text default null, p_name text default null, p_type text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare t public.support_tickets%rowtype; adm boolean := public.is_admin(); mid uuid; n int; b text := btrim(coalesce(p_body,''));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into t from public.support_tickets where id = p_ticket;
  if not found or (t.user_id <> auth.uid() and not adm) then raise exception 'Ticket not found'; end if;
  if length(b) > 2000 or (length(b) = 0 and p_path is null) then raise exception 'Write a message (up to 2000 characters)'; end if;
  if p_path is not null and p_path not like t.user_id::text || '/%' then raise exception 'Bad attachment'; end if;
  select count(*) into n from public.support_messages where sender_id = auth.uid() and created_at > now() - interval '1 minute';
  if n >= 20 then raise exception 'Too many messages, slow down'; end if;
  insert into public.support_messages(ticket_id, sender_id, from_support, internal, body, attach_path, attach_name, attach_type)
    values (p_ticket, auth.uid(), adm, adm and coalesce(p_internal,false), b, p_path, left(p_name,120), left(p_type,60)) returning id into mid;
  if not (adm and coalesce(p_internal,false)) then
    update public.support_tickets set last_message_at = now(), closed_at = null,
      status = case when adm then (case when status in ('open','in_progress') then 'waiting_user' else status end) else 'open' end
      where id = p_ticket;
  end if;
  return mid;
end $$;
revoke all on function public.support_send(uuid, text, boolean, text, text, text) from public, anon;
grant execute on function public.support_send(uuid, text, boolean, text, text, text) to authenticated;

create or replace function public.support_mark_read(p_ticket uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then
    update public.support_messages set read_at = now() where ticket_id = p_ticket and from_support = false and system = false and read_at is null;
  else
    update public.support_messages m set read_at = now() from public.support_tickets t
      where m.ticket_id = p_ticket and t.id = m.ticket_id and t.user_id = auth.uid() and m.from_support = true and m.internal = false and m.read_at is null;
  end if;
end $$;
revoke all on function public.support_mark_read(uuid) from public, anon;
grant execute on function public.support_mark_read(uuid) to authenticated;

create or replace function public.support_unread() returns bigint language sql stable security definer set search_path = public as $$
  select case when public.is_admin()
    then (select count(*) from public.support_messages where from_support = false and system = false and read_at is null)
    else (select count(*) from public.support_messages m join public.support_tickets t on t.id = m.ticket_id
          where t.user_id = auth.uid() and m.from_support = true and m.internal = false and m.read_at is null) end
$$;
revoke all on function public.support_unread() from public, anon;
grant execute on function public.support_unread() to authenticated;

-- my tickets (user) or all tickets (admin, optional status filter)
create or replace function public.support_list(p_status text default null) returns table(
  id uuid, user_id uuid, full_name text, email text, role text, subject text, category text, status text, booking_id uuid, booking_title text,
  last_message_at timestamptz, last_body text, unread bigint, csat int)
language sql stable security definer set search_path = public as $$
  select t.id, t.user_id, p.full_name, u.email::text, p.role, t.subject, t.category, t.status, t.booking_id, l.title, t.last_message_at,
    (select coalesce(nullif(m.body,''), '[attachment]') from public.support_messages m where m.ticket_id = t.id and (public.is_admin() or m.internal = false) order by m.created_at desc limit 1),
    (select count(*) from public.support_messages m where m.ticket_id = t.id and m.read_at is null and m.internal = false and m.system = false
       and m.from_support = (not public.is_admin())),
    t.csat
  from public.support_tickets t join auth.users u on u.id = t.user_id left join public.profiles p on p.id = t.user_id
  left join public.bookings bk on bk.id = t.booking_id left join public.listings l on l.id = bk.listing_id
  where (public.is_admin() or t.user_id = auth.uid()) and (p_status is null or (p_status = 'active' and t.status in ('open','in_progress','waiting_user')) or t.status = p_status)
  order by (select count(*) from public.support_messages m where m.ticket_id = t.id and m.read_at is null and m.internal = false and m.system = false and m.from_support = (not public.is_admin())) > 0 desc, t.last_message_at desc
  limit 200
$$;
revoke all on function public.support_list(text) from public, anon;
grant execute on function public.support_list(text) to authenticated;

-- bookings a user can attach to a ticket (their own, or the ones for their listings)
create or replace function public.support_my_bookings() returns table(id uuid, title text, starts_at timestamptz, status text)
language sql stable security definer set search_path = public as $$
  select bk.id, l.title, bk.starts_at, bk.status from public.bookings bk join public.listings l on l.id = bk.listing_id left join public.partners p on p.id = l.partner_id
  where bk.tourist_id = auth.uid() or p.user_id = auth.uid() order by bk.starts_at desc nulls last limit 50
$$;
revoke all on function public.support_my_bookings() from public, anon;
grant execute on function public.support_my_bookings() to authenticated;

create or replace function public.support_set_status(p_ticket uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('open','in_progress','waiting_user','resolved','closed') then raise exception 'Bad status'; end if;
  update public.support_tickets set status = p_status, closed_at = case when p_status in ('resolved','closed') then now() else null end where id = p_ticket;
end $$;
revoke all on function public.support_set_status(uuid, text) from public, anon;
grant execute on function public.support_set_status(uuid, text) to authenticated;

create or replace function public.support_rate(p_ticket uuid, p_score int, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_score < 1 or p_score > 5 then raise exception 'Choose 1 to 5'; end if;
  update public.support_tickets set csat = p_score, csat_note = left(btrim(p_note), 500)
    where id = p_ticket and user_id = auth.uid() and status in ('resolved','closed') and csat is null;
  if not found then raise exception 'You can rate a resolved ticket once'; end if;
end $$;
revoke all on function public.support_rate(uuid, int, text) from public, anon;
grant execute on function public.support_rate(uuid, int, text) to authenticated;

-- dispute decision: the admin decides. The tier suggestion (100/50/0) is only a starting point.
-- A refund above 0% is recorded as a processed refund request (money is returned by you in Paymob, test mode for now).
create or replace function public.admin_decide_dispute(p_ticket uuid, p_pct int, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare t public.support_tickets%rowtype; bk public.bookings%rowtype; amt numeric; msg text;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into t from public.support_tickets where id = p_ticket;
  if not found or t.category <> 'dispute' or t.booking_id is null then raise exception 'Not a dispute ticket'; end if;
  if t.decided_at is not null then raise exception 'Already decided'; end if;
  if p_pct < 0 or p_pct > 100 then raise exception 'Percent must be 0 to 100'; end if;
  select * into bk from public.bookings where id = t.booking_id;
  amt := round(coalesce(bk.total_usd,0) * p_pct / 100, 2);
  if p_pct > 0 and bk.order_id is not null and bk.tourist_id = t.user_id then
    if exists (select 1 from public.refund_requests where order_id = bk.order_id and status <> 'rejected') then raise exception 'A refund already exists for this order'; end if;
    insert into public.refund_requests(order_id, tourist_id, refund_pct, refund_usd, status, note, processed_at)
      values (bk.order_id, bk.tourist_id, p_pct, amt, 'processed', 'Dispute decision', now());
  end if;
  update public.support_tickets set dispute_decision_pct = p_pct, dispute_note = left(p_note, 500), decided_at = now(), status = 'resolved', closed_at = now(), last_message_at = now() where id = p_ticket;
  msg := case when p_pct = 0 then 'Our decision on your dispute: no refund.' else 'Our decision on your dispute: a ' || p_pct || '% refund ($' || amt || ').' end
    || case when coalesce(btrim(p_note),'') <> '' then ' ' || btrim(p_note) else '' end;
  insert into public.support_messages(ticket_id, sender_id, from_support, system, body) values (p_ticket, auth.uid(), true, false, msg);
end $$;
revoke all on function public.admin_decide_dispute(uuid, int, text) from public, anon;
grant execute on function public.admin_decide_dispute(uuid, int, text) to authenticated;

create or replace function public.admin_find_users(q text) returns table(id uuid, full_name text, email text, role text)
language sql stable security definer set search_path = public as $$
  select u.id, p.full_name, u.email::text, p.role from auth.users u left join public.profiles p on p.id = u.id
  where public.is_admin() and length(btrim(q)) >= 2 and (u.email ilike '%' || btrim(q) || '%' or p.full_name ilike '%' || btrim(q) || '%')
  order by p.full_name nulls last limit 15
$$;
revoke all on function public.admin_find_users(text) from public, anon;
grant execute on function public.admin_find_users(text) to authenticated;

-- auto-close: resolved for 3 days, or waiting for the user for 7 days. Runs hourly (pg_cron) and is safe to call any time.
create or replace function public.support_autoclose() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, status from public.support_tickets
    where (status = 'resolved' and closed_at < now() - interval '3 days') or (status = 'waiting_user' and last_message_at < now() - interval '7 days') loop
    update public.support_tickets set status = 'closed', closed_at = now() where id = r.id;
    insert into public.support_messages(ticket_id, sender_id, from_support, system, body, read_at)
      values (r.id, null, true, true, case when r.status = 'resolved' then 'This ticket was closed automatically after 3 days. Reply any time to reopen it.' else 'This ticket was closed automatically because we did not hear back for 7 days. Reply any time to reopen it.' end, now());
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.support_autoclose() from public, anon, authenticated;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('kemet-support-autoclose', '17 * * * *', 'select public.support_autoclose()');
exception when others then raise notice 'pg_cron not scheduled: %', sqlerrm; end $$;

-- notifications both ways, with in-app bell and email (existing trigger). One unread per ticket and side in 30 minutes.
create or replace function public.notify_support() returns trigger language plpgsql security definer set search_path = public as $$
declare t public.support_tickets%rowtype; r text; nm text; a record; ttl text;
begin
  if new.internal or new.system then return null; end if;
  select * into t from public.support_tickets where id = new.ticket_id;
  if new.from_support then
    select role into r from public.profiles where id = t.user_id;
    ttl := 'Support replied: ' || t.subject;
    if not exists (select 1 from public.notifications where user_id = t.user_id and read = false and title = ttl and created_at > now() - interval '30 minutes') then
      insert into public.notifications(user_id, title, body, link)
        values (t.user_id, ttl, 'Kemet Support sent you a message. Open Support to read and reply.', case when r = 'partner' then 'partner-dashboard.html#support' else 'app.html#support' end);
    end if;
  else
    select coalesce(full_name, 'A user') into nm from public.profiles where id = t.user_id;
    for a in select id from public.profiles where role = 'admin' loop
      ttl := 'New support message';
      if not exists (select 1 from public.notifications where user_id = a.id and read = false and title = ttl and body = nm || ': ' || t.subject and created_at > now() - interval '30 minutes') then
        insert into public.notifications(user_id, title, body, link) values (a.id, ttl, nm || ': ' || t.subject, '/admin/#sp');
      end if;
    end loop;
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists support_notify on public.support_messages;
create trigger support_notify after insert on public.support_messages for each row execute function public.notify_support();

-- tell the user when a ticket is resolved or closed so they can rate it
create or replace function public.notify_support_status() returns trigger language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if new.status in ('resolved','closed') and old.status not in ('resolved','closed') and new.csat is null then
    select role into r from public.profiles where id = new.user_id;
    insert into public.notifications(user_id, title, body, link)
      values (new.user_id, 'Ticket ' || new.status || ': ' || new.subject, 'Tell us how we did. It takes one tap.', case when r = 'partner' then 'partner-dashboard.html#support' else 'app.html#support' end);
  end if; return null;
exception when others then return null;
end $$;
drop trigger if exists support_status_notify on public.support_tickets;
create trigger support_status_notify after update on public.support_tickets for each row execute function public.notify_support_status();

do $$ begin
  begin alter publication supabase_realtime add table public.support_messages; exception when others then null; end;
  begin alter publication supabase_realtime add table public.support_translations; exception when others then null; end;
  begin alter publication supabase_realtime add table public.support_tickets; exception when others then null; end;
end $$;
