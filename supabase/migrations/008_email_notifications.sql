-- (the key below is the public anon key, already in config.js)
create extension if not exists pg_net;
-- Email copy of every in-app notification, sent by the notify-email edge function (Brevo free plan).
alter table public.notifications add column if not exists emailed_at timestamptz;
create or replace function public.email_notification() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://rgkywoyykgfdgqlagums.supabase.co/functions/v1/notify-email',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJna3l3b3l5a2dmZGdxbGFndW1zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MjQ3MDYsImV4cCI6MjExMTQwMDcwNn0.I8JaR8CELXrtTGXj1gyNGOxNc9msYWFjS6XTtQm4JO0'),
    body := jsonb_build_object('id', new.id));
  return new;
exception when others then return new;  -- never block the notification itself
end $$;
drop trigger if exists trg_email_notification on public.notifications;
create trigger trg_email_notification after insert on public.notifications for each row execute function public.email_notification();
