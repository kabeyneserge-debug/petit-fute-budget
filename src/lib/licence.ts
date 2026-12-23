/**
 * QR codes uniques SANS compte : chaque téléphone a un identifiant aléatoire,
 * gardé dans l'app. Un code s'active une seule fois, sur un seul téléphone,
 * vérifié par le serveur (fonction Supabase « pfb-licence »). Les budgets
 * restent dans le téléphone : seul l'état du code passe par le serveur.
 */
import type { AccessCode } from "./access";
import { REDEEM_MESSAGES } from "./access";

export const LICENCE_URL = process.env.NEXT_PUBLIC_LICENCE_URL ?? "";
const DEVICE_KEY = "petit-fute-budget:appareil";
const CACHE_KEY = "petit-fute-budget:licence";
const BUDGET_KEY = "petit-fute-budget:v1";

export interface Licence {
  acces: boolean;
  gerante: boolean;
  code: string | null;
  statut: "active" | "revoked" | null;
  /** « ancien » : téléphone qui utilisait déjà l'app avant les QR codes */
  source: "serveur" | "ancien";
  verifie: string;
}

export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[A-Za-z0-9_-]{20,80}$/.test(id)) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "appareil-sans-stockage-000000";
  }
}

export function isInstalled(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/** Ce que la gérante voit : « iPhone · app installée », « Android », « Ordinateur » */
export function deviceLabel(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const kind = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : "Ordinateur";
  return `${kind}${isInstalled() ? " · app installée" : " · navigateur"}`;
}

export function cachedLicence(): Licence | null {
  try { const raw = localStorage.getItem(CACHE_KEY); return raw ? (JSON.parse(raw) as Licence) : null; } catch { return null; }
}
export function saveLicence(l: Licence) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(l)); } catch { /* */ } }

/** Le téléphone avait déjà un budget avant les QR codes : il garde son accès */
export function hadBudgetBefore(): boolean {
  try {
    const raw = localStorage.getItem(BUDGET_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw) as { profile?: { onboarded?: boolean } };
    return Boolean(s?.profile?.onboarded);
  } catch { return false; }
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(LICENCE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, appareil_id: deviceId(), ...payload }),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok && (data as { error?: string }).error) throw new Error((data as { error?: string }).error === "reserve_gerante" ? "Réservé à la gérante." : (data as { error?: string }).error);
  if (!res.ok) throw new Error(`Serveur indisponible (${res.status})`);
  return data;
}

export async function fetchLicence(previous: Licence | null): Promise<Licence> {
  const d = await call<{ acces: boolean; gerante: boolean; code: string | null; statut: "active" | "revoked" | null }>("statut");
  const ancien = previous?.source === "ancien";
  return {
    acces: d.acces || ancien,
    gerante: d.gerante,
    code: d.code,
    statut: d.statut,
    source: d.acces ? "serveur" : ancien ? "ancien" : "serveur",
    verifie: new Date().toISOString(),
  };
}

const EXTRA_MESSAGES: Record<string, string> = {
  appareil: "Ce téléphone n'a pas pu être identifié. Réessaie.",
  trop_d_appareils: "Cette clé gérante est déjà utilisée sur 3 appareils.",
};

export async function activateCode(code: string): Promise<{ ok: true; transfert?: boolean } | { ok: false; message: string }> {
  try {
    const d = await call<{ ok: boolean; raison?: string; transfert?: boolean }>("activer", { code, appareil: deviceLabel(), installee: isInstalled() });
    if (d.ok) return { ok: true, transfert: d.transfert };
    return { ok: false, message: REDEEM_MESSAGES[d.raison ?? ""] ?? EXTRA_MESSAGES[d.raison ?? ""] ?? "Ce code ne peut pas être activé." };
  } catch {
    return { ok: false, message: "Pas de connexion : branche-toi à Internet (Wi-Fi ou données) pour activer ton code." };
  }
}

export async function claimManagerKey(cle: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const d = await call<{ ok: boolean; raison?: string }>("gerante", { cle, appareil: deviceLabel() });
    if (d.ok) return { ok: true };
    const m: Record<string, string> = {
      inconnu: "Cette clé gérante n'est pas reconnue. Vérifie-la.",
      trop_d_essais: "Trop d'essais. Réessaie dans une heure.",
      ...EXTRA_MESSAGES,
    };
    return { ok: false, message: m[d.raison ?? ""] ?? "Clé refusée." };
  } catch {
    return { ok: false, message: "Pas de connexion : branche-toi à Internet pour ouvrir l'espace gérante." };
  }
}

/** API de l'espace gérante, version « QR codes par téléphone » */
export const licenceGeranteApi = {
  list: () => call<AccessCode[]>("lister"),
  create: (input: { name: string; contact: string; note: string }) => call<AccessCode>("creer", { nom: input.name, contact: input.contact, note: input.note }),
  update: (id: string, action: "desactiver" | "reactiver" | "liberer") => call<AccessCode>("modifier", { id, action_code: action }),
};
