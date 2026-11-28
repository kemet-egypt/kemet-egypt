// Mints a short-lived LiveKit token so the browser can join a voice room with the Kemet voice agent.
// LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET are Supabase function secrets (never in the repo).
const CORS = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Content-Type":"application/json"};
const b64 = (b: Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : b;
  let s = ""; bytes.forEach((x) => s += String.fromCharCode(x));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = Deno.env.get("LIVEKIT_URL")!, key = Deno.env.get("LIVEKIT_API_KEY")!, secret = Deno.env.get("LIVEKIT_API_SECRET")!;
    const room = "kemet-" + crypto.randomUUID().slice(0, 12);
    const identity = "guest-" + crypto.randomUUID().slice(0, 8);
    const now = Math.floor(Date.now() / 1000);
    const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const body = b64(JSON.stringify({ iss: key, sub: identity, nbf: now - 5, exp: now + 900, name: "Guest",
      video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
      roomConfig: { agents: [{ agentName: Deno.env.get("LIVEKIT_AGENT_NAME") || "assistant-19f8" }] } }));
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(head + "." + body)));
    return new Response(JSON.stringify({ url, token: head + "." + body + "." + b64(sig), room }), { headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: CORS });
  }
});
