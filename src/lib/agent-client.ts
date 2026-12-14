/**
 * Côté navigateur : envoie la phrase à l'agent IA puis applique le moteur.
 * - Hébergement serveur (Vercel…) : route /api/agent.
 * - GitHub Pages : Edge Function Supabase (NEXT_PUBLIC_AGENT_URL).
 * - Sans agent (hors-ligne, démo, pas de clé) : parseur local, mêmes outils.
 * Dans tous les cas, les appels d'outils sont validés et convertis ici par le
 * code déterministe : aucun chiffre affiché ne vient du modèle.
 */
import type { BudgetState, ISODate } from "./types";
import type { BudgetAction } from "./actions";
import { applyActions } from "./actions";
import { describeActions, summarizeForAgent, toolCallsToActions, type ToolCall } from "./agent-tools";
import { parseFrench } from "./local-parser";
import { IS_STATIC, withBase } from "./base-path";

export interface AgentResult {
  source: "ia" | "local";
  actions: BudgetAction[];
  reply: string[];
}

export interface AgentEndpoint { url: string; kind: "next" | "edge" }

export function agentEndpoint(): AgentEndpoint | null {
  const custom = process.env.NEXT_PUBLIC_AGENT_URL ?? "";
  if (custom) return { url: custom, kind: "edge" };
  if (IS_STATIC) return null;
  return { url: withBase("/api/agent"), kind: "next" };
}

function finish(source: "ia" | "local", calls: ToolCall[], state: BudgetState, today: ISODate, fallbackText = "", extraNotes: string[] = []): AgentResult {
  const { actions, notes } = toolCallsToActions(calls, state, today);
  const reply = describeActions(actions, state, applyActions(state, actions), today);
  if (!actions.length) reply.push(fallbackText.trim() || "Je n'ai pas trouvé de montant à enregistrer. Essaie : « courses 62 € » ou « salaire 2 450 € ».");
  return { source, actions, reply: [...reply, ...notes, ...extraNotes] };
}

export function runLocalAgent(text: string, state: BudgetState, today: ISODate): AgentResult {
  const { calls, unknown } = parseFrench(text, state, today);
  const extra = unknown.length && calls.length ? [`Pas compris : « ${unknown.join(" », « ")} ».`] : [];
  return finish("local", calls, state, today, "", extra);
}

export async function runAgent(text: string, state: BudgetState, today: ISODate, opts: { endpoint: AgentEndpoint | null; accessToken?: string | null }): Promise<AgentResult> {
  const ep = opts.endpoint;
  if (ep && typeof navigator !== "undefined" && navigator.onLine !== false) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (opts.accessToken) headers.Authorization = `Bearer ${opts.accessToken}`;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (ep.kind === "edge" && key) headers.apikey = key;
      // L'Edge Function ne reçoit qu'un résumé compact, jamais le budget complet
      const body = ep.kind === "edge" ? { text, today, summary: summarizeForAgent(state, today) } : { text, today, state };
      const res = await fetch(ep.url, { method: "POST", headers, body: JSON.stringify(body) });
      const data = await res.json().catch(() => null);
      if (res.ok && data && Array.isArray(data.calls)) return finish(data.source === "ia" ? "ia" : "local", data.calls as ToolCall[], state, today, data.text ?? "");
      if (data?.error && res.status !== 404 && res.status < 500) return { source: "ia", actions: [], reply: [data.error] };
    } catch { /* réseau indisponible : bascule locale */ }
  }
  return runLocalAgent(text, state, today);
}
