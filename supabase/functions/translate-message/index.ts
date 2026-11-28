// Translates one chat message into the reader's language and caches it (free Groq tier, same key as the trip assistant).
// POST { message_id, lang }  with the signed-in user's JWT. The message is read with the USER's rights (RLS), so only a
// party of that booking can request it. The result is stored once per (message, language) with the service role.
// Secrets: GROQ_API_KEY. Nothing but the message text leaves for the model.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });
const env = (k: string) => Deno.env.get(k) || "";
const SB = env("SUPABASE_URL"), SRV = env("SUPABASE_SERVICE_ROLE_KEY"), ANON = env("SUPABASE_ANON_KEY");
const NAMES: Record<string, string> = { ar: "Arabic (use natural Egyptian-friendly Modern Standard Arabic; keep it simple)", en: "English", fr: "French", de: "German", es: "Spanish", it: "Italian", ru: "Russian", zh: "Chinese (Simplified)", ja: "Japanese", ko: "Korean", tr: "Turkish", pt: "Portuguese", nl: "Dutch", pl: "Polish", hi: "Hindi", uk: "Ukrainian", sv: "Swedish", el: "Greek", he: "Hebrew", fa: "Persian", id: "Indonesian", cs: "Czech", ro: "Romanian" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return J({});
  if (req.method !== "POST") return J({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  let id = "", lang = "", kind = "";
  try { const b = await req.json(); id = String(b.message_id || ""); lang = String(b.lang || "").toLowerCase().split("-")[0]; kind = b.kind === "support" ? "support" : ""; } catch { return J({ error: "bad body" }, 400); }
  const MT = kind ? "support_messages" : "messages", TT = kind ? "support_translations" : "message_translations";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !NAMES[lang]) return J({ error: "bad request" }, 400);
  // read as the user: RLS decides whether they may see this message
  const mr = await fetch(`${SB}/rest/v1/${MT}?id=eq.${id}&select=id,body`, { headers: { apikey: ANON, Authorization: auth } });
  const m = (await mr.json())?.[0];
  if (!m) return J({ error: "not found" }, 404);
  const H = { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json" };
  const cached = (await (await fetch(`${SB}/rest/v1/${TT}?message_id=eq.${id}&lang=eq.${lang}&select=body`, { headers: H })).json())?.[0];
  if (cached) return J({ text: cached.body, cached: true });
  const key = env("GROQ_API_KEY");
  if (!key) return J({ error: "translation not configured" }, 503);
  const sys = `You translate chat messages between a tourist or partner and a service provider or the Kemet support team in Egypt. Translate the user's message into ${NAMES[lang]}. Translate the meaning the way a native speaker would say it in everyday speech (for example \"pick me up\" means to collect someone by car, never a literal verb). For Arabic use simple, friendly wording that Egyptians understand. Keep names, numbers, times, places and emojis as they are. Do not answer the message, do not add notes. If it is already in the target language, return it unchanged. Reply with JSON only: {"src":"<ISO 639-1 code of the original language>","text":"<translation>"}`;
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({ model: "openai/gpt-oss-120b", temperature: 0, max_tokens: 900, reasoning_effort: "low", response_format: { type: "json_object" }, messages: [{ role: "system", content: sys }, { role: "user", content: m.body }] }),
  });
  if (r.status === 429) return J({ error: "busy" }, 429);
  if (!r.ok) return J({ error: "model error", status: r.status }, 502);
  let out: { src?: string; text?: string } = {};
  try { out = JSON.parse((await r.json()).choices[0].message.content); } catch { return J({ error: "bad model output" }, 502); }
  const text = String(out.text || "").trim().slice(0, 4000);
  if (!text) return J({ error: "empty" }, 502);
  await fetch(`${SB}/rest/v1/${TT}`, { method: "POST", headers: { ...H, Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ message_id: id, lang, body: text }) });
  const src = String(out.src || "").toLowerCase().slice(0, 5);
  if (/^[a-z]{2,3}$/.test(src)) await fetch(`${SB}/rest/v1/${MT}?id=eq.${id}&src_lang=is.null`, { method: "PATCH", headers: H, body: JSON.stringify({ src_lang: src }) });
  return J({ text, src });
});
