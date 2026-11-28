-- 015: reviews for every service type with moderation, and partner withdrawals (Vodafone Cash, InstaPay, bank). Free tier only. Safe to re-run.

-- ===== reviews =====
alter table public.reviews add column if not exists hidden boolean not null default false;
alter table public.reviews add column if not exists hidden_reason text;
alter table public.reviews add column if not exists partner_reply text;
alter table public.reviews add column if not exists replied_at timestamptz;

drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select using (not hidden or auth.uid() = tourist_id or public.is_admin());
drop policy if exists reviews_insert on public.reviews;
create policy reviews_insert on public.reviews for insert with check (
  auth.uid() = tourist_id and not hidden and exists (
    select 1 from public.bookings b
    where b.id = booking_id and b.tourist_id = auth.uid() and b.listing_id = reviews.listing_id and b.status = 'done'));
-- the tourist can edit rating and text only, never the moderation columns
create or replace function public.reviews_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if tg_op = 'UPDATE' then
    new.hidden := old.hidden; new.hidden_reason := old.hidden_reason; new.partner_reply := old.partner_reply; new.replied_at := old.replied_at;
    new.listing_id := old.listing_id; new.booking_id := old.booking_id; new.tourist_id := old.tourist_id;
  end if;
  if new.body is not null then new.body := left(trim(new.body), 1500); end if;
  return new;
end $$;
drop trigger if exists reviews_guard_t on public.reviews;
create trigger reviews_guard_t before insert or update on public.reviews for each row execute function public.reviews_guard();

create or replace function public.refresh_listing_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  if tg_op = 'DELETE' then lid := old.listing_id; else lid := new.listing_id; end if;
  update public.listings l set
    rating_avg = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.listing_id = lid and not r.hidden), 0),
    rating_count = (select count(*) from public.reviews r where r.listing_id = lid and not r.hidden)
  where l.id = lid;
  return null;
end $$;
-- recompute once so hidden rows are excluded
update public.listings l set
  rating_avg = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.listing_id = l.id and not r.hidden), 0),
  rating_count = (select count(*) from public.reviews r where r.listing_id = l.id and not r.hidden);

-- public list for one listing, with the reviewer first name only
create or replace function public.listing_reviews(p_listing uuid) returns table(id uuid, rating int, body text, created_at timestamptz, reviewer text, partner_reply text)
language sql stable security definer set search_path = public as $$
  select r.id, r.rating, r.body, r.created_at, coalesce(nullif(split_part(trim(pr.full_name), ' ', 1), ''), 'Guest'), r.partner_reply
  from public.reviews r left join public.profiles pr on pr.id = r.tourist_id
  where r.listing_id = p_listing and not r.hidden order by r.created_at desc limit 50 $$;
grant execute on function public.listing_reviews(uuid) to anon, authenticated;

-- all reviews for one provider, across every listing
create or replace function public.partner_reviews(p_partner uuid) returns table(id uuid, rating int, body text, created_at timestamptz, reviewer text, listing_title text, listing_id uuid, partner_reply text)
language sql stable security definer set search_path = public as $$
  select r.id, r.rating, r.body, r.created_at, coalesce(nullif(split_part(trim(pr.full_name), ' ', 1), ''), 'Guest'), l.title, l.id, r.partner_reply
  from public.reviews r join public.listings l on l.id = r.listing_id left join public.profiles pr on pr.id = r.tourist_id
  where l.partner_id = p_partner and not r.hidden order by r.created_at desc limit 100 $$;
grant execute on function public.partner_reviews(uuid) to anon, authenticated;

create or replace function public.partner_rating(p_partner uuid) returns table(avg numeric, cnt int)
language sql stable security definer set search_path = public as $$
  select coalesce(round(avg(r.rating)::numeric, 2), 0), count(*)::int from public.reviews r join public.listings l on l.id = r.listing_id
  where l.partner_id = p_partner and not r.hidden $$;
grant execute on function public.partner_rating(uuid) to anon, authenticated;

-- partner answers a review about their own listing
create or replace function public.reply_review(p_review uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.reviews r join public.listings l on l.id = r.listing_id join public.partners p on p.id = l.partner_id where r.id = p_review and p.user_id = auth.uid()) then
    raise exception 'Not your review'; end if;
  update public.reviews set partner_reply = nullif(left(trim(p_text), 800), ''), replied_at = now() where id = p_review;
end $$;
revoke all on function public.reply_review(uuid, text) from public, anon;
grant execute on function public.reply_review(uuid, text) to authenticated;

-- admin moderation
create or replace function public.admin_moderate_review(p_review uuid, p_hide boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.reviews set hidden = p_hide, hidden_reason = case when p_hide then p_reason else null end where id = p_review;
  insert into public.admin_audit(actor, tbl, row_id, change) values (auth.uid(), 'reviews', p_review::text, case when p_hide then 'hidden' else 'restored' end);
end $$;
revoke all on function public.admin_moderate_review(uuid, boolean, text) from public, anon;
grant execute on function public.admin_moderate_review(uuid, boolean, text) to authenticated;

create or replace function public.admin_reviews() returns table(id uuid, rating int, body text, created_at timestamptz, hidden boolean, hidden_reason text, reviewer text, listing_title text, partner_name text)
language sql stable security definer set search_path = public as $$
  select r.id, r.rating, r.body, r.created_at, r.hidden, r.hidden_reason, coalesce(pr.full_name, 'Guest'), l.title, p.business_name
  from public.reviews r join public.listings l on l.id = r.listing_id join public.partners p on p.id = l.partner_id left join public.profiles pr on pr.id = r.tourist_id
  where public.is_admin() order by r.created_at desc limit 200 $$;
revoke all on function public.admin_reviews() from public, anon;
grant execute on function public.admin_reviews() to authenticated;

-- notify the partner of a new review
create or replace function public.notify_new_review() returns trigger language plpgsql security definer set search_path = public as $$
declare uid uuid; t text;
begin
  select p.user_id, l.title into uid, t from public.listings l join public.partners p on p.id = l.partner_id where l.id = new.listing_id;
  if uid is not null then insert into public.notifications(user_id, title, body, link) values (uid, 'New review: ' || new.rating || ' of 5', t, 'partner-dashboard.html'); end if;
  return null;
end $$;
drop trigger if exists reviews_notify on public.reviews;
create trigger reviews_notify after insert on public.reviews for each row execute function public.notify_new_review();

-- ===== withdrawals =====
insert into public.platform_settings(key, value) values ('payouts', '{"min_withdrawal": 20}') on conflict (key) do nothing;

create table if not exists public.withdrawals(
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  amount_usd numeric(10,2) not null check (amount_usd > 0),
  method text not null check (method in ('vodafone_cash','instapay','bank')),
  account_name text not null,
  account_number text not null,
  bank_name text,
  status text not null default 'requested' check (status in ('requested','approved','paid','rejected')),
  note text,
  created_at timestamptz default now(),
  processed_at timestamptz
);
create index if not exists withdrawals_user_idx on public.withdrawals(user_id, created_at desc);
alter table public.withdrawals enable row level security;
drop policy if exists wd_read on public.withdrawals;
create policy wd_read on public.withdrawals for select using (auth.uid() = user_id or public.is_admin());
-- no direct insert or update from the browser: only the functions below

create or replace function public.my_balance() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pid uuid; avail numeric; pend numeric; wd numeric; paid numeric; mn numeric;
begin
  select id into pid from public.partners where user_id = auth.uid();
  if pid is null then return jsonb_build_object('available',0,'pending',0,'withdrawn',0,'requested',0,'min',20); end if;
  select coalesce(sum(b.total_usd - coalesce(b.platform_fee_usd,0)) filter (where b.status = 'done'),0),
         coalesce(sum(b.total_usd - coalesce(b.platform_fee_usd,0)) filter (where b.status = 'confirmed'),0)
    into avail, pend
  from public.bookings b join public.listings l on l.id = b.listing_id left join public.orders o on o.id = b.order_id
  where l.partner_id = pid and o.status = 'paid';
  select coalesce(sum(amount_usd) filter (where status in ('requested','approved')),0), coalesce(sum(amount_usd) filter (where status = 'paid'),0)
    into wd, paid from public.withdrawals where partner_id = pid;
  mn := coalesce((select (value->>'min_withdrawal')::numeric from public.platform_settings where key = 'payouts'), 20);
  return jsonb_build_object('available', greatest(avail - wd - paid, 0), 'pending', pend, 'withdrawn', paid, 'requested', wd, 'min', mn);
end $$;
revoke all on function public.my_balance() from public, anon;
grant execute on function public.my_balance() to authenticated;

create or replace function public.request_withdrawal(p_amount numeric, p_method text, p_name text, p_number text, p_bank text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; bal jsonb; mn numeric; wid uuid; num text;
begin
  select id into pid from public.partners where user_id = auth.uid() and status = 'approved';
  if pid is null then raise exception 'Only approved partners can withdraw'; end if;
  if p_method not in ('vodafone_cash','instapay','bank') then raise exception 'Choose Vodafone Cash, InstaPay or bank account'; end if;
  if coalesce(trim(p_name),'') = '' or coalesce(trim(p_number),'') = '' then raise exception 'Enter the account name and number'; end if;
  num := regexp_replace(trim(p_number), '[\s-]', '', 'g');
  if p_method = 'vodafone_cash' and num !~ '^(\+?20|0)?1[0-9]{9}$' then raise exception 'Enter a valid Egyptian mobile number'; end if;
  if p_method = 'bank' and coalesce(trim(p_bank),'') = '' then raise exception 'Enter the bank name'; end if;
  if length(num) < 6 then raise exception 'Account number is too short'; end if;
  bal := public.my_balance();
  mn := (bal->>'min')::numeric;
  if p_amount is null or p_amount < mn then raise exception 'The minimum withdrawal is $%', mn; end if;
  if p_amount > (bal->>'available')::numeric then raise exception 'Amount is above your available balance'; end if;
  if exists (select 1 from public.withdrawals where partner_id = pid and status in ('requested','approved')) then raise exception 'You already have a withdrawal in progress'; end if;
  insert into public.withdrawals(partner_id, user_id, amount_usd, method, account_name, account_number, bank_name)
    values (pid, auth.uid(), round(p_amount,2), p_method, left(trim(p_name),120), left(num,64), nullif(left(trim(coalesce(p_bank,'')),120),'')) returning id into wid;
  insert into public.notifications(user_id, title, body, link) values (auth.uid(), 'Withdrawal requested', '$' || round(p_amount,2) || ' is waiting for review.', 'partner-dashboard.html');
  insert into public.notifications(user_id, title, body, link)
    select u.id, 'Withdrawal request', '$' || round(p_amount,2) || ' via ' || p_method, 'admin/index.html' from public.profiles pf join auth.users u on u.id = pf.id where pf.role = 'admin';
  return wid;
end $$;
revoke all on function public.request_withdrawal(numeric, text, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(numeric, text, text, text, text) to authenticated;

create or replace function public.admin_process_withdrawal(p_id uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare w public.withdrawals%rowtype; ns text; ttl text;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into w from public.withdrawals where id = p_id;
  if not found then raise exception 'Not found'; end if;
  if p_action = 'approve' and w.status = 'requested' then ns := 'approved'; ttl := 'Withdrawal approved';
  elsif p_action = 'paid' and w.status in ('requested','approved') then ns := 'paid'; ttl := 'Withdrawal paid';
  elsif p_action = 'reject' and w.status in ('requested','approved') then
    if coalesce(trim(p_note),'') = '' then raise exception 'Add a reason'; end if;
    ns := 'rejected'; ttl := 'Withdrawal not approved';
  else raise exception 'This request cannot be changed that way'; end if;
  update public.withdrawals set status = ns, note = coalesce(p_note, note), processed_at = now() where id = p_id;
  insert into public.notifications(user_id, title, body, link) values (w.user_id, ttl, coalesce(p_note, '$' || w.amount_usd), 'partner-dashboard.html');
  insert into public.admin_audit(actor, tbl, row_id, change) values (auth.uid(), 'withdrawals', p_id::text, ns);
end $$;
revoke all on function public.admin_process_withdrawal(uuid, text, text) from public, anon;
grant execute on function public.admin_process_withdrawal(uuid, text, text) to authenticated;

create or replace function public.admin_withdrawals() returns table(id uuid, created_at timestamptz, partner_name text, amount_usd numeric, method text, account_name text, account_number text, bank_name text, status text, note text)
language sql stable security definer set search_path = public as $$
  select w.id, w.created_at, p.business_name, w.amount_usd, w.method, w.account_name, w.account_number, w.bank_name, w.status, w.note
  from public.withdrawals w join public.partners p on p.id = w.partner_id where public.is_admin() order by w.created_at desc limit 200 $$;
revoke all on function public.admin_withdrawals() from public, anon;
grant execute on function public.admin_withdrawals() to authenticated;

create or replace function public.admin_set_min_withdrawal(p_min numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_min is null or p_min < 1 then raise exception 'Minimum must be at least 1'; end if;
  insert into public.platform_settings(key, value) values ('payouts', jsonb_build_object('min_withdrawal', p_min))
    on conflict (key) do update set value = jsonb_build_object('min_withdrawal', p_min), updated_at = now();
end $$;
revoke all on function public.admin_set_min_withdrawal(numeric) from public, anon;
grant execute on function public.admin_set_min_withdrawal(numeric) to authenticated;
