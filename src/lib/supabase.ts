/**
 * Client Supabase navigateur. Si les variables d'environnement ne sont pas
 * définies, l'application fonctionne en mode local (données sur l'appareil).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// Clé « publishable » (sb_publishable_…) ou ancienne clé « anon » : même niveau de privilège, la RLS protège les données.
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

let client: SupabaseClient | null = null;

export const isSupabaseConfigured = Boolean(url && anonKey);

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "petit-fute-budget-auth" },
    });
  }
  return client;
}
