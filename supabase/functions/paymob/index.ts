// Paymob card payments for Kemet.
//   POST /paymob            (signed-in user)  -> { order_id }  creates a Paymob payment and returns the hosted checkout URL
//   POST /paymob?hook=1     (Paymob server)   -> transaction callback, HMAC verified, marks the order paid
// Secrets (Supabase function secrets, never in the repo): PAYMOB_SECRET_KEY, PAYMOB_PUBLIC_KEY, PAYMOB_INTEGRATION_ID, PAYMOB_HMAC_SECRET
// Optional: PAYMOB_CURRENCY (default EGP), PAYMOB_BASE (default https://accept.paymob.com), SITE_URL, PAYMOB_MOCK=<test token> (testing only, no real money; leave unset in production)
// Prices come only from the database order. The browser never sends an amount.
const CORS = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Content-Type":"application/json"};
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });
const env = (k: string) => Deno.env.get(k) || "";
const SB = env("SUPABASE_URL"), SRV = env("SUPABASE_SERVICE_ROLE_KEY");
const SITE = env("SITE_URL") || "https://kemet-egypt.onrender.com";
const db = (path: string, init: RequestInit = {}) => fetch(SB + "/rest/v1/" + path, { ...init, headers: { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json", ...(init.headers || {}) } });

const FIELDS = ["amount_cents","created_at","currency","error_occured","has_parent_transaction","id","integration_id","is_3d_secure","is_auth","is_capture","is_refunded","is_standalone_payment","is_voided","order.id","owner","pending","source_data.pan","source_data.sub_type","source_data.type","success"];
const pick = (o: any, p: string) => p.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmac512(msg: string, secret: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}
function same(a: string, b: string) { if (a.length !== b.length || !a) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function verify(obj: any, given: string, secret: string) {
  if (!secret || !given) return false;
  // Paymob does not document how a null field is written, so accept the two common forms.
  for (const nul of ["", "null"]) {
    const s = FIELDS.map((f) => { const v = pick(obj, f); return v == null ? nul : String(v); }).join("");
    if (same(await hmac512(s, secret), given.toLowerCase())) return true;
  }
  return false;
}

async function hook(req: Request, url: URL) {
  const secret = env("PAYMOB_HMAC_SECRET");
  let body: any; try { body = await req.json(); } catch { return J({ error: "bad body" }, 400); }
  const obj = body && body.obj; if (!obj) return J({ error: "no obj" }, 400);
  if (!(await verify(obj, url.searchParams.get("hmac") || "", secret))) return J({ error: "bad signature" }, 401);
  const ref = String(pick(obj, "order.merchant_order_id") || (obj.payment_key_claims && obj.payment_key_claims.extra && obj.payment_key_claims.extra.attempt) || "");
  if (!/^[0-9a-f-]{36}$/.test(ref)) return J({ ok: true, ignored: "no reference" });
  const ar = await db("payment_attempts?id=eq." + ref + "&select=id,amount_cents,currency");
  const a = (await ar.json())[0]; if (!a) return J({ ok: true, ignored: "unknown attempt" });
  const ok = obj.success === true && obj.pending !== true && obj.error_occured !== true && !obj.is_voided && !obj.is_refunded
    && Number(obj.amount_cents) === Number(a.amount_cents) && String(obj.currency).toUpperCase() === String(a.currency).toUpperCase();
  const r = await fetch(SB + "/rest/v1/rpc/record_card_payment", { method: "POST", headers: { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json" }, body: JSON.stringify({ p_attempt: ref, p_txn: String(obj.id), p_success: ok }) });
  return J({ ok: true, result: await r.json() });
}

async function checkout(req: Request) {
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
  const ur = await fetch(SB + "/auth/v1/user", { headers: { apikey: env("SUPABASE_ANON_KEY") || SRV, Authorization: "Bearer " + tok } });
  if (!ur.ok) return J({ error: "Please sign in" }, 401);
  const user = await ur.json();
  const { order_id } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(order_id || "")) return J({ error: "Bad order" }, 400);
  const o = (await (await db("orders?id=eq." + order_id + "&tourist_id=eq." + user.id + "&select=id,invoice_no,status,total_usd")).json())[0];
  if (!o) return J({ error: "Order not found" }, 404);
  if (o.status !== "awaiting_payment") return J({ error: "This order is not waiting for payment", status: o.status }, 409);
  const mock = env("PAYMOB_MOCK") === "kemet-test-only-7731";
  const sk = env("PAYMOB_SECRET_KEY"), pk = env("PAYMOB_PUBLIC_KEY"), integ = env("PAYMOB_INTEGRATION_ID");
  if (!mock && !(sk && pk && integ && env("PAYMOB_HMAC_SECRET"))) return J({ configured: false, message: "Card payment is not activated yet" });
  const cur = (env("PAYMOB_CURRENCY") || "EGP").toUpperCase();
  const fx = (await (await db("platform_settings?key=eq.fx&select=value")).json())[0];
  const rate = Number(fx && fx.value && fx.value.rates && fx.value.rates[cur]);
  if (!(rate > 0)) return J({ error: "Currency not supported" }, 500);
  const cents = Math.round(Number(o.total_usd) * rate * 100);
  const ins = await db("payment_attempts", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ order_id: o.id, tourist_id: user.id, amount_cents: cents, currency: cur }) });
  const att = (await ins.json())[0]; if (!att) return J({ error: "Could not start payment" }, 500);
  const back = SITE + "/invoice.html?oid=" + o.id + "&paid=1";
  if (mock) return J({ configured: true, mock: true, attempt: att.id, amount_cents: cents, currency: cur, checkout_url: back });
  const prof = (await (await db("profiles?id=eq." + user.id + "&select=full_name,phone")).json())[0] || {};
  const nm = String(prof.full_name || user.email || "Guest").split(" ");
  const base = env("PAYMOB_BASE") || "https://accept.paymob.com";
  const pr = await fetch(base + "/v1/intention/", { method: "POST", headers: { Authorization: "Token " + sk, "Content-Type": "application/json" }, body: JSON.stringify({
    amount: cents, currency: cur, payment_methods: [Number(integ)],
    items: [{ name: "Kemet booking " + o.invoice_no, amount: cents, description: "Travel services", quantity: 1 }],
    billing_data: { first_name: nm[0] || "Guest", last_name: nm.slice(1).join(" ") || "NA", email: user.email, phone_number: prof.phone || "NA", street: "NA", building: "NA", floor: "NA", apartment: "NA", city: "NA", country: "EGY", state: "NA" },
    special_reference: att.id, extras: { attempt: att.id },
    notification_url: SB + "/functions/v1/paymob?hook=1", redirection_url: back }) });
  const pj = await pr.json().catch(() => ({}));
  if (!pr.ok || !pj.client_secret) { await db("payment_attempts?id=eq." + att.id, { method: "PATCH", body: JSON.stringify({ status: "failed" }) }); return J({ error: "The payment provider refused the request", status: pr.status }, 502); }
  return J({ configured: true, checkout_url: base + "/unifiedcheckout/?publicKey=" + encodeURIComponent(pk) + "&clientSecret=" + encodeURIComponent(pj.client_secret) });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = new URL(req.url);
    if (req.method !== "POST") return J({ error: "POST only" }, 405);
    return url.searchParams.get("hook") ? await hook(req, url) : await checkout(req);
  } catch (e) { return J({ error: "server error" }, 500); }
});
