/**
 * POST /api/agent — Agent IA de saisie rapide.
 *
 * 1. Vérifie l'utilisateur (jeton Supabase) et limite le débit.
 * 2. Envoie la phrase + un RÉSUMÉ compact de la situation au modèle Claude,
 *    avec des outils structurés (Tool Use).
 * 3. Valide chaque appel d'outil et le traduit en actions métier.
 * 4. Applique les actions avec le moteur déterministe et rédige la réponse
 *    à partir des chiffres du moteur (jamais des chiffres du modèle).
 *
 * Sans clé ANTHROPIC_API_KEY, l'agent bascule sur le parseur local (mêmes outils).
 */
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { applyActions } from "@/lib/actions";
import { AGENT_SYSTEM_PROMPT, AGENT_TOOLS, describeActions, summarizeForAgent, toolCallsToActions, type ToolCall } from "@/lib/agent-tools";
import { parseFrench } from "@/lib/local-parser";
import type { BudgetState } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = process.env.AI_MODEL || "claude-haiku-5-5";
const LIMIT = Number(process.env.AI_RATE_LIMIT_PER_HOUR || 60);
const MAX_TEXT = 600;



/* Limiteur de débit en mémoire (par instance). En production à fort trafic,
   remplace-le par Upstash Redis / Vercel KV. */
const hits = new Map<string, number[]>();
function rateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 3_600_000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > LIMIT;
}

async function authenticate(req: Request): Promise<{ userId: string } | { error: string; status: number }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return { userId: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local" };
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { error: "Connecte-toi pour utiliser l'assistant IA.", status: 401 };
  const supabase = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return { error: "Session expirée, reconnecte-toi.", status: 401 };
  return { userId: data.user.id };
}

function isState(x: unknown): x is BudgetState {
  const s = x as BudgetState;
  return !!s && s.version === 1 && Array.isArray(s.months) && Array.isArray(s.debts) && !!s.profile && !!s.emergencyFund && !!s.challenge;
}

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (rateLimited(auth.userId)) return NextResponse.json({ error: "Tu as beaucoup saisi cette heure-ci : réessaie un peu plus tard." }, { status: 429 });

  let body: { text?: unknown; state?: unknown; today?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Requête invalide." }, { status: 400 }); }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_TEXT) : "";
  const today = typeof body.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);
  if (!text) return NextResponse.json({ error: "Écris ou dicte une phrase." }, { status: 400 });
  if (!isState(body.state)) return NextResponse.json({ error: "Budget manquant." }, { status: 400 });
  const state = body.state;

  let calls: ToolCall[] = [];
  let modelText = "";
  let source: "ia" | "local" = "local";

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const anthropic = new Anthropic();
      const msg = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 1024,
        system: AGENT_SYSTEM_PROMPT,
        output_config: { effort: "low" },
        tools: AGENT_TOOLS as unknown as Anthropic.Tool[],
        messages: [{
          role: "user",
          content: `Situation actuelle (résumé) :\n${JSON.stringify(summarizeForAgent(state, today))}\n\nPhrase de l'utilisateur :\n« ${text} »`,
        }],
      });
      for (const block of msg.content) {
        if (block.type === "tool_use") calls.push({ name: block.name, input: (block.input ?? {}) as Record<string, unknown> });
        else if (block.type === "text") modelText += block.text;
      }
      source = "ia";
    } catch (err) {
      console.error("[agent] appel IA impossible, bascule sur le parseur local :", err);
    }
  }
  if (source === "local") calls = parseFrench(text, state, today).calls;

  const { actions, notes } = toolCallsToActions(calls, state, today);
  const after = applyActions(state, actions);
  const lines = describeActions(actions, state, after, today);
  if (!actions.length) lines.push(modelText.trim() || "Je n'ai pas trouvé de montant à enregistrer. Essaie par exemple : « courses 62 € » ou « salaire 2 450 € ».");

  return NextResponse.json({ source, calls, text: modelText, actions, reply: [...lines, ...notes] });
}
