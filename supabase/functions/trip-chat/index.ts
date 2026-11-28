// Kemet trip planner chat. Reads live listings and prices from the database on every request,
// so an admin price change is answered correctly at once. GEMINI_API_KEY is a function secret.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const CORS = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Content-Type":"application/json"};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { messages = [], lang = "en" } = await req.json();
    const last = String(messages[messages.length - 1]?.text || "").slice(0, 800);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: rows } = await sb.from("listings")
      .select("id,kind,title,city,price_usd,price_unit,description,rating_avg,attributes")
      .eq("status", "approved").limit(60);
    const catalog = (rows || []).map((r: any) =>
      `${r.id} | ${r.kind} | ${r.title} | ${r.city} | $${r.price_usd} ${r.price_unit || ""} | rating ${r.rating_avg ?? "n/a"}${r.attributes?.sample ? " | sample" : ""}`).join("\n");
    const sys = `You are Kemet's trip planning assistant for Egypt. Answer in ${lang === "ar" ? "Arabic" : "the user's language"}. ` +
      `Use ONLY the live catalog below for prices and availability; never invent a price. Prices are in USD. ` +
      `When suggesting a service, give its title, city and price, and link it as listing.html?id=<id>. Keep answers short. ` +
      `Booking is done by the user in the site (Add to trip, then checkout).\nLIVE CATALOG:\n${catalog}`;
    const body = { systemInstruction: { parts: [{ text: sys }] },
      contents: messages.slice(-10).map((m: any) => ({ role: m.role === "bot" ? "model" : "user", parts: [{ text: String(m.text).slice(0, 800) }] })) };
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": Deno.env.get("GEMINI_API_KEY")! }, body: JSON.stringify(body) });
    const j = await r.json();
    const text = j?.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, I could not answer that right now.";
    return new Response(JSON.stringify({ text, q: last.length }), { headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify({ text: "The assistant is unavailable right now." }), { status: 200, headers: CORS });
  }
});
