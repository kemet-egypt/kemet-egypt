-- 018: richer booking chat: photos, voice notes, location, presence, peer profile
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists show_presence boolean not null default true;

alter table public.messages add column if not exists kind text not null default 'text';
alter table public.messages add column if not exists attach_path text;
alter table public.messages add column if not exists attach_name text;
alter table public.messages add column if not exists attach_type text;
alter table public.messages add column if not exists duration_s int;
alter table public.messages add column if not exists lat double precision;
alter table public.messages add column if not exists lon double precision;
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text','image','voice','location'));
alter table public.messages drop constraint if exists messages_body_len;
alter table public.messages add constraint messages_body_len check (length(body) <= 2000 and (kind <> 'text' or length(body) >= 1));
alter table public.messages drop constraint if exists messages_rich_ok;
alter table public.messages add constraint messages_rich_ok check (
  (kind in ('image','voice') and attach_path is not null) or (kind = 'location' and lat between -90 and 90 and lon between -180 and 180) or kind = 'text');

-- private bucket for chat files. Folder = booking id.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files','chat-files',false,5242880,array['image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/x-m4a','audio/aac'])
on conflict (id) do update set file_size_limit=5242880, allowed_mime_types=array['image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/x-m4a','audio/aac'];
drop policy if exists "chat files insert" on storage.objects;
create policy "chat files insert" on storage.objects for insert to authenticated
  with check (bucket_id='chat-files' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and public.can_chat(((storage.foldername(name))[1])::uuid));
drop policy if exists "chat files read" on storage.objects;
create policy "chat files read" on storage.objects for select to authenticated
  using (bucket_id='chat-files' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and public.can_chat(((storage.foldername(name))[1])::uuid));

-- a partner may read the avatar of a tourist who has a booking with them (needed for the chat header)
drop policy if exists "avatars chat peer read" on storage.objects;
create policy "avatars chat peer read" on storage.objects for select to authenticated
  using (bucket_id='avatars' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and exists (
    select 1 from public.bookings bk join public.listings l on l.id=bk.listing_id join public.partners p on p.id=l.partner_id
    where bk.tourist_id = ((storage.foldername(name))[1])::uuid and p.user_id = auth.uid()));

-- heartbeat (at most one write per 30 s)
create or replace function public.touch_seen() returns void language sql security definer set search_path=public as $$
  update public.profiles set last_seen_at = now() where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '30 seconds');
$$;
revoke all on function public.touch_seen() from public, anon;
grant execute on function public.touch_seen() to authenticated;

create or replace function public.set_show_presence(v boolean) returns void language sql security definer set search_path=public as $$
  update public.profiles set show_presence = v where id = auth.uid();
$$;
revoke all on function public.set_show_presence(boolean) from public, anon;
grant execute on function public.set_show_presence(boolean) to authenticated;

-- the other side of a booking chat: name, photo, role, last seen (null when they hide it)
create or replace function public.chat_peer(b uuid) returns table(peer_id uuid, name text, avatar text, bucket text, role text, last_seen timestamptz, online boolean)
language plpgsql stable security definer set search_path=public as $$
declare bk record; pu uuid; pn text; pa text; pb text; pr text; ls timestamptz; sp boolean;
begin
  if not public.can_chat(b) then return; end if;
  select bo.tourist_id, p.user_id as puid, p.business_name, p.photo_path into bk
    from public.bookings bo left join public.listings l on l.id=bo.listing_id left join public.partners p on p.id=l.partner_id where bo.id=b;
  if auth.uid() = bk.tourist_id then
    pu := bk.puid; pn := bk.business_name; pa := bk.photo_path; pb := 'listing-photos'; pr := 'partner';
  else
    pu := bk.tourist_id; select coalesce(full_name,'Guest'), avatar_path into pn, pa from public.profiles where id = pu; pb := 'avatars'; pr := 'tourist';
  end if;
  select last_seen_at, show_presence into ls, sp from public.profiles where id = pu;
  if sp is false then ls := null; end if;
  return query select pu, pn, pa, pb, pr, ls, (ls is not null and ls > now() - interval '90 seconds');
end $$;
revoke all on function public.chat_peer(uuid) from public, anon;
grant execute on function public.chat_peer(uuid) to authenticated;
