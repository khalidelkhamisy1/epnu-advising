// Edge Function `push` (verify_jwt = false; see migration 0014).
//   GET  -> { publicKey } : the VAPID public key the browser needs to subscribe (created on first use, kept in Vault).
//   POST -> called with header x-push-secret: by the messages trigger ({ message_id }) or the staff-nudge job ({ nudge_ids }).
// Uses the service role only server-side; never returns secrets. Push payloads are end-to-end encrypted to the device.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

interface Config { hook_secret: string | null; vapid_public: string | null; vapid_private: string | null }

async function config(): Promise<Config> {
  const { data, error } = await admin.rpc("push_config");
  if (error) throw error;
  let cfg = data as Config;
  if (!cfg.vapid_public || !cfg.vapid_private) {
    const keys = webpush.generateVAPIDKeys();
    const { error: e2 } = await admin.rpc("push_set_vapid", { p_public: keys.publicKey, p_private: keys.privateKey });
    if (e2) throw e2;
    cfg = (await admin.rpc("push_config")).data as Config;          // another caller may have won the race
  }
  return cfg;
}

function sameSecret(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const cfg = await config();
    if (req.method === "GET") return json({ publicKey: cfg.vapid_public });
    if (req.method !== "POST") return json({ error: "method" }, 405);

    const given = req.headers.get("x-push-secret") ?? "";
    if (!cfg.hook_secret || !sameSecret(given, cfg.hook_secret)) return json({ error: "forbidden" }, 403);
    const input = await req.json();
    // two callers: the messages trigger ({ message_id }) and the staff-nudge cron job ({ nudge_ids }, 0027)
    let items: { endpoint: string; p256dh: string; auth: string; payload: string; ttl: number }[];
    if (Array.isArray(input.nudge_ids)) {
      const ids = input.nudge_ids.filter((x: unknown) => Number.isInteger(x)).slice(0, 2000);
      const { data, error } = await admin.rpc("push_nudge_targets", { p_ids: ids });
      if (error) throw error;
      items = (data ?? []).map((r: Record<string, string>) => ({ ...r,
        ttl: r.kind === "office" ? 1800 : 4 * 3600,            // a reminder that arrives late is noise
        payload: JSON.stringify({ title: r.title, body: r.body, url: r.url, tag: `nudge-${r.kind}` }) }));
    } else {
      const { message_id } = input;
      if (!Number.isInteger(message_id)) return json({ error: "message_id" }, 400);
      const { data, error } = await admin.rpc("push_recipients", { p_message_id: message_id });
      if (error) throw error;
      items = (data ?? []).map((r: Record<string, string>) => ({ ...r,
        ttl: 86400,
        payload: JSON.stringify({ title: r.title, body: r.body, url: `/thread/${r.thread_id}`, tag: `thread-${r.thread_id}` }) }));
    }
    webpush.setVapidDetails("https://epnu-advising.vercel.app", cfg.vapid_public!, cfg.vapid_private!);
    let sent = 0;
    const failed: Record<string, number> = {};   // status code -> count, logged once per call (never endpoints or keys)
    for (const r of items) {
      const payload = r.payload;
      try {
        // urgency "high": the push service delivers at once, even to a phone in battery saving / doze (owner, 2026-11-14)
        await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload,
          { TTL: r.ttl, urgency: "high" });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        failed[String(code ?? "network")] = (failed[String(code ?? "network")] ?? 0) + 1;
        if (code === 404 || code === 410) await admin.rpc("push_drop_endpoint", { p_endpoint: r.endpoint });   // device gone
      }
    }
    console.log(`push: ${items.length} devices, ${sent} sent, failed ${JSON.stringify(failed)}`);
    return json({ sent });
  } catch (e) {
    console.error(`push failed: ${(e as Error)?.message ?? e}`);
    return json({ error: "push failed" }, 500);
  }
});
