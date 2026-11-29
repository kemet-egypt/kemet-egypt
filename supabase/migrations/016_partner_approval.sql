-- 016: partner approval flow. requested -> confirmed | declined (reason) | expired (deadline). Pay and chat only after acceptance.
alter table public.bookings add column if not exists respond_by timestamptz;
alter table public.bookings add column if not exists decline_reason text;
alter table public.bookings add column if not exists responded_at timestamptz;
insert into public.platform_settings(key, value) values ('booking', '{"response_hours": 24}'::jsonb) on conflict (key) do nothing;

create or replace function public.bookings_set_deadline() returns trigger language plpgsql security definer set search_path = public as $$
declare hrs numeric;
begin
  if new.status = 'requested' and new.respond_by is null then
    select coalesce((value->>'response_hours')::numeric, 24) into hrs from public.platform_settings where key = 'booking';
    hrs := coalesce(hrs, 24);
    new.respond_by := greatest(now() + interval '1 hour', least(now() + hrs * interval '1 hour', new.starts_at - interval '2 hours'));
  end if;
  return new;
end $$;
drop trigger if exists bookings_deadline_t on public.bookings;
create trigger bookings_deadline_t before insert on public.bookings for each row execute function public.bookings_set_deadline();

-- release the order after a decline or expiry: cancel an unpaid order, or queue a 100% refund for a paid one (the service never started)
create or replace function public._release_booking_order(b public.bookings, why text) returns void language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  if b.order_id is null then return; end if;
  select * into o from public.orders where id = b.order_id for update;
  if not found then return; end if;
  if o.status = 'awaiting_payment' then
    if not exists (select 1 from public.bookings x where x.order_id = o.id and x.id <> b.id and x.status in ('requested','confirmed','done')) then
      update public.orders set status = 'cancelled' where id = o.id;
    else
      update public.orders set subtotal_usd = greatest(subtotal_usd - b.total_usd, 0), fee_usd = greatest(fee_usd - b.platform_fee_usd, 0), total_usd = greatest(total_usd - b.total_usd - b.platform_fee_usd, 0) where id = o.id;
    end if;
  elsif o.status = 'paid' then
    insert into public.refund_requests(order_id, tourist_id, refund_pct, refund_usd, note)
    values (o.id, o.tourist_id, 100, round(b.total_usd + b.platform_fee_usd, 2), why);
    insert into public.notifications(user_id, title, body, link) values (o.tourist_id, 'Refund queued', '100% refund for ' || o.invoice_no || ' because the booking was not accepted. We will process it and confirm.', 'account.html');
  end if;
end $$;
revoke all on function public._release_booking_order(public.bookings, text) from public, anon, authenticated;

drop function if exists public.partner_respond(uuid, text);
create or replace function public.partner_respond(p_booking uuid, p_action text, p_reason text default null) returns text
language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; l public.listings%rowtype; ok boolean; newst text;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  select * into l from public.listings where id = b.listing_id;
  select exists(select 1 from public.partners p where p.id = l.partner_id and p.user_id = auth.uid()) into ok;
  if not ok then raise exception 'Not your booking'; end if;
  if p_action = 'confirm' then
    if b.status <> 'requested' then raise exception 'Only a new request can be accepted'; end if;
    if b.respond_by is not null and b.respond_by < now() then raise exception 'The response time has passed. This request expired.'; end if;
    if l.kind in ('room','property','car') and exists (
      select 1 from public.bookings x where x.listing_id = b.listing_id and x.id <> b.id and x.status = 'confirmed'
        and x.starts_at::date <= coalesce(b.ends_at, b.starts_at)::date and coalesce(x.ends_at, x.starts_at)::date >= b.starts_at::date)
    then raise exception 'Another confirmed booking overlaps these dates'; end if;
    newst := 'confirmed';
  elsif p_action = 'decline' then
    if b.status not in ('requested','confirmed') then raise exception 'This booking is closed'; end if;
    if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Please give a short reason for declining'; end if;
    newst := 'declined';
  elsif p_action = 'complete' then
    if b.status <> 'confirmed' then raise exception 'Only a confirmed booking can be completed'; end if;
    if b.starts_at::date > current_date then raise exception 'The service date has not arrived yet'; end if;
    newst := 'done';
  else raise exception 'Unknown action'; end if;
  perform set_config('kemet.rpc', '1', true);
  update public.bookings set status = newst, responded_at = case when newst in ('confirmed','declined') then now() else responded_at end,
    decline_reason = case when newst = 'declined' then left(btrim(p_reason), 300) else decline_reason end where id = p_booking;
  if newst = 'declined' then perform public._release_booking_order(b, 'Partner declined the booking'); end if;
  return newst;
end $$;
revoke all on function public.partner_respond(uuid, text, text) from public, anon;
grant execute on function public.partner_respond(uuid, text, text) to authenticated;

create or replace function public.expire_booking_requests() returns int language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype; n int := 0;
begin
  for b in select * from public.bookings where status = 'requested' and (respond_by < now() or starts_at < now()) for update skip locked loop
    perform set_config('kemet.rpc', '1', true);
    update public.bookings set status = 'expired', responded_at = now() where id = b.id;
    perform public._release_booking_order(b, 'Partner did not respond in time');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.expire_booking_requests() from public, anon, authenticated;

create or replace function public.notify_booking() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid; ltitle text; hrs text;
begin
  select p.user_id, l.title into owner, ltitle from public.listings l join public.partners p on p.id = l.partner_id where l.id = new.listing_id;
  if tg_op = 'INSERT' then
    if owner is not null then
      insert into public.notifications(user_id, title, body, link) values (owner, 'New booking request: accept or decline', ltitle || '. Please respond before ' || to_char(new.respond_by at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') || ' (Cairo time).', 'partner-dashboard.html');
    end if;
    insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Request sent, waiting for the partner', ltitle || '. You will pay and can chat once the partner accepts.', 'account.html');
  elsif new.status is distinct from old.status then
    if new.status = 'confirmed' then
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Booking accepted', ltitle || '. You can now pay and chat with the partner.', 'account.html');
    elsif new.status = 'declined' then
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Booking declined', ltitle || '. Reason: ' || coalesce(new.decline_reason, '-') || '. Nothing is charged, or any payment is refunded in full.', 'account.html');
    elsif new.status = 'expired' then
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Request expired', ltitle || '. The partner did not respond in time. Nothing is charged, or any payment is refunded in full.', 'account.html');
      if owner is not null then insert into public.notifications(user_id, title, body, link) values (owner, 'Booking request expired', ltitle || '. You did not respond in time and the dates were released.', 'partner-dashboard.html'); end if;
    else
      insert into public.notifications(user_id, title, body, link) values (new.tourist_id, 'Booking ' || new.status, ltitle, 'account.html');
      if new.status = 'cancelled' and owner is not null then
        insert into public.notifications(user_id, title, body, link) values (owner, 'Booking cancelled', ltitle, 'partner-dashboard.html');
      end if;
    end if;
  end if;
  return null;
end $$;

-- chat opens only after the partner accepts
create or replace function public.can_chat(b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings bk
    left join public.listings l on l.id = bk.listing_id
    left join public.partners p on p.id = l.partner_id
    where bk.id = b and (public.is_admin() or (bk.status in ('confirmed','done') and (bk.tourist_id = auth.uid() or p.user_id = auth.uid())))
  ) $$;

-- payment only after every service on the order is accepted
create or replace function public.order_pay_state(p_order uuid) returns json language plpgsql stable security definer set search_path = public as $$
declare pend int; conf int; dead int;
begin
  if not exists (select 1 from public.orders where id = p_order and (tourist_id = auth.uid() or public.is_admin())) then raise exception 'Order not found'; end if;
  select count(*) filter (where status = 'requested'), count(*) filter (where status in ('confirmed','done')), count(*) filter (where status in ('declined','expired','cancelled'))
    into pend, conf, dead from public.bookings where order_id = p_order;
  return json_build_object('pending', pend, 'accepted', conf, 'closed', dead, 'payable', pend = 0 and conf > 0,
    'respond_by', (select min(respond_by) from public.bookings where order_id = p_order and status = 'requested'));
end $$;
grant execute on function public.order_pay_state(uuid) to authenticated;

create or replace function public.payment_gate() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.bookings where order_id = new.order_id and status = 'requested') then raise exception 'Waiting for partner approval'; end if;
  if not exists (select 1 from public.bookings where order_id = new.order_id and status in ('confirmed','done')) then raise exception 'No accepted booking on this order'; end if;
  return new;
end $$;
drop trigger if exists payment_gate_t on public.payment_attempts;
create trigger payment_gate_t before insert on public.payment_attempts for each row execute function public.payment_gate();

create or replace function public.admin_set_response_hours(p_hours int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_hours < 1 or p_hours > 168 then raise exception 'Choose between 1 and 168 hours'; end if;
  insert into public.platform_settings(key, value) values ('booking', jsonb_build_object('response_hours', p_hours))
  on conflict (key) do update set value = jsonb_build_object('response_hours', p_hours);
end $$;
grant execute on function public.admin_set_response_hours(int) to authenticated;

-- a partial refund must not mark an order with other live bookings as refunded
create or replace function public.admin_process_refund(p_req uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.refund_requests%rowtype;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into r from public.refund_requests where id = p_req;
  if not found or r.status <> 'pending' then raise exception 'Request not pending'; end if;
  update public.refund_requests set status = case when p_approve then 'processed' else 'rejected' end, note = coalesce(p_note, note), processed_at = now() where id = p_req;
  if p_approve and not exists (select 1 from public.bookings where order_id = r.order_id and status in ('requested','confirmed','done')) then
    update public.orders set status = 'refunded' where id = r.order_id;
  end if;
  insert into public.notifications(user_id, title, body, link) values (r.tourist_id, case when p_approve then 'Refund processed' else 'Refund not approved' end, p_note, 'account.html');
end $$;

select cron.unschedule('kemet-expire-requests') where exists (select 1 from cron.job where jobname = 'kemet-expire-requests');
select cron.schedule('kemet-expire-requests', '*/10 * * * *', 'select public.expire_booking_requests()');
update public.bookings set respond_by = now() + interval '24 hours' where status = 'requested' and respond_by is null;
