-- Contact messages now go through the contact-submit edge function (Turnstile check). Direct anonymous inserts are closed.
drop policy if exists cm_insert on public.contact_messages;
