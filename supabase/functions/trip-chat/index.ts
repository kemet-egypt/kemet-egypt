// Kemet trip planner chat. Reads live listings and prices from the database on every request.
// Booking: the model may only call create_booking; prices always come from the database function checkout_trip,
// which runs as the signed-in user. GROQ_API_KEY is a function secret.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const CORS = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Content-Type":"application/json"};
const CHAT_MODEL = "openai/gpt-oss-120b";
const VISION_MODEL = "qwen/qwen3.8-27b";
const CONFIRM = /(book|confirm|yes|yeah|yep|ok|okay|go ahead|do it|sure|احجز|أكد|اكد|تمام|نعم|ايوه|أيوه|موافق|يلا)/i;
const groq = (body: any) => fetch("https://api.groq.com/openai/v1/chat/completions",
  { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + Deno.env.get("GROQ_API_KEY")! }, body: JSON.stringify(body) }).then((r) => r.json());
const TOOLS = [{ type: "function", function: { name: "create_booking",
  description: "Create the booking for the trip the user just confirmed. Call ONLY after you proposed the trip with prices and the user explicitly said to book it. Never state prices yourself after booking; the system returns the real total.",
  parameters: { type: "object", properties: { items: { type: "array", minItems: 1, maxItems: 12, items: { type: "object",
    properties: { listing_id: { type: "string", description: "id from the live catalog" }, date: { type: "string", description: "start date YYYY-MM-DD" },
      nights: { type: "integer", minimum: 1, maximum: 30, description: "nights, only for per_night items, else 1" }, guests: { type: "integer", minimum: 1, maximum: 20 } },
    required: ["listing_id", "date", "guests"] } } }, required: ["items"] } } }];
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { messages = [], lang = "en", image = "" } = await req.json();
    const auth = req.headers.get("Authorization") || "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: ud } = await sb.auth.getUser();
    const user = ud?.user || null;
    const { data: rows } = await sb.from("listings")
      .select("id,kind,title,city,price_usd,price_unit,rating_avg,attributes").eq("active", true).limit(80);
    const catalog = (rows || []).map((r: any) =>
      `${r.id} | ${r.kind} | ${r.title} | ${r.city} | $${r.price_usd} ${r.price_unit || ""} | rating ${r.rating_avg ?? "n/a"}${r.attributes?.sample ? " | sample" : ""}`).join("\n");
    const today = new Date().toISOString().slice(0, 10);
    const last = String(messages[messages.length - 1]?.text || "").slice(0, 800);
    const language = lang === "ar" ? "Arabic (Egyptian-friendly, clear)" : "the user's language";
    // ---- photo of a place: vision model identifies it, then we tie it to live Kemet services
    if (image && String(image).startsWith("data:image/") && image.length < 3_500_000) {
      const v = await groq({ model: VISION_MODEL, temperature: 0.2, max_tokens: 700, messages: [
        { role: "system", content: `You are a knowledgeable Egypt travel guide. The user sends a photo taken in Egypt. Identify the temple, monument, site or place if you can. If you are not sure, say so and give your best guess. Then give a short, interesting description (history, what to see, best time to visit, one tip). Answer in ${language}. No more than 150 words.` },
        { role: "user", content: [{ type: "text", text: last || (lang === "ar" ? "ما هذا المكان؟" : "What is this place?") }, { type: "image_url", image_url: { url: image } }] }] });
      let text = v?.choices?.[0]?.message?.content || (lang === "ar" ? "لم أستطع تحليل الصورة. جرّب صورة أوضح." : "I could not read that photo. Try a clearer one.");
      const hint = (rows || []).filter((r: any) => text.toLowerCase().includes(String(r.city || "~").toLowerCase()) && r.price_usd != null).slice(0, 3);
      if (hint.length) text += (lang === "ar" ? "\n\nخدمات قريبة على كيميت:\n" : "\n\nNearby on Kemet:\n") + hint.map((r: any) => `- [${r.title}](listing.html?id=${r.id}) - $${r.price_usd} ${r.price_unit || ""}`).join("\n");
      return new Response(JSON.stringify({ text }), { headers: CORS });
    }
    const sys = `You are Kemet's trip planning assistant for Egypt. Answer in ${language}. Today is ${today}. ` +
      `Use ONLY the live catalog below for prices and availability; never invent a price or a listing. Prices are in USD. ` +
      `When suggesting a service, give its title, city and price, and link it as [title](listing.html?id=<id>). Keep answers short. Use plain text, simple bullet lists and **bold** only: no tables, no HTML. ` +
      `TRIP PLANNING: if the user wants a trip suggestion, ask how many people, how many days and their preferences (budget, hotel, car, guide, activities) if not yet known. Then propose a day-by-day plan with the catalog items, each with its price, an estimated subtotal, and ask "Shall I book it?". Tell the user a 10% platform service fee is added at checkout, so the final total is higher than the subtotal; the exact total is shown after booking. ` +
      `BOOKING: only after the user clearly confirms (for example "book it"), call create_booking with the exact listing ids and dates from your proposal. ` +
      `${user ? "The user is signed in." : "The user is NOT signed in: tell them to sign in or sign up first, then ask again; do not call create_booking."} ` +
      `After the tool succeeds, do not quote order ids; say briefly that the booking was created and payment is the next step; the screen shows the real total and a Pay button.\nLIVE CATALOG:\n${catalog}`;
    const msgs: any[] = [{ role: "system", content: sys }].concat(messages.slice(-14).map((m: any) => ({ role: m.role === "bot" ? "assistant" : "user", content: String(m.text).slice(0, 1500) })));
    let booking: any = null;
    for (let round = 0; round < 3; round++) {
      const j = await groq({ model: CHAT_MODEL, messages: msgs, tools: TOOLS, temperature: 0.3, max_tokens: 1400, reasoning_effort: "low" });
      const m = j?.choices?.[0]?.message;
      if (!m) return new Response(JSON.stringify({ text: "Sorry, I could not answer that right now." }), { headers: CORS });
      if (!m.tool_calls?.length) return new Response(JSON.stringify({ text: m.content || "Sorry, I could not answer that right now.", booking }), { headers: CORS });
      msgs.push({ role: "assistant", content: m.content || "", tool_calls: m.tool_calls });
      for (const tc of m.tool_calls) {
        let out: any;
        try { out = await createBooking(sb, user, rows || [], JSON.parse(tc.function.arguments || "{}"), last); if (out.order_id) booking = out; }
        catch (e) { out = { error: String((e as any)?.message || e) }; }
        msgs.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(out) });
      }
    }
    return new Response(JSON.stringify({ text: "Sorry, I could not finish that.", booking }), { headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify({ text: "The assistant is unavailable right now." }), { status: 200, headers: CORS });
  }
});
async function createBooking(sb: any, user: any, rows: any[], args: any, lastUserText: string) {
  if (!user) return { error: "not_signed_in: ask the user to sign in first" };
  if (!CONFIRM.test(lastUserText)) return { error: "not_confirmed: ask the user to confirm explicitly first" };
  const items = Array.isArray(args.items) ? args.items.slice(0, 12) : [];
  if (!items.length) return { error: "no items" };
  const today = new Date().toISOString().slice(0, 10);
  const ids = new Set(rows.map((r: any) => r.id));
  for (const it of items) {
    if (!ids.has(it.listing_id)) return { error: "unknown listing id " + it.listing_id };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(it.date)) || it.date < today) return { error: "invalid or past date for " + it.listing_id };
  }
  const { data: tr, error: e1 } = await sb.from("trips").insert({ user_id: user.id, title: "Chat trip" }).select().single();
  if (e1) return { error: e1.message };
  const ins = items.map((it: any) => ({ trip_id: tr.id, listing_id: it.listing_id, day: it.date, nights: Math.min(Math.max(parseInt(it.nights) || 1, 1), 30), guests: Math.min(Math.max(parseInt(it.guests) || 1, 1), 20) }));
  const { error: e2 } = await sb.from("trip_items").insert(ins);
  if (e2) { await sb.from("trips").delete().eq("id", tr.id); return { error: e2.message }; }
  const { data: oid, error: e3 } = await sb.rpc("checkout_trip", { p_trip: tr.id, p_currency: "USD" });
  if (e3) { await sb.from("trips").delete().eq("id", tr.id); return { error: e3.message }; }
  const { data: o } = await sb.from("orders").select("id,invoice_no,total_usd,currency").eq("id", oid).single();
  return { order_id: oid, invoice_no: o?.invoice_no, total_usd: o?.total_usd, status: "booked_awaiting_payment" };
}
