// Emails an in-app notification to the user through Brevo (free plan).
// Called by a database trigger after a row is inserted into public.notifications: POST { id }.
// Safe by design: it only reads the notification from the database, sends it once (emailed_at), and never takes text from the request.
// Secrets: BREVO_API_KEY, BREVO_SENDER (a sender verified in Brevo), SITE_URL (optional).
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });
const env = (k: string) => Deno.env.get(k) || "";
const SB = env("SUPABASE_URL"), SRV = env("SUPABASE_SERVICE_ROLE_KEY");
const SITE = env("SITE_URL") || "https://kemet-egypt.onrender.com";
const H = { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json" };
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return J({});
  if (req.method !== "POST") return J({ error: "method" }, 405);
  let id = "";
  try { id = String((await req.json()).id || ""); } catch { return J({ error: "bad body" }, 400); }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return J({ error: "bad id" }, 400);
  const key = env("BREVO_API_KEY"), sender = env("BREVO_SENDER");
  if (!key || !sender) return J({ skipped: "email not configured" });
  const r = await fetch(`${SB}/rest/v1/notifications?id=eq.${id}&select=id,user_id,title,body,link,emailed_at`, { headers: H });
  const n = (await r.json())?.[0];
  if (!n || n.emailed_at) return J({ skipped: "none or already sent" });
  const u = await (await fetch(`${SB}/auth/v1/admin/users/${n.user_id}`, { headers: H })).json();
  const to = u?.email as string;
  if (!to || /@example\.(com|org)$/i.test(to)) {
    await fetch(`${SB}/rest/v1/notifications?id=eq.${id}`, { method: "PATCH", headers: H, body: JSON.stringify({ emailed_at: new Date().toISOString() }) });
    return J({ skipped: "no deliverable address" });
  }
  // claim first so a retry cannot send twice
  await fetch(`${SB}/rest/v1/notifications?id=eq.${id}`, { method: "PATCH", headers: H, body: JSON.stringify({ emailed_at: new Date().toISOString() }) });
  const link = n.link ? (String(n.link).startsWith("http") ? n.link : `${SITE}/${String(n.link).replace(/^\//, "")}`) : `${SITE}/app.html`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#101a2b"><h2 style="margin:0 0 8px">${esc(n.title)}</h2><p style="line-height:1.5">${esc(n.body || "")}</p><p><a href="${esc(link)}" style="background:#c9a24b;color:#101a2b;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Open Kemet</a></p><p style="color:#777;font-size:12px">You get this because you have a Kemet account. Kemet Egypt.</p></div>`;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "Kemet", email: sender }, to: [{ email: to }], subject: n.title, htmlContent: html }),
  });
  if (!res.ok) {
    await fetch(`${SB}/rest/v1/notifications?id=eq.${id}`, { method: "PATCH", headers: H, body: JSON.stringify({ emailed_at: null }) });
    return J({ error: "send failed", status: res.status }, 502);
  }
  return J({ sent: true });
});
