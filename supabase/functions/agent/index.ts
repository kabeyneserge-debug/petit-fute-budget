/**
 * Edge Function Supabase « agent » — l'agent IA de Petit Futé Budget quand
 * l'app est hébergée en statique (GitHub Pages).
 *
 * Reçoit : { text, today, summary } (un résumé compact, jamais le budget complet)
 * Renvoie : { source: "ia", calls: [{ name, input }], text }
 * Les appels d'outils sont ensuite validés et convertis en actions par le moteur
 * déterministe, côté application. Aucun calcul ici.
 *
 * Secrets à définir : ANTHROPIC_API_KEY (obligatoire), AI_MODEL (facultatif).
 * Déploiement : supabase functions deploy agent --no-verify-jwt
 *   (le jeton de l'utilisateur est vérifié ci-dessous avec Supabase Auth)
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import config from "./agent-config.json" with { type: "json" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const LIMIT = Number(Deno.env.get("AI_RATE_LIMIT_PER_HOUR") ?? 60);
const hits = new Map<string, number[]>();
function limited(id: string) {
  const now = Date.now();
  const recent = (hits.get(id) ?? []).filter((t) => now - t < 3_600_000);
  recent.push(now);
  hits.set(id, recent);
  return recent.length > LIMIT;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  // 1. Utilisateur connecté obligatoire (compte e-mail ou compte d'essai)
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) return json({ error: "Connecte-toi pour utiliser l'assistant IA." }, 401);
  if (limited(auth.user.id)) return json({ error: "Tu as beaucoup saisi cette heure-ci : réessaie un peu plus tard." }, 429);

  // 2. Clé IA : sans elle, l'application bascule sur son analyse locale (503)
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json({ error: "Agent IA non configuré." }, 503);

  let body: { text?: unknown; today?: unknown; summary?: unknown };
  try { body = await req.json(); } catch { return json({ error: "Requête invalide." }, 400); }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 600) : "";
  if (!text) return json({ error: "Écris ou dicte une phrase." }, 400);
  const summary = JSON.stringify(body.summary ?? {}).slice(0, 8000);

  // 3. Appel du modèle avec les outils structurés
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("AI_MODEL") ?? "claude-haiku-5-5",
      max_tokens: 1024,
      system: config.system,
      tools: config.tools,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: `Situation actuelle (résumé) :\n${summary}\n\nPhrase de l'utilisateur :\n« ${text} »` }],
    }),
  });
  if (!res.ok) {
    console.error("Anthropic", res.status, await res.text());
    return json({ error: "Agent IA momentanément indisponible." }, 502);
  }
  const msg = await res.json() as { content: { type: string; name?: string; input?: Record<string, unknown>; text?: string }[] };
  const calls = msg.content.filter((b) => b.type === "tool_use").slice(0, 20).map((b) => ({ name: b.name, input: b.input ?? {} }));
  const modelText = msg.content.filter((b) => b.type === "text").map((b) => b.text).join(" ").trim();
  return json({ source: "ia", calls, text: modelText });
});
