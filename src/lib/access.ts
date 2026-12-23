/**
 * Codes d'accès uniques : un QR code par personne, activable une seule fois.
 * Toute la sécurité est côté serveur (supabase/migrations/20261217_codes_acces.sql) :
 * ce module ne fait qu'appeler les fonctions et traduire les réponses.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { appUrl } from "./install";

/** Alphabet sans I, O, 0, 1 : impossible de confondre les caractères */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_RE = /^PFB-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const PENDING_KEY = "petit-fute-budget:code-acces";

/** Saisie tolérante (minuscules, espaces, tirets oubliés, « PFB » facultatif) → PFB-XXXX-XXXX, ou null */
export function normalizeCode(input: string | null | undefined): string | null {
  let raw = (input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (raw.length === 11 && raw.startsWith("PFB")) raw = raw.slice(3);
  if (raw.length !== 8) return null;
  const code = `PFB-${raw.slice(0, 4)}-${raw.slice(4)}`;
  return CODE_RE.test(code) ? code : null;
}

/** Lien contenu dans le QR code : ouvre l'app avec le code déjà rempli */
export function codeLink(code: string, base = appUrl() ?? ""): string {
  return `${base.replace(/\/+$/, "")}/?code=${encodeURIComponent(code)}`;
}

/** Le code scanné est gardé sur le téléphone jusqu'à son activation (création de compte, e-mail de confirmation…) */
export function rememberPendingCode(code: string) { try { localStorage.setItem(PENDING_KEY, code); } catch { /* */ } }
export function pendingCode(): string | null { try { return normalizeCode(localStorage.getItem(PENDING_KEY)); } catch { return null; } }
export function clearPendingCode() { try { localStorage.removeItem(PENDING_KEY); } catch { /* */ } }

export interface MyAccess { hasAccess: boolean; isAdmin: boolean; code: string | null; codeStatus: "active" | "revoked" | null }

export async function getMyAccess(sb: SupabaseClient): Promise<MyAccess> {
  const { data, error } = await sb.rpc("my_access");
  if (error) throw new Error(error.message);
  const d = (data ?? {}) as { has_access?: boolean; is_admin?: boolean; code?: string | null; code_status?: "active" | "revoked" | null };
  return { hasAccess: Boolean(d.has_access), isAdmin: Boolean(d.is_admin), code: d.code ?? null, codeStatus: d.code_status ?? null };
}

export const REDEEM_MESSAGES: Record<string, string> = {
  format: "Ce code n'a pas le bon format. Il ressemble à PFB-XXXX-XXXX.",
  inconnu: "Ce code n'existe pas. Vérifie chaque lettre (il n'y a ni O, ni I, ni 0, ni 1).",
  deja_utilise: "Ce code a déjà été activé par une autre personne. Chaque code ne marche qu'une fois : demande le tien à Justine.",
  desactive: "Ce code a été désactivé. Contacte Justine.",
  trop_d_essais: "Trop d'essais. Réessaie dans une heure.",
  compte_sans_email: "Crée d'abord ton compte avec ton e-mail : le code y sera rattaché.",
  non_connecte: "Connecte-toi d'abord.",
};

export async function redeemCode(sb: SupabaseClient, code: string): Promise<{ ok: true; code: string } | { ok: false; message: string }> {
  const { data, error } = await sb.rpc("redeem_access_code", { p_code: code });
  if (error) return { ok: false, message: `Oups : ${error.message}` };
  const d = data as { ok: boolean; code?: string; raison?: string };
  if (d.ok) return { ok: true, code: d.code ?? code };
  return { ok: false, message: REDEEM_MESSAGES[d.raison ?? ""] ?? "Ce code ne peut pas être activé." };
}

/* ---------------- Espace gérante ---------------- */
export interface AccessCode {
  id: string;
  code: string;
  buyer_name: string;
  buyer_contact: string;
  note: string;
  status: "active" | "revoked";
  created_at: string;
  redeemed_email: string | null;
  redeemed_at: string | null;
  last_seen_at: string | null;
}

export type CodeState = "disponible" | "utilise" | "desactive";
export function codeState(c: AccessCode): CodeState {
  if (c.status === "revoked") return "desactive";
  return c.redeemed_at ? "utilise" : "disponible";
}

export async function listCodes(sb: SupabaseClient): Promise<AccessCode[]> {
  const { data, error } = await sb.from("access_codes").select("id, code, buyer_name, buyer_contact, note, status, created_at, redeemed_email, redeemed_at, last_seen_at").order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as AccessCode[];
}

export async function createCode(sb: SupabaseClient, input: { name: string; contact: string; note: string }): Promise<AccessCode> {
  const { data, error } = await sb.rpc("create_access_code", { p_buyer_name: input.name, p_buyer_contact: input.contact, p_note: input.note });
  if (error) throw new Error(error.message === "nom_obligatoire" ? "Indique le nom de la personne." : error.message);
  return data as AccessCode;
}

export async function updateCode(sb: SupabaseClient, id: string, action: "desactiver" | "reactiver" | "liberer"): Promise<AccessCode> {
  const { data, error } = await sb.rpc("admin_update_access_code", { p_id: id, p_action: action });
  if (error) throw new Error(error.message);
  return data as AccessCode;
}

/* ---------------- Clé gérante (une seule fois) ---------------- */
const ADMIN_KEY = "petit-fute-budget:cle-gerante";

/** GERANTE-XXXX-XXXX-XXXX-XXXX (saisie tolérante), ou null */
export function normalizeAdminKey(input: string | null | undefined): string | null {
  const raw = (input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^GERANTE[A-HJ-NP-Z2-9]{16}$/.test(raw)) return null;
  const k = raw.slice(7);
  return `GERANTE-${k.slice(0, 4)}-${k.slice(4, 8)}-${k.slice(8, 12)}-${k.slice(12)}`;
}
export function adminLink(key: string, base = appUrl() ?? ""): string {
  return `${base.replace(/\/+$/, "")}/?gerante=${encodeURIComponent(key)}`;
}
export function rememberAdminKey(k: string) { try { localStorage.setItem(ADMIN_KEY, k); } catch { /* */ } }
export function pendingAdminKey(): string | null { try { return normalizeAdminKey(localStorage.getItem(ADMIN_KEY)); } catch { return null; } }
export function clearAdminKey() { try { localStorage.removeItem(ADMIN_KEY); } catch { /* */ } }

const ADMIN_MESSAGES: Record<string, string> = {
  inconnu: "Cette clé gérante n'est pas reconnue. Vérifie-la ou demande-en une nouvelle.",
  deja_utilise: "Cette clé gérante a déjà été utilisée sur un autre compte.",
  trop_d_essais: "Trop d'essais. Réessaie dans une heure.",
  compte_sans_email: "Connecte-toi avec un compte e-mail confirmé.",
  non_connecte: "Connecte-toi d'abord.",
};

export async function claimAdminKey(sb: SupabaseClient, key: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { data, error } = await sb.rpc("claim_admin_key", { p_key: key });
  if (error) return { ok: false, message: `Oups : ${error.message}` };
  const d = data as { ok: boolean; raison?: string };
  return d.ok ? { ok: true } : { ok: false, message: ADMIN_MESSAGES[d.raison ?? ""] ?? "Clé refusée." };
}

/** Espace gérante, version « comptes en ligne » */
export function supabaseGeranteApi(sb: SupabaseClient) {
  return {
    mode: "compte" as const,
    list: () => listCodes(sb),
    create: (input: { name: string; contact: string; note: string }) => createCode(sb, input),
    update: (id: string, action: "desactiver" | "reactiver" | "liberer") => updateCode(sb, id, action),
  };
}
