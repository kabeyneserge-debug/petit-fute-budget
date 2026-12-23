// Petit Futé Budget — vérification des QR codes uniques (Supabase Edge Function)
// Appelée par l'app, sans compte : chaque téléphone envoie son identifiant
// d'appareil aléatoire. Toute la logique est dans les fonctions SQL pfb_*
// (supabase/migrations/20261223_codes_par_telephone.sql), appelées ici avec
// la clé service, qui ne quitte jamais le serveur.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED = ["https://kabeyneserge-debug.github.io", "http://127.0.0.1:3300", "http://localhost:3000"];

function cors(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
const json = (body: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json" } });
const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);

Deno.serve(async (req: Request) => {
  const h = cors(req.headers.get("origin") ?? "");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json({ ok: false, error: "methode" }, 405, h);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ ok: false, error: "json" }, 400, h); }
  const device = str(b.appareil_id, 100);
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(device)) return json({ ok: false, raison: "appareil" }, 400, h);

  const routes: Record<string, [string, Record<string, unknown>]> = {
    statut: ["pfb_statut", { p_device: device }],
    activer: ["pfb_activer", { p_device: device, p_code: str(b.code, 40), p_appareil: str(b.appareil, 80), p_installee: Boolean(b.installee) }],
    gerante: ["pfb_gerante", { p_device: device, p_cle: str(b.cle, 60), p_appareil: str(b.appareil, 80) }],
    lister: ["pfb_lister", { p_device: device }],
    creer: ["pfb_creer", { p_device: device, p_nom: str(b.nom, 120), p_contact: str(b.contact, 160), p_note: str(b.note, 300) }],
    modifier: ["pfb_modifier", { p_device: device, p_id: str(b.id, 40), p_action: str(b.action_code, 20) }],
  };
  const route = routes[str(b.action, 20)];
  if (!route) return json({ ok: false, error: "action" }, 400, h);

  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: SERVICE_KEY };
  if (SERVICE_KEY.startsWith("eyJ")) headers.Authorization = `Bearer ${SERVICE_KEY}`;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${route[0]}`, { method: "POST", headers, body: JSON.stringify(route[1]) });
  const text = await res.text();
  if (!res.ok) {
    let message = "erreur";
    try { message = JSON.parse(text).message ?? message; } catch { /* texte brut */ }
    return json({ ok: false, error: message }, message === "reserve_gerante" ? 403 : 400, h);
  }
  return new Response(text, { status: 200, headers: { ...h, "Content-Type": "application/json" } });
});
