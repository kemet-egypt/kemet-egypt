-- 012: partner onboarding wizard. Identity data lives only on partners (owner + admin can read, never public).
alter table public.partners add column if not exists phone2 text;
alter table public.partners add column if not exists id_name text;
alter table public.partners add column if not exists national_id text;
alter table public.partners add column if not exists address jsonb default '{}';
alter table public.partners add column if not exists wizard_step int default 0;
alter table public.partners add column if not exists verified_at timestamptz;

alter table public.partners drop constraint if exists partners_status_check;
alter table public.partners add constraint partners_status_check
  check (status in ('draft','under_review','approved','rejected','changes_requested'));

drop policy if exists "own partner update" on public.partners;
create policy "own partner update" on public.partners for update
  using (auth.uid() = user_id and status in ('draft','under_review','rejected','changes_requested'))
  with check (auth.uid() = user_id);
drop policy if exists "own partner insert" on public.partners;
create policy "own partner insert" on public.partners for insert
  with check (auth.uid() = user_id and status in ('draft','under_review'));

-- owner may save progress without losing the admin's note; the note clears only on resubmit
create or replace function public.guard_partner_status() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then
    if new.status is distinct from old.status then
      new.reviewed_at := now();
      if new.status = 'approved' then new.verified_at := now(); end if;
    end if;
    return new;
  end if;
  if new.user_id is distinct from old.user_id then raise exception 'user_id cannot be changed'; end if;
  new.verified_at := old.verified_at;
  if new.status = old.status and old.status in ('draft','changes_requested','rejected','under_review') then
    new.reviewed_at := old.reviewed_at; new.review_note := old.review_note; return new;
  end if;
  if new.status not in ('draft','under_review') then new.status := 'under_review'; end if;
  if new.status = 'under_review' then new.submitted_at := now(); new.reviewed_at := null; new.review_note := null; end if;
  return new;
end $$;

-- required identity data at submit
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
    if new.status = 'under_review' and (coalesce(new.id_name,'') = '' or coalesce(new.national_id,'') = '' or coalesce(new.phone,'') = ''
       or coalesce(new.address->>'governorate','') = '' or coalesce(new.address->>'city','') = '') then
      raise exception 'Missing required personal details';
    end if;
  end if;
  return new;
end $$;

-- notifications (bell + email through the existing pipeline)
create or replace function public.notify_partner_status() returns trigger language plpgsql security definer set search_path = public as $$
declare a record; nm text;
begin
  if new.status is not distinct from old.status then return null; end if;
  if new.status = 'under_review' then
    insert into public.notifications(user_id, title, body, link) values (new.user_id, 'Your partner application was sent',
      'Thank you. Your data and documents were sent to the Kemet team and will be reviewed. We will tell you here and by email as soon as there is a decision.', 'partner-dashboard.html');
    select coalesce(full_name, email, 'A partner') into nm from public.profiles where id = new.user_id;
    for a in select p.id from public.profiles p join auth.users u on u.id = p.id where p.role = 'admin' loop
      insert into public.notifications(user_id, title, body, link) values (a.id, 'Partner application to review', nm || ' (' || coalesce(new.category,'') || ')', '/admin/#pt');
    end loop;
  elsif new.status = 'approved' then
    insert into public.notifications(user_id, title, body, link) values (new.user_id, 'You are approved and verified',
      'Congratulations. Your partner account is verified and now shows a blue verified badge. You can publish your listings.', 'partner-dashboard.html');
  elsif new.status = 'changes_requested' then
    insert into public.notifications(user_id, title, body, link) values (new.user_id, 'Changes needed on your application',
      coalesce(nullif(new.review_note,''), 'Please open your application and update the requested items.'), 'partner-dashboard.html');
  elsif new.status = 'rejected' then
    insert into public.notifications(user_id, title, body, link) values (new.user_id, 'Your application was not approved',
      coalesce(nullif(new.review_note,''), 'Please contact Support for details.'), 'partner-dashboard.html');
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists partner_status_notify on public.partners;
create trigger partner_status_notify after update on public.partners for each row execute function public.notify_partner_status();

-- ID document and licence photos: private bucket, 8 MB, images and PDF
update storage.buckets set public = false, file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'] where id = 'verification-docs';
