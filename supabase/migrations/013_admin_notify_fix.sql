-- 013: admin notifications skipped every admin when one admin profile had no auth user (foreign key error swallowed by the handler). Only real accounts are notified now.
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
    for a in select p.id from public.profiles p join auth.users u on u.id = p.id where p.role = 'admin' loop
      ttl := 'New support message';
      if not exists (select 1 from public.notifications where user_id = a.id and read = false and title = ttl and body = nm || ': ' || t.subject and created_at > now() - interval '30 minutes') then
        insert into public.notifications(user_id, title, body, link) values (a.id, ttl, nm || ': ' || t.subject, '/admin/#sp');
      end if;
    end loop;
  end if;
  return null;
exception when others then return null;
end $$;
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
