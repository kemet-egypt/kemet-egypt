-- 007: refunds, partner payouts, audit log, client error log, rate limits, snapshots, keep-awake ping
create table if not exists public.refund_requests(
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  tourist_id uuid not null,
  refund_pct int not null check (refund_pct between 0 and 100),
  refund_usd numeric(12,2) not null,
  status text not null default 'pending' check (status in ('pending','processed','rejected')),
  note text, created_at timestamptz default now(), processed_at timestamptz
);
alter table public.refund_requests enable row level security;
drop policy if exists rr_read on public.refund_requests;
create policy rr_read on public.refund_requests for select using (auth.uid() = tourist_id or public.is_admin());
drop policy if exists rr_admin on public.refund_requests;
create policy rr_admin on public.refund_requests for update using (public.is_admin()) with check (public.is_admin());

-- DRAFT policy (owner must approve): 100% if the earliest service starts 48h or more away, 50% for 24-48h, 0% under 24h.
create or replace function public.request_refund(p_order uuid) returns json
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype; first_start timestamptz; hrs numeric; pct int; amt numeric; rid uuid;
begin
  select * into o from public.orders where id = p_order and tourist_id = auth.uid();
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'paid' then raise exception 'Only a paid order can be refunded'; end if;
  if exists (select 1 from public.refund_requests where order_id = p_order and status <> 'rejected') then raise exception 'A refund was already requested for this order'; end if;
  select min(starts_at) into first_start from public.bookings where order_id = p_order and status in ('requested','confirmed');
  if first_start is null then raise exception 'Nothing left to cancel on this order'; end if;
  hrs := extract(epoch from (first_start - now())) / 3600;
  pct := case when hrs >= 48 then 100 when hrs >= 24 then 50 else 0 end;
  amt := round(o.subtotal_usd * pct / 100 + case when pct = 100 then o.fee_usd else 0 end, 2);
  insert into public.refund_requests(order_id, tourist_id, refund_pct, refund_usd) values (p_order, auth.uid(), pct, amt) returning id into rid;
  perform set_config('kemet.rpc', '1', true);
  update public.bookings set status = 'cancelled' where order_id = p_order and status in ('requested','confirmed');
  insert into public.notifications(user_id, title, body, link) values (auth.uid(), 'Refund requested for ' || o.invoice_no, pct || '% refund under the cancellation policy. We will process it and confirm.', 'account.html');
  return json_build_object('refund_id', rid, 'pct', pct, 'refund_usd', amt);
end $$;
revoke all on function public.request_refund(uuid) from public, anon;
grant execute on function public.request_refund(uuid) to authenticated;

create or replace function public.admin_process_refund(p_req uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.refund_requests%rowtype;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into r from public.refund_requests where id = p_req;
  if not found or r.status <> 'pending' then raise exception 'Request not pending'; end if;
  update public.refund_requests set status = case when p_approve then 'processed' else 'rejected' end, note = p_note, processed_at = now() where id = p_req;
  if p_approve then update public.orders set status = 'refunded' where id = r.order_id; end if;
  insert into public.notifications(user_id, title, body, link) values (r.tourist_id, case when p_approve then 'Refund processed' else 'Refund not approved' end, p_note, 'account.html');
end $$;
revoke all on function public.admin_process_refund(uuid, boolean, text) from public, anon;
grant execute on function public.admin_process_refund(uuid, boolean, text) to authenticated;

-- partner payout view (DRAFT rule: a booking is payable once it is marked done)
create or replace function public.my_partner_payouts() returns table(booking_id uuid, title text, starts_at timestamptz, gross_usd numeric, fee_usd numeric, net_usd numeric, booking_status text, order_status text)
language sql security definer set search_path = public stable as $$
  select b.id, l.title, b.starts_at, b.total_usd, b.platform_fee_usd, b.total_usd - coalesce(b.platform_fee_usd,0), b.status, o.status
  from public.bookings b join public.listings l on l.id = b.listing_id join public.partners p on p.id = l.partner_id
  left join public.orders o on o.id = b.order_id
  where p.user_id = auth.uid() order by b.starts_at desc nulls last limit 200 $$;
revoke all on function public.my_partner_payouts() from public, anon;
grant execute on function public.my_partner_payouts() to authenticated;

-- audit log
create table if not exists public.admin_audit(id bigserial primary key, at timestamptz default now(), actor uuid, tbl text, row_id text, change text);
alter table public.admin_audit enable row level security;
drop policy if exists aa_admin on public.admin_audit;
create policy aa_admin on public.admin_audit for select using (public.is_admin());
create or replace function public.audit_status() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.admin_audit(actor, tbl, row_id, change) values (auth.uid(), tg_table_name, new.id::text, old.status || ' -> ' || new.status);
  end if; return new; end $$;
drop trigger if exists audit_orders on public.orders; create trigger audit_orders after update on public.orders for each row execute function public.audit_status();
drop trigger if exists audit_partners on public.partners; create trigger audit_partners after update on public.partners for each row execute function public.audit_status();
drop trigger if exists audit_refunds on public.refund_requests; create trigger audit_refunds after update on public.refund_requests for each row execute function public.audit_status();

-- client error log (anonymous insert, throttled)
create table if not exists public.client_errors(id bigserial primary key, at timestamptz default now(), page text, msg text, ua text);
alter table public.client_errors enable row level security;
drop policy if exists ce_insert on public.client_errors; create policy ce_insert on public.client_errors for insert to anon, authenticated with check (length(coalesce(msg,'')) <= 500);
drop policy if exists ce_admin on public.client_errors; create policy ce_admin on public.client_errors for select using (public.is_admin());
create or replace function public.throttle_inserts() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; lim int := tg_argv[0]::int; win text := tg_argv[1];
begin
  execute format('select count(*) from public.%I where %s > now() - interval %L', tg_table_name, case tg_table_name when 'client_errors' then 'at' else 'created_at' end, win) into n;
  if n >= lim then raise exception 'Too many requests, try again later'; end if; return new; end $$;
drop trigger if exists th_ce on public.client_errors; create trigger th_ce before insert on public.client_errors for each row execute function public.throttle_inserts('60', '1 minute');
drop trigger if exists th_cm on public.contact_messages; create trigger th_cm before insert on public.contact_messages for each row execute function public.throttle_inserts('30', '1 hour');

-- weekly snapshot of key tables inside the database (not an off-site backup)
create schema if not exists backup;
create or replace function public.take_snapshot() returns text language plpgsql security definer set search_path = public as $$
declare t text; sfx text := to_char(now(), 'YYYYMMDD'); r record;
begin
  foreach t in array array['orders','bookings','partners','listings','profiles','refund_requests'] loop
    execute format('drop table if exists backup.%I', t || '_' || sfx);
    execute format('create table backup.%I as select * from public.%I', t || '_' || sfx, t);
  end loop;
  for r in select table_name from information_schema.tables where table_schema = 'backup' and right(table_name, 8) < to_char(now() - interval '28 days', 'YYYYMMDD') loop
    execute format('drop table backup.%I', r.table_name);
  end loop;
  return sfx;
end $$;
revoke all on function public.take_snapshot() from public, anon, authenticated;
revoke all on schema backup from public, anon, authenticated;

-- free keep-awake ping for the Render free instance, and the weekly snapshot
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('kemet-keepalive', '*/10 * * * *', $$select net.http_get('https://kemet-egypt.onrender.com/index.html')$$);
select cron.schedule('kemet-snapshot', '0 3 * * 0', $$select public.take_snapshot()$$);
