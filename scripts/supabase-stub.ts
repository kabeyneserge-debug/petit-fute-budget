// Remplace @supabase/supabase-js dans la démo autonome (aucun appel réseau).
export type Session = { user: { id: string; email?: string; is_anonymous?: boolean }; access_token: string };
export type SupabaseClient = never;
export function createClient(): never {
  throw new Error("Supabase n'est pas disponible dans la démo autonome.");
}
