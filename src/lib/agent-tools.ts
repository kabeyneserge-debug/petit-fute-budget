/**
 * Outils structurés de l'agent IA (Tool Use / Function Calling).
 *
 * L'IA (ou le parseur local hors-ligne) produit des appels d'outils ;
 * ce module les VALIDE puis les traduit en actions métier déterministes.
 * Les montants envoyés par l'IA sont en euros ; ils sont convertis en centimes ici.
 * Aucun chiffre affiché à l'utilisateur ne vient de l'IA : la réponse est
 * recalculée par le moteur (`computeMonth`).
 */
import type { BudgetState, ISODate, MonthKey } from "./types";
import { MAX_SAVINGS_PROJECTS } from "./types";
import { applyActions, uid, type BudgetAction } from "./actions";
import {
  addDays, computeMonth, dateLabel, debtEndMonth, formatEUR, monthLabel, monthOf, PAUSE_DAYS, evaluateWish, plural,
} from "./finance-engine";

export interface ToolCall {
  name: string;
  input: Record<string, unknown>;
}

/** Consigne système de l'agent (partagée par /api/agent et l'Edge Function Supabase) */
export const AGENT_SYSTEM_PROMPT = `Tu es l'agent de saisie de « Petit Futé Budget », un assistant budget bienveillant et sans jugement.
Ta seule mission : transformer la phrase de l'utilisateur en appels d'outils structurés.
Règles :
- Appelle un outil par information financière (une phrase peut en contenir plusieurs).
- Montants en euros (nombre), jamais de calcul : le moteur de l'application calcule tout.
- Un crédit/une dépense fixe qui existe déjà dans la situation → mark_paid, sinon add_debt / add_fixed_expense.
- « essence 50 € », « courses 90 € par semaine » sans verbe au passé → remember_habit ; « j'ai payé / dépensé / fait le plein » → log_expense.
- « envie », « j'aimerais acheter », « pause 7 jours » → add_wish.
- « facture en attente », « je prévois de payer / d'acheter », « le mois prochain » → plan_expense (month = mois concerné).
- Dates au format YYYY-MM-DD, relatives à la date du jour fournie.
- Si rien n'est exploitable, ne fais aucun appel et réponds en une phrase douce pour demander une précision.
- Ne donne jamais de conseil d'investissement.`;

/* ------------------------------------------------------------------ */
/* Définitions JSON Schema (envoyées au modèle)                          */
/* ------------------------------------------------------------------ */

const money = (d: string) => ({ type: "number", description: `${d} (en euros, ex. 2500 ou 13.49)` });
const str = (d: string) => ({ type: "string", description: d });

export const AGENT_TOOLS = [
  {
    name: "record_income",
    description: "Enregistre un revenu du mois (salaire, prime, autre). Déclenche la cascade de déduction automatique.",
    input_schema: { type: "object", properties: { amount: money("Montant net reçu"), label: str("Salaire, Prime, Allocation, Autre revenu…"), month: str("Mois concerné YYYY-MM (par défaut le mois en cours)") }, required: ["amount"] },
  },
  {
    name: "add_fixed_expense",
    description: "Ajoute une dépense fixe mensuelle ou un abonnement (loyer, box, téléphone, streaming…).",
    input_schema: { type: "object", properties: { name: str("Nom"), amount: money("Montant mensuel"), day_of_month: { type: "integer", description: "Jour du prélèvement (1-31)" }, is_subscription: { type: "boolean" }, keep: { type: "boolean", description: "false si l'utilisateur veut le résilier" } }, required: ["name", "amount"] },
  },
  {
    name: "add_debt",
    description: "Ajoute un crédit ou une dette avec son échéancier. N'utiliser que si la dette n'existe pas déjà.",
    input_schema: { type: "object", properties: { name: str("Nom (Crédit auto, Prêt étudiant…)"), monthly_payment: money("Mensualité"), total_months: { type: "integer", description: "Durée totale en mois" }, months_paid: { type: "integer", description: "Mensualités déjà payées" }, initial_total: money("Montant total emprunté"), remaining_due: money("Reste dû"), day_of_month: { type: "integer" } }, required: ["name", "monthly_payment"] },
  },
  {
    name: "mark_paid",
    description: "Coche comme payé ce mois-ci une dépense fixe ou une mensualité de dette EXISTANTE (ex. « crédit auto 220 € » quand ce crédit est déjà suivi).",
    input_schema: { type: "object", properties: { name: str("Nom de la dépense ou de la dette existante") }, required: ["name"] },
  },
  {
    name: "add_annual_provision",
    description: "Ajoute une dépense annuelle à lisser (impôts, assurance, entretien auto, rentrée scolaire, santé, réparations). Elle sera provisionnée chaque mois : total ÷ 12.",
    input_schema: { type: "object", properties: { name: str("Nom"), annual_amount: money("Montant annuel"), due_month: { type: "integer", description: "Mois d'échéance 1-12" } }, required: ["name", "annual_amount"] },
  },
  {
    name: "add_gift",
    description: "Ajoute une occasion au budget cadeaux & fêtes (lissé ÷ 12).",
    input_schema: { type: "object", properties: { occasion: str("Noël, anniversaire, mariage, fête…"), person: str("Pour qui"), date: str("Date YYYY-MM-DD"), planned: money("Budget prévu"), spent: money("Déjà dépensé") }, required: ["occasion", "planned"] },
  },
  {
    name: "remember_habit",
    description: "Mémorise ou met à jour une habitude de dépense récurrente pré-réservée dès le salaire (ex. « essence 50 € », « courses 90 € par semaine »). Si l'habitude existe, son montant est remplacé.",
    input_schema: { type: "object", properties: { name: str("Essence, Courses…"), amount: money("Montant par occurrence"), frequency: { type: "string", enum: ["weekly", "monthly"] } }, required: ["name", "amount"] },
  },
  {
    name: "log_expense",
    description: "Ajoute une dépense réellement effectuée au journal (ex. « j'ai payé 45 € de courses », « cinéma 12 € »).",
    input_schema: { type: "object", properties: { description: str("Description"), amount: money("Montant"), category: str("Courses, Essence, Loisirs, Shopping, Maison, Santé, Imprévus…"), date: str("YYYY-MM-DD, par défaut aujourd'hui") }, required: ["amount", "category"] },
  },
  {
    name: "add_wish",
    description: "Place une envie d'achat dans le sas « Avant d'acheter… » : pause de 7 jours avant décision.",
    input_schema: { type: "object", properties: { item: str("Mon envie"), price: money("Prix") }, required: ["item", "price"] },
  },
  {
    name: "add_to_savings",
    description: "Enregistre un versement d'épargne vers le fonds d'urgence, un projet d'épargne ou le projet voyage.",
    input_schema: { type: "object", properties: { target: { type: "string", enum: ["emergency", "project", "travel", "weekend"] }, project_name: str("Nom du projet si target=project"), amount: money("Montant versé") }, required: ["target", "amount"] },
  },
  {
    name: "add_savings_project",
    description: "Crée un nouveau projet d'épargne (on peut en avoir autant qu'on veut).",
    input_schema: { type: "object", properties: { name: str("Nom"), target: money("Objectif"), target_date: str("Date cible YYYY-MM-DD"), why: str("Pourquoi ce projet compte pour moi") }, required: ["name", "target"] },
  },
  {
    name: "set_allocation",
    description: "Répartit une partie du reste à vivre du mois vers une enveloppe (Loisirs, Shopping, Maison, Santé, Imprévus), le fonds d'urgence, un projet, le voyage ou le défi des 100 cases.",
    input_schema: { type: "object", properties: { target: { type: "string", enum: ["envelope", "emergency", "project", "travel", "weekend", "challenge"] }, name: str("Nom de l'enveloppe ou du projet"), amount: money("Montant mensuel") }, required: ["target", "amount"] },
  },
  {
    name: "plan_expense",
    description: "Prévoit une dépense ponctuelle pour un mois donné : facture en attente, achat prévu (ex. « facture EDF 120 € le mois prochain », « je prévois d'acheter des pneus 280 € en février »).",
    input_schema: { type: "object", properties: { label: str("Libellé"), amount: money("Montant"), month: str("Mois YYYY-MM (par défaut le mois en cours ; « le mois prochain » = mois suivant)"), day_of_month: { type: "integer", description: "Jour prévu (1-31)" }, kind: { type: "string", enum: ["facture", "achat", "autre"] } }, required: ["label", "amount"] },
  },
  {
    name: "check_challenge_cases",
    description: "Coche une ou plusieurs cases du défi des 100 cases (les prochaines cases libres).",
    input_schema: { type: "object", properties: { count: { type: "integer", description: "Nombre de cases à cocher" } }, required: ["count"] },
  },
  {
    name: "add_victory",
    description: "Ajoute une victoire financière à célébrer.",
    input_schema: { type: "object", properties: { title: str("La victoire") }, required: ["title"] },
  },
  {
    name: "set_annual_goal",
    description: "Définit mon objectif financier de l'année et pourquoi il est important.",
    input_schema: { type: "object", properties: { goal: str("Objectif"), why: str("Pourquoi c'est important pour moi") }, required: ["goal"] },
  },
] as const;

/* ------------------------------------------------------------------ */
/* Validation                                                           */
/* ------------------------------------------------------------------ */

const MAX_EUR = 10_000_000;
function cents(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.replace(/\s/g, "").replace(",", ".")) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > MAX_EUR) return null;
  return Math.round(n * 100);
}
function text(v: unknown, max = 120): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function int(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}
const isDate = (v: unknown): v is ISODate => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isMonth = (v: unknown): v is MonthKey => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function findByName<T>(list: T[], name: string, get: (x: T) => string): T | undefined {
  const n = norm(name);
  if (!n) return undefined;
  return list.find((x) => norm(get(x)) === n) ?? list.find((x) => norm(get(x)).includes(n) || n.includes(norm(get(x))));
}

/* ------------------------------------------------------------------ */
/* Appels d'outils → actions métier                                     */
/* ------------------------------------------------------------------ */

export function toolCallsToActions(calls: ToolCall[], state: BudgetState, today: ISODate): { actions: BudgetAction[]; notes: string[] } {
  const month = monthOf(today);
  const actions: BudgetAction[] = [];
  const notes: string[] = [];
  let working = state;
  const push = (...as: BudgetAction[]) => { actions.push(...as); working = applyActions(working, as); };

  for (const call of calls.slice(0, 20)) {
    const i = call.input ?? {};
    switch (call.name) {
      case "record_income": {
        const amount = cents(i.amount);
        if (amount == null || amount === 0) { notes.push("Montant de revenu illisible."); break; }
        push({ type: "record_income", month: isMonth(i.month) ? i.month : month, label: cap(text(i.label)) || "Salaire", amount });
        break;
      }
      case "add_fixed_expense": {
        const amount = cents(i.amount); const name = cap(text(i.name));
        if (amount == null || !name) { notes.push("Dépense fixe incomplète."); break; }
        const existing = findByName(working.fixedExpenses, name, (f) => f.name);
        push({ type: "upsert", collection: "fixedExpenses", item: {
          id: existing?.id ?? uid(), name, amount,
          dayOfMonth: int(i.day_of_month, 1, 31) ?? existing?.dayOfMonth ?? working.profile.payDay,
          isSubscription: typeof i.is_subscription === "boolean" ? i.is_subscription : existing?.isSubscription ?? /abonnement|netflix|spotify|disney|prime|box|forfait|salle|sport|appli/i.test(name),
          keep: typeof i.keep === "boolean" ? i.keep : existing?.keep ?? true,
        } });
        break;
      }
      case "add_debt": {
        const monthly = cents(i.monthly_payment); const name = cap(text(i.name));
        if (!monthly || !name) { notes.push("Dette incomplète (nom et mensualité requis)."); break; }
        const totalMonths = int(i.total_months, 1, 600);
        const monthsPaid = int(i.months_paid, 0, 600) ?? 0;
        const initialTotal = cents(i.initial_total) ?? (totalMonths ? monthly * totalMonths : 0);
        const remainingDue = cents(i.remaining_due) ?? (totalMonths ? monthly * Math.max(0, totalMonths - monthsPaid) : 0);
        const existing = findByName(working.debts, name, (d) => d.name);
        push({ type: "upsert", collection: "debts", item: {
          id: existing?.id ?? uid(), name, initialTotal, monthlyPayment: monthly, remainingDue, monthsPaid, totalMonths,
          referenceMonth: month, dayOfMonth: int(i.day_of_month, 1, 31) ?? existing?.dayOfMonth ?? working.profile.payDay,
        } });
        if (!totalMonths && !remainingDue) notes.push(`Indique la durée ou le reste dû de « ${name} » pour que je calcule sa date de fin.`);
        break;
      }
      case "mark_paid": {
        const name = text(i.name);
        const f = findByName(working.fixedExpenses, name, (x) => x.name);
        const d = findByName(working.debts, name, (x) => x.name);
        const target = d ?? f;
        if (!target) { notes.push(`Je n'ai pas trouvé « ${name} » dans tes charges.`); break; }
        push({ type: "toggle_paid", month, id: target.id, paid: true });
        break;
      }
      case "add_annual_provision": {
        const amount = cents(i.annual_amount); const name = cap(text(i.name));
        if (!amount || !name) { notes.push("Provision annuelle incomplète."); break; }
        const existing = findByName(working.annualProvisions, name, (p) => p.name);
        push({ type: "upsert", collection: "annualProvisions", item: { id: existing?.id ?? uid(), name, annualAmount: amount, dueMonth: int(i.due_month, 1, 12) } });
        break;
      }
      case "add_gift": {
        const planned = cents(i.planned); const occasion = cap(text(i.occasion));
        if (planned == null || !occasion) { notes.push("Cadeau incomplet."); break; }
        push({ type: "upsert", collection: "giftBudgets", item: { id: uid(), occasion, person: cap(text(i.person)), date: isDate(i.date) ? i.date : null, planned, spent: cents(i.spent) ?? 0 } });
        break;
      }
      case "remember_habit": {
        const amount = cents(i.amount); const name = text(i.name);
        if (!amount || !name) { notes.push("Habitude incomplète."); break; }
        push({ type: "remember_habit", name, amount, frequency: i.frequency === "weekly" || i.frequency === "monthly" ? i.frequency : undefined, date: today, source: "ia" });
        break;
      }
      case "log_expense": {
        const amount = cents(i.amount);
        if (!amount) { notes.push("Dépense sans montant."); break; }
        const category = cap(text(i.category, 40)) || "Imprévus";
        push({ type: "upsert", collection: "expenses", item: { id: uid(), date: isDate(i.date) ? i.date : today, description: cap(text(i.description)) || category, category, amount } });
        break;
      }
      case "add_wish": {
        const price = cents(i.price); const item = cap(text(i.item));
        if (!price || !item) { notes.push("Envie incomplète (objet et prix)."); break; }
        push({ type: "add_wish", item, price, date: today });
        break;
      }
      case "add_to_savings": {
        const amount = cents(i.amount);
        if (!amount) { notes.push("Versement sans montant."); break; }
        let target: string = i.target === "travel" ? "travel" : i.target === "weekend" ? "weekend" : "emergency";
        if (i.target === "project") {
          const p = findByName(working.savingsProjects, text(i.project_name), (x) => x.name) ?? working.savingsProjects[0];
          if (!p) { notes.push("Aucun projet d'épargne trouvé : versement placé sur le fonds d'urgence."); }
          else target = `project:${p.id}`;
        }
        if (target === "travel" && !working.travelProjects.some((t) => t.kind !== "weekend")) { notes.push("Pas encore de projet voyage : versement placé sur le fonds d'urgence."); target = "emergency"; }
        if (target === "weekend" && !working.travelProjects.some((t) => t.kind === "weekend")) { notes.push("Pas encore de projet week-end : versement placé sur le fonds d'urgence."); target = "emergency"; }
        push({ type: "contribute", target, amount, date: today, note: "Saisie rapide" });
        break;
      }
      case "add_savings_project": {
        const target = cents(i.target); const name = cap(text(i.name));
        if (!target || !name) { notes.push("Projet incomplet (nom et objectif)."); break; }
        if (working.savingsProjects.length >= MAX_SAVINGS_PROJECTS) { notes.push(`Tu as déjà ${MAX_SAVINGS_PROJECTS} projets : termine ou supprime-en un pour en créer un nouveau.`); break; }
        push({ type: "upsert", collection: "savingsProjects", item: { id: uid(), name, target, targetDate: isDate(i.target_date) ? i.target_date : null, why: text(i.why, 280), contributions: [] } });
        break;
      }
      case "set_allocation": {
        const amount = cents(i.amount);
        if (amount == null) { notes.push("Répartition sans montant."); break; }
        const name = text(i.name);
        if (i.target === "envelope") {
          const env = findByName(working.profile.envelopeNames, name, (x) => x) ?? (cap(name) || "Imprévus");
          if (!working.profile.envelopeNames.includes(env)) push({ type: "patch_profile", patch: { envelopeNames: [...working.profile.envelopeNames, env] } });
          push({ type: "set_allocation", month, target: { kind: "envelope", name: env }, amount });
        } else if (i.target === "project") {
          const p = findByName(working.savingsProjects, name, (x) => x.name);
          if (!p) { notes.push(`Projet « ${name} » introuvable.`); break; }
          push({ type: "set_allocation", month, target: { kind: "project", id: p.id }, amount });
        } else if (i.target === "emergency" || i.target === "travel" || i.target === "weekend" || i.target === "challenge") {
          push({ type: "set_allocation", month, target: { kind: i.target }, amount });
        }
        break;
      }
      case "plan_expense": {
        const amount = cents(i.amount); const label = cap(text(i.label));
        if (!amount || !label) { notes.push("Dépense à prévoir incomplète (libellé et montant)."); break; }
        const kind = i.kind === "achat" || i.kind === "autre" ? i.kind : "facture";
        push({ type: "upsert", collection: "plannedExpenses", item: { id: uid(), month: isMonth(i.month) ? i.month : month, label, amount, dayOfMonth: int(i.day_of_month, 1, 31) ?? working.profile.payDay, kind, done: false } });
        break;
      }
      case "check_challenge_cases": {
        const count = int(i.count, 1, 100) ?? 1;
        const checked = new Set(working.challenge.checks.map((c) => c.n));
        const free = Array.from({ length: 100 }, (_, k) => k + 1).filter((n) => !checked.has(n)).slice(0, count);
        push(...free.map((n) => ({ type: "toggle_challenge_case" as const, n, date: today })));
        break;
      }
      case "add_victory": {
        const title = cap(text(i.title, 160));
        if (title) push({ type: "upsert", collection: "victories", item: { id: uid(), title, date: today, done: true } });
        break;
      }
      case "set_annual_goal": {
        const goal = text(i.goal, 200);
        if (goal) push({ type: "patch_profile", patch: { annualGoal: goal, ...(text(i.why) ? { annualGoalWhy: text(i.why, 280) } : {}) } });
        break;
      }
      default:
        notes.push(`Outil inconnu ignoré : ${call.name}`);
    }
  }
  return { actions, notes };
}

/* ------------------------------------------------------------------ */
/* Réponse déterministe (chiffres issus du moteur, jamais de l'IA)       */
/* ------------------------------------------------------------------ */

export function describeActions(actions: BudgetAction[], before: BudgetState, after: BudgetState, today: ISODate): string[] {
  const out: string[] = [];
  const month = monthOf(today);
  for (const a of actions) {
    switch (a.type) {
      case "record_income": out.push(`Revenu « ${a.label} » : ${formatEUR(a.amount)} pour ${monthLabel(a.month)}.`); break;
      case "toggle_paid": {
        const n = after.debts.find((d) => d.id === a.id)?.name ?? after.fixedExpenses.find((f) => f.id === a.id)?.name;
        out.push(`« ${n} » coché payé pour ${monthLabel(a.month, false)}.`); break;
      }
      case "remember_habit": {
        const prev = before.habits.find((h) => h.name.toLowerCase() === a.name.toLowerCase());
        const h = after.habits.find((x) => x.name.toLowerCase() === a.name.toLowerCase());
        const per = h?.frequency === "weekly" ? "semaine" : "mois";
        out.push(prev && prev.amount !== a.amount
          ? `Habitude mise à jour : ${h?.name} = ${formatEUR(a.amount)} par ${per} (avant : ${formatEUR(prev.amount)}). Je m'en souviendrai.`
          : `Habitude mémorisée : ${h?.name ?? a.name} = ${formatEUR(a.amount)} par ${per}, pré-réservée dès le salaire.`);
        break;
      }
      case "add_wish": out.push(`« ${a.item} » (${formatEUR(a.price)}) part en pause jusqu'au ${dateLabel(addDays(a.date, PAUSE_DAYS))} (J+7).`); break;
      case "contribute": out.push(`+${formatEUR(a.amount)} mis de côté. Chaque euro mis de côté est une promesse que tu te fais à toi-même.`); break;
      case "toggle_challenge_case": break;
      case "set_allocation": out.push(`${formatEUR(a.amount)} réservés pour ${a.target.kind === "envelope" ? `l'enveloppe ${a.target.name}` : a.target.kind === "emergency" ? "le fonds d'urgence" : a.target.kind === "travel" ? "le voyage" : a.target.kind === "weekend" ? "le week-end" : a.target.kind === "challenge" ? "le défi des 100 cases" : "ton projet"}.`); break;
      case "patch_profile": if (a.patch.annualGoal) out.push(`Objectif de l'année : « ${a.patch.annualGoal} ».`); break;
      case "upsert": {
        const it = a.item as Record<string, unknown>;
        if (a.collection === "fixedExpenses") out.push(`Dépense fixe « ${it.name} » : ${formatEUR(it.amount as number)} / mois, le ${it.dayOfMonth}.`);
        if (a.collection === "debts") {
          const d = after.debts.find((x) => x.id === it.id);
          const end = d ? debtEndMonth(d) : null;
          out.push(`Crédit « ${it.name} » : ${formatEUR(it.monthlyPayment as number)} / mois déduits automatiquement${end ? `, dernière échéance en ${monthLabel(end)}` : ""}.`);
        }
        if (a.collection === "annualProvisions") out.push(`Dépense annuelle « ${it.name} » (${formatEUR(it.annualAmount as number)}) lissée sur 12 mois.`);
        if (a.collection === "giftBudgets") out.push(`Cadeau « ${it.occasion}${it.person ? ` – ${it.person}` : ""} » : ${formatEUR(it.planned as number)} prévus, lissés ÷ 12.`);
        if (a.collection === "expenses") out.push(`Dépense notée : ${it.description} ${formatEUR(it.amount as number)} (${it.category}).`);
        if (a.collection === "savingsProjects") out.push(`Nouveau projet « ${it.name} » : objectif ${formatEUR(it.target as number)}.`);
        if (a.collection === "victories") out.push(`Victoire ajoutée : « ${it.title} ». Célèbre-la !`);
        if (a.collection === "plannedExpenses") out.push(`${it.kind === "achat" ? "Achat prévu" : it.kind === "facture" ? "Facture à prévoir" : "Dépense prévue"} : « ${it.label} » ${formatEUR(it.amount as number)} en ${monthLabel(it.month as string)}, le ${it.dayOfMonth}.`);
        break;
      }
      default: break;
    }
  }
  const cases = actions.filter((a) => a.type === "toggle_challenge_case").length;
  if (cases) out.push(`${plural(cases, "case cochée", "cases cochées")} dans le défi des 100 cases.`);

  // Avis sur les envies ajoutées
  for (const a of actions) if (a.type === "add_wish") {
    const ev = evaluateWish(after, { item: a.item, price: a.price }, today);
    out.push(ev.lines[0] ?? "", ev.message);
  }

  const b = computeMonth(before, month, today);
  const r = computeMonth(after, month, today);
  if (r.income > 0) {
    out.push(r.resteARepartir !== b.resteARepartir
      ? `Reste à répartir en ${monthLabel(month, false)} : ${formatEUR(r.resteARepartir)} (avant : ${formatEUR(b.resteARepartir)}).`
      : `Reste à répartir en ${monthLabel(month, false)} : ${formatEUR(r.resteARepartir)}.`);
  }
  return out.filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Résumé compact de la situation pour le modèle (pas de données brutes) */
/* ------------------------------------------------------------------ */

export function summarizeForAgent(state: BudgetState, today: ISODate) {
  const month = monthOf(today);
  const r = computeMonth(state, month, today);
  const e = (c: number) => Math.round(c) / 100;
  return {
    aujourdhui: today,
    mois: month,
    enveloppes: state.profile.envelopeNames,
    revenus_du_mois: e(r.income),
    depenses_fixes: state.fixedExpenses.map((f) => ({ nom: f.name, montant: e(f.amount) })),
    dettes: state.debts.map((d) => ({ nom: d.name, mensualite: e(d.monthlyPayment) })),
    habitudes: state.habits.map((h) => ({ nom: h.name, montant: e(h.amount), frequence: h.frequency })),
    projets: state.savingsProjects.map((p) => p.name),
    voyage: state.travelProjects.find((t) => t.kind !== "weekend")?.destination ?? null,
    week_end: state.travelProjects.find((t) => t.kind === "weekend")?.destination ?? null,
    depenses_prevues: (state.plannedExpenses ?? []).filter((p) => p.month >= month).map((p) => ({ libelle: p.label, mois: p.month, montant: e(p.amount) })),
    envies_en_pause: state.wishlist.filter((w) => w.decision === "pending").map((w) => w.item),
  };
}
