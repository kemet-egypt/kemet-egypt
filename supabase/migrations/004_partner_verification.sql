alter table public.partners add column if not exists photo_path text;
create or replace view public.public_partners as
  select id, business_name, city, category, photo_path, true as verified
  from public.partners where status = 'approved';
grant select on public.public_partners to anon, authenticated;
create or replace function public.partners_require_docs() returns trigger language plpgsql as $$
declare k text; need text[];
begin
  if new.status in ('under_review','approved') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    need := array['photo','id_front','id_back'];
    if new.category = 'driver' then need := need || array['license_front','license_back']; end if;
    foreach k in array need loop
      if coalesce(jsonb_array_length(case when jsonb_typeof(new.documents->k) = 'array' then new.documents->k else '[]'::jsonb end), 0) = 0 then
        raise exception 'Missing required document: %', k;
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists partners_zz_require_docs on public.partners;
create trigger partners_zz_require_docs before insert or update on public.partners
  for each row execute function public.partners_require_docs();
