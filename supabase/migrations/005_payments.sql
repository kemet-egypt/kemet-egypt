-- Card payments (Paymob). Attempts are written only by the server (service role).
create table if not exists public.payment_attempts(
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  tourist_id uuid not null,
  provider text not null default 'paymob',
  amount_cents bigint not null,
  currency text not null,
  status text not null default 'created' check (status in ('created','paid','failed')),
  provider_txn_id text unique,
  created_at timestamptz default now()
);
alter table public.payment_attempts enable row level security;
drop policy if exists pa_read on public.payment_attempts;
create policy pa_read on public.payment_attempts for select using (auth.uid() = tourist_id or public.is_admin());

-- Called only by the payment webhook (service role). Idempotent on the provider transaction id.
create or replace function public.record_card_payment(p_attempt uuid, p_txn text, p_success boolean) returns text
language plpgsql security definer set search_path = public as $$
declare a public.payment_attempts%rowtype; o public.orders%rowtype; n int;
begin
  select * into a from public.payment_attempts where id = p_attempt for update;
  if not found then return 'unknown_attempt'; end if;
  if a.provider_txn_id is not null and a.provider_txn_id = p_txn and a.status = 'paid' then return 'duplicate'; end if;
  select * into o from public.orders where id = a.order_id for update;
  if p_success then
    update public.payment_attempts set status = 'paid', provider_txn_id = p_txn where id = a.id;
    if o.status = 'awaiting_payment' then
      update public.orders set status = 'paid', payment_provider = 'paymob', payment_ref = p_txn where id = o.id;
      insert into public.notifications(user_id, title, body, link) values (o.tourist_id, 'Payment received for ' || o.invoice_no, null, 'account.html');
      return 'paid';
    end if;
    return 'order_not_awaiting';
  else
    update public.payment_attempts set status = 'failed' where id = a.id and status = 'created';
    return 'failed';
  end if;
end $$;
revoke all on function public.record_card_payment(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.record_card_payment(uuid, text, boolean) to service_role;
