/**
 * Persistance : Supabase (comptes publics, RLS) ou stockage local (démo / hors-ligne).
 * La sauvegarde est DIFFÉRENTIELLE : seules les lignes ajoutées, modifiées ou
 * supprimées depuis la dernière synchronisation réussie sont envoyées.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BudgetState, CollectionKey, SingletonKey } from "./types";
import { COLLECTION_TABLES, SINGLETON_TABLES } from "./types";
import { createEmptyState, normalizeState } from "./actions";

export interface BudgetRepository {
  kind: "supabase" | "local";
  load(): Promise<BudgetState | null>;
  save(prev: BudgetState | null, next: BudgetState): Promise<void>;
  reset(): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* camelCase (TypeScript) ⇄ snake_case (PostgreSQL), 1er niveau seulement */
/* ------------------------------------------------------------------ */

const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const SERVER_ONLY = new Set(["user_id", "created_at", "updated_at"]);

export function toRow(obj: object, extra: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = { ...extra };
  for (const [k, v] of Object.entries(obj)) row[toSnake(k)] = v;
  return row;
}

export function fromRow<T>(row: Record<string, unknown>): T {
  const obj: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (SERVER_ONLY.has(k)) continue;
    // PostgREST renvoie les bigint en nombres JSON (centimes < 2^53) et les dates en « YYYY-MM-DD »
    obj[toCamel(k)] = v;
  }
  return obj as T;
}

/* ------------------------------------------------------------------ */
/* Calcul du différentiel                                               */
/* ------------------------------------------------------------------ */

export interface StateDiff {
  upserts: Partial<Record<CollectionKey, { id: string }[]>>;
  deletes: Partial<Record<CollectionKey, string[]>>;
  singletons: SingletonKey[];
}

export function diffStates(prev: BudgetState | null, next: BudgetState): StateDiff {
  const diff: StateDiff = { upserts: {}, deletes: {}, singletons: [] };
  for (const key of Object.keys(COLLECTION_TABLES) as CollectionKey[]) {
    const before = new Map(((prev?.[key] ?? []) as { id: string }[]).map((x) => [x.id, JSON.stringify(x)]));
    const after = next[key] as { id: string }[];
    const ups = after.filter((x) => before.get(x.id) !== JSON.stringify(x));
    const afterIds = new Set(after.map((x) => x.id));
    const dels = [...before.keys()].filter((id) => !afterIds.has(id));
    if (ups.length) diff.upserts[key] = ups;
    if (dels.length) diff.deletes[key] = dels;
  }
  for (const key of Object.keys(SINGLETON_TABLES) as SingletonKey[]) {
    if (!prev || JSON.stringify(prev[key]) !== JSON.stringify(next[key])) diff.singletons.push(key);
  }
  return diff;
}

/* ------------------------------------------------------------------ */
/* Supabase                                                             */
/* ------------------------------------------------------------------ */

export class SupabaseRepository implements BudgetRepository {
  kind = "supabase" as const;
  constructor(private db: SupabaseClient, private userId: string) {}

  async load(): Promise<BudgetState | null> {
    const { data: profile, error } = await this.db.from("profiles").select("*").eq("id", this.userId).maybeSingle();
    if (error) throw error;
    if (!profile) return null;

    const state = createEmptyState();
    state.profile = { ...state.profile, ...fromRow(profile) };
    delete (state.profile as unknown as Record<string, unknown>).id;

    const keys = Object.keys(COLLECTION_TABLES) as CollectionKey[];
    const results = await Promise.all(keys.map((k) => this.db.from(COLLECTION_TABLES[k]).select("*").order("created_at", { ascending: true })));
    results.forEach((res, i) => {
      if (res.error) throw res.error;
      (state as unknown as Record<string, unknown>)[keys[i]] = (res.data ?? []).map((r) => fromRow(r));
    });

    const [ef, ch] = await Promise.all([
      this.db.from("emergency_fund").select("*").maybeSingle(),
      this.db.from("challenge_100").select("*").maybeSingle(),
    ]);
    if (ef.data) state.emergencyFund = { ...state.emergencyFund, ...fromRow(ef.data) };
    if (ch.data) state.challenge = { ...state.challenge, ...fromRow(ch.data) };
    return normalizeState(state);
  }

  async save(prev: BudgetState | null, next: BudgetState): Promise<void> {
    const diff = diffStates(prev, next);
    const uid = this.userId;

    // 1. Objets uniques (le profil d'abord : il marque l'utilisateur comme initialisé)
    for (const key of diff.singletons) {
      const table = SINGLETON_TABLES[key];
      const row = key === "profile" ? toRow(next.profile, { id: uid }) : toRow(next[key], { user_id: uid });
      const { error } = await this.db.from(table).upsert(row, { onConflict: key === "profile" ? "id" : "user_id", defaultToNull: false });
      if (error) throw error;
    }
    // 2. Créations / modifications
    for (const [key, items] of Object.entries(diff.upserts) as [CollectionKey, { id: string }[]][]) {
      const rows = items.map((it) => toRow(it, { user_id: uid }));
      // defaultToNull: false → une colonne absente prend sa valeur par défaut en base (migration douce)
      const { error } = await this.db.from(COLLECTION_TABLES[key]).upsert(rows, { onConflict: "id", defaultToNull: false });
      if (error) throw error;
    }
    // 3. Suppressions
    for (const [key, ids] of Object.entries(diff.deletes) as [CollectionKey, string[]][]) {
      const { error } = await this.db.from(COLLECTION_TABLES[key]).delete().in("id", ids);
      if (error) throw error;
    }
  }

  async reset(): Promise<void> {
    for (const table of [...Object.values(COLLECTION_TABLES), "emergency_fund", "challenge_100"]) {
      const { error } = await this.db.from(table).delete().eq("user_id", this.userId);
      if (error) throw error;
    }
    await this.db.from("profiles").delete().eq("id", this.userId);
  }
}

/* ------------------------------------------------------------------ */
/* Stockage local (démo, hors-ligne, ou sans Supabase configuré)         */
/* ------------------------------------------------------------------ */

const LOCAL_KEY = "petit-fute-budget:v1";

export class LocalRepository implements BudgetRepository {
  kind = "local" as const;
  private memory: string | null = null;

  private get store(): Storage | null {
    try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
  }
  async load(): Promise<BudgetState | null> {
    try {
      const raw = this.store?.getItem(LOCAL_KEY) ?? this.memory;
      return raw ? normalizeState(JSON.parse(raw) as BudgetState) : null;
    } catch { return this.memory ? normalizeState(JSON.parse(this.memory) as BudgetState) : null; }
  }
  async save(_prev: BudgetState | null, next: BudgetState): Promise<void> {
    const raw = JSON.stringify(next);
    this.memory = raw;
    try { this.store?.setItem(LOCAL_KEY, raw); } catch { /* quota ou mode privé : on garde en mémoire */ }
  }
  async reset(): Promise<void> {
    this.memory = null;
    try { this.store?.removeItem(LOCAL_KEY); } catch { /* ignore */ }
  }
}
