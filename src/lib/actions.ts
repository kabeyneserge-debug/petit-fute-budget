/**
 * Actions métier : la SEULE façon de modifier un budget (interface ou agent IA).
 * `applyActions` est pur : (état, actions) → nouvel état. Après chaque action,
 * l'interface relance le moteur (`computeMonth`, `computeCalendar`, `computeYear`) :
 * tout le budget est recalculé en cascade, sans action manuelle.
 */
import type {
  BudgetState, Cents, CollectionKey, EmergencyFund, HabitFrequency, ID, ISODate,
  MonthKey, MonthlyBudget, Profile, Challenge100,
} from "./types";
import { DEFAULT_ENVELOPES } from "./types";

export const DEFAULT_GROCERY_TIPS = [
  "Je fais ma liste avant de partir (et je m'y tiens)",
  "Je fais mes courses après avoir mangé",
  "Je compare le prix au kilo, pas le prix du paquet",
  "Je cuisine les restes et je congèle",
  "Je privilégie les fruits et légumes de saison",
];
import { addDays, addMonths, emptyAllocations, PAUSE_DAYS, weekdayOf } from "./finance-engine";

export const uid = (): ID =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

/** « emergency », « travel » (premier voyage), « weekend » (premier week-end), « travel:<id> » ou « project:<id> » */
export type SavingsTarget = string;

export type AllocationTarget =
  | { kind: "envelope"; name: string }
  | { kind: "emergency" }
  | { kind: "project"; id: ID }
  | { kind: "travel" }
  | { kind: "weekend" }
  | { kind: "challenge" };

export type BudgetAction =
  | { type: "record_income"; month: MonthKey; label: string; amount: Cents; mode?: "add" | "replace" }
  | { type: "upsert"; collection: CollectionKey; item: { id: ID } & Record<string, unknown> }
  | { type: "remove"; collection: CollectionKey; id: ID }
  | { type: "patch_profile"; patch: Partial<Profile> }
  | { type: "patch_month"; month: MonthKey; patch: Partial<Omit<MonthlyBudget, "id" | "month">> }
  | { type: "set_allocation"; month: MonthKey; target: AllocationTarget; amount: Cents }
  | { type: "toggle_paid"; month: MonthKey; id: ID; paid?: boolean }
  | { type: "remember_habit"; name: string; amount: Cents; frequency?: HabitFrequency; date: ISODate; source: "user" | "ia" }
  | { type: "contribute"; target: SavingsTarget; amount: Cents; date: ISODate; note?: string }
  | { type: "remove_contribution"; target: SavingsTarget; id: ID }
  | { type: "toggle_challenge_case"; n: number; date: ISODate }
  | { type: "patch_emergency"; patch: Partial<Omit<EmergencyFund, "contributions">> }
  | { type: "patch_challenge"; patch: Partial<Pick<Challenge100, "caseValue">> }
  | { type: "add_wish"; item: string; price: Cents; date: ISODate }
  | { type: "decide_wish"; id: ID; decision: "buy" | "renounce"; date: ISODate; transferTo?: SavingsTarget }
  | { type: "replace_state"; state: BudgetState };

export function createEmptyState(): BudgetState {
  return {
    version: 1,
    profile: {
      displayName: "",
      annualGoal: "",
      annualGoalWhy: "",
      payDay: 1,
      envelopeNames: [...DEFAULT_ENVELOPES],
      onboarded: false,
      objectives: [1, 2, 3, 4].map(() => ({ title: "", forDate: null, done: false })),
      notes: "",
      startMonth: null,
      groceryTips: [...DEFAULT_GROCERY_TIPS],
    },
    months: [],
    fixedExpenses: [],
    debts: [],
    annualProvisions: [],
    giftBudgets: [],
    habits: [],
    savingsProjects: [],
    travelProjects: [],
    emergencyFund: { targetMonths: 3, essentialsOverride: null, contributions: [] },
    challenge: { caseValue: 500, checks: [] },
    wishlist: [],
    expenses: [],
    victories: [],
    plannedExpenses: [],
  };
}

/** Complète une sauvegarde plus ancienne avec les champs ajoutés depuis */
export function normalizeState(s: BudgetState): BudgetState {
  const base = createEmptyState();
  const out = { ...base, ...s, profile: { ...base.profile, ...s.profile } } as BudgetState;
  // Mes 4 objectifs : toujours 4 cases
  const objs = Array.isArray(out.profile.objectives) ? out.profile.objectives : [];
  out.profile.objectives = [0, 1, 2, 3].map((i) => Object.assign({ title: "", forDate: null, done: false }, objs[i] ?? {}));
  if (!Array.isArray(out.profile.groceryTips)) out.profile.groceryTips = [...DEFAULT_GROCERY_TIPS];
  if (typeof out.profile.notes !== "string") out.profile.notes = "";
  if (out.profile.startMonth === undefined) out.profile.startMonth = null;
  // Champs ajoutés depuis la v1 : toujours présents (lignes homogènes pour la base de données)
  out.months = out.months.map((m) => ({ ...m, review: m.review ?? "" }));
  out.fixedExpenses = out.fixedExpenses.map((f) => ({ ...f, renewal: f.renewal ?? null }));
  out.travelProjects = out.travelProjects.map((t) => ({ ...t, kind: t.kind ?? "voyage" }));
  for (const k of Object.keys(base) as (keyof BudgetState)[]) {
    if (Array.isArray(base[k]) && !Array.isArray(out[k])) (out as unknown as Record<string, unknown>)[k] = [];
  }
  out.emergencyFund = { ...base.emergencyFund, ...s.emergencyFund };
  out.challenge = { ...base.challenge, ...s.challenge };
  return out;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/** Crée le mois s'il n'existe pas, en reprenant la répartition du mois précédent */
export function ensureMonth(state: BudgetState, month: MonthKey): MonthlyBudget {
  let mb = state.months.find((m) => m.month === month);
  if (mb) return mb;
  const prev = [...state.months].filter((m) => m.month < month).sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  mb = {
    id: uid(),
    month,
    incomeLines: [],
    openingBalance: 0,
    allocations: prev ? structuredClone(prev.allocations) : emptyAllocations(),
    paidIds: [],
    smallVictory: "",
    review: "",
  };
  state.months.push(mb);
  return mb;
}

function savingsBucket(state: BudgetState, target: SavingsTarget) {
  if (target === "emergency") return state.emergencyFund.contributions;
  if (target === "travel" || target === "weekend" || target.startsWith("travel:")) {
    const id = target.split(":")[1];
    const t = id ? state.travelProjects.find((x) => x.id === id)
      : target === "weekend" ? state.travelProjects.find((x) => x.kind === "weekend")
      : state.travelProjects.find((x) => x.kind !== "weekend");
    return t?.contributions ?? null;
  }
  if (target.startsWith("project:")) {
    const p = state.savingsProjects.find((x) => x.id === target.slice(8));
    return p?.contributions ?? null;
  }
  return null;
}

export function applyAction(draft: BudgetState, a: BudgetAction): BudgetState {
  switch (a.type) {
    case "replace_state":
      return normalizeState(structuredClone(a.state));

    case "record_income": {
      const mb = ensureMonth(draft, a.month);
      const same = mb.incomeLines.find((l) => norm(l.label) === norm(a.label));
      if (same && a.mode !== "add") same.amount = a.amount;
      else mb.incomeLines.push({ id: uid(), label: a.label, amount: a.amount });
      return draft;
    }

    case "upsert": {
      const list = draft[a.collection] as unknown as { id: ID }[];
      const i = list.findIndex((x) => x.id === a.item.id);
      if (i >= 0) list[i] = { ...list[i], ...a.item };
      else list.push(a.item);
      return draft;
    }

    case "remove": {
      const list = draft[a.collection] as unknown as { id: ID }[];
      (draft as unknown as Record<string, unknown>)[a.collection] = list.filter((x) => x.id !== a.id);
      if (a.collection === "savingsProjects") draft.months.forEach((m) => delete m.allocations.projects[a.id]);
      return draft;
    }

    case "patch_profile":
      draft.profile = { ...draft.profile, ...a.patch };
      return draft;

    case "patch_month": {
      const mb = ensureMonth(draft, a.month);
      Object.assign(mb, a.patch);
      return draft;
    }

    case "set_allocation": {
      const al = ensureMonth(draft, a.month).allocations;
      const v = Math.max(0, Math.round(a.amount));
      if (a.target.kind === "envelope") al.envelopes[a.target.name] = v;
      else if (a.target.kind === "project") al.projects[a.target.id] = v;
      else al[a.target.kind] = v;
      return draft;
    }

    case "toggle_paid": {
      const mb = ensureMonth(draft, a.month);
      const has = mb.paidIds.includes(a.id);
      const want = a.paid ?? !has;
      mb.paidIds = want ? Array.from(new Set([...mb.paidIds, a.id])) : mb.paidIds.filter((x) => x !== a.id);
      return draft;
    }

    case "remember_habit": {
      const h = draft.habits.find((x) => norm(x.name) === norm(a.name) || norm(x.category) === norm(a.name));
      const obs = { date: a.date, amount: a.amount, source: a.source };
      if (h) {
        h.amount = a.amount;
        if (a.frequency) h.frequency = a.frequency;
        h.history = [...h.history, obs].slice(-24);
      } else {
        const weekly = a.frequency === "weekly" || (!a.frequency && /course/.test(norm(a.name)));
        draft.habits.push({
          id: uid(),
          name: a.name.charAt(0).toUpperCase() + a.name.slice(1),
          amount: a.amount,
          frequency: weekly ? "weekly" : "monthly",
          weekday: weekly ? 6 : weekdayOf(a.date),
          dayOfMonth: draft.profile.payDay,
          category: a.name.charAt(0).toUpperCase() + a.name.slice(1),
          history: [obs],
        });
      }
      return draft;
    }

    case "contribute": {
      const bucket = savingsBucket(draft, a.target);
      if (bucket) bucket.push({ id: uid(), date: a.date, amount: a.amount, note: a.note ?? "" });
      return draft;
    }

    case "remove_contribution": {
      const bucket = savingsBucket(draft, a.target);
      if (bucket) {
        const i = bucket.findIndex((c) => c.id === a.id);
        if (i >= 0) bucket.splice(i, 1);
      }
      return draft;
    }

    case "toggle_challenge_case": {
      if (a.n < 1 || a.n > 100) return draft;
      const c = draft.challenge;
      c.checks = c.checks.some((x) => x.n === a.n) ? c.checks.filter((x) => x.n !== a.n) : [...c.checks, { n: a.n, date: a.date }];
      return draft;
    }

    case "patch_emergency":
      draft.emergencyFund = { ...draft.emergencyFund, ...a.patch };
      return draft;

    case "patch_challenge":
      draft.challenge = { ...draft.challenge, ...a.patch };
      return draft;

    case "add_wish":
      draft.wishlist.push({
        id: uid(), item: a.item, price: a.price, addedOn: a.date, reviewOn: addDays(a.date, PAUSE_DAYS),
        decision: "pending", decidedOn: null, transferTo: null,
      });
      return draft;

    case "decide_wish": {
      const w = draft.wishlist.find((x) => x.id === a.id);
      if (!w) return draft;
      w.decision = a.decision;
      w.decidedOn = a.date;
      if (a.decision === "buy") {
        draft.expenses.push({ id: uid(), date: a.date, description: w.item, category: "Shopping", amount: w.price });
      } else {
        const target = a.transferTo ?? "emergency";
        w.transferTo = target;
        const bucket = savingsBucket(draft, target) ?? draft.emergencyFund.contributions;
        bucket.push({ id: uid(), date: a.date, amount: w.price, note: `Renoncé : ${w.item}` });
        draft.victories.push({ id: uid(), title: `J'ai renoncé à « ${w.item} » et mis l'argent de côté`, date: a.date, done: true });
      }
      return draft;
    }
  }
}

export function applyActions(state: BudgetState, actions: BudgetAction[]): BudgetState {
  let draft = normalizeState(structuredClone(state));
  for (const a of actions) draft = applyAction(draft, a);
  return draft;
}

/** Mois suivant / précédent, exporté pour l'interface */
export const nextMonth = (m: MonthKey) => addMonths(m, 1);
export const prevMonth = (m: MonthKey) => addMonths(m, -1);
