// Contact form endpoint with a Cloudflare Turnstile check.
// POST { name, email, message, token } -> verifies the token with Cloudflare, then stores the message.
// Secrets: TURNSTILE_SECRET. The table no longer accepts direct anonymous inserts (migration 009).
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });
const env = (k: string) => Deno.env.get(k) || "";
const SB = env("SUPABASE_URL"), SRV = env("SUPABASE_SERVICE_ROLE_KEY");
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return J({});
  if (req.method !== "POST") return J({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return J({ error: "bad body" }, 400); }
  const name = String(b.name || "").trim(), email = String(b.email || "").trim(), message = String(b.message || "").trim(), token = String(b.token || "");
  if (!name || name.length > 120 || email.length < 3 || email.length > 200 || !message || message.length > 3000) return J({ error: "invalid" }, 400);
  const secret = env("TURNSTILE_SECRET");
  if (secret) {
    if (!token) return J({ error: "captcha" }, 400);
    const v = await (await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ secret, response: token }) })).json();
    if (!v.success) return J({ error: "captcha" }, 400);
  }
  const r = await fetch(SB + "/rest/v1/contact_messages", { method: "POST", headers: { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ name, email, message }) });
  return r.ok ? J({ ok: true }) : J({ error: "store" }, 500);
});
