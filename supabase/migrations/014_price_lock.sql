-- 014: partners set their own prices by default. The admin can lock prices globally, per partner or per listing.
alter table public.partners add column if not exists price_locked boolean not null default false;
alter table public.listings add column if not exists price_locked boolean not null default false;

create or replace function public.price_lock_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare glob boolean; plock boolean;
begin
  if public.is_admin() then return new; end if;
  glob := coalesce((select (value->>'lock_all')::boolean from public.platform_settings where key = 'pricing'), false);
  plock := exists(select 1 from public.partners p where p.id = new.partner_id and p.price_locked);
  if tg_op = 'INSERT' then
    new.price_locked := false;
    if glob or plock then new.price_usd := null; new.active := false; end if;
  else
    new.price_locked := old.price_locked;
    if (glob or plock or old.price_locked) and (new.price_usd is distinct from old.price_usd or new.price_unit is distinct from old.price_unit) then
      raise exception 'Prices are set by Kemet for this listing';
    end if;
  end if;
  if new.active and (new.price_usd is null or new.price_usd <= 0) then
    raise exception 'Add a price before publishing this listing';
  end if;
  return new;
end $$;
drop trigger if exists listings_price_lock on public.listings;
create trigger listings_price_lock before insert or update on public.listings for each row execute function public.price_lock_guard();

create or replace function public.my_price_lock() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'global', coalesce((select (value->>'lock_all')::boolean from public.platform_settings where key = 'pricing'), false),
    'partner', coalesce((select price_locked from public.partners where user_id = auth.uid()), false));
$$;
grant execute on function public.my_price_lock() to authenticated;
