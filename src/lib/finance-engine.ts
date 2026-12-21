/**
 * Petit Futé Budget — MOTEUR DE CALCUL DÉTERMINISTE EN CASCADE
 *
 * Aucune IA ici : uniquement des fonctions pures, testées, qui travaillent en
 * centimes entiers. L'agent IA interprète le langage naturel ; ce moteur fait
 * TOUS les calculs.
 *
 * Cascade d'un mois :
 *   1. Revenus du mois
 *   2. − Dépenses fixes & abonnements
 *   3. − Mensualités des dettes actives (échéancier, clôture automatique)
 *   4. − Provisions annuelles lissées (Total ÷ 12) − Budget cadeaux lissé (Total ÷ 12)
 *      = RESTE À VIVRE
 *   5. − Habitudes mémorisées pré-réservées (essence, courses…)
 *      = RESTE À RÉPARTIR (« reste à vivre libre »)
 *   6. − Répartition : enveloppes, fonds d'urgence, projets d'épargne, voyage, défi 100 cases
 *      = NON RÉPARTI (objectif : 0 €, chaque euro a une mission)
 */
import type {
  BudgetState, Cents, Contribution, Debt, ISODate, MonthKey, MonthlyBudget,
  RecurringHabit, SavingsProject, TravelProject, WishItem, Allocations,
} from "./types";

/* ------------------------------------------------------------------ */
/* Dates (calendrier local, sans fuseau horaire)                        */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseISODate(s: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}
export function monthOf(date: ISODate): MonthKey {
  return date.slice(0, 7);
}
export function parseMonth(m: MonthKey): { y: number; m: number } {
  const [y, mo] = m.split("-").map(Number);
  return { y, m: mo };
}
export function addMonths(month: MonthKey, n: number): MonthKey {
  const { y, m } = parseMonth(month);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}
/** Nombre de mois de `a` vers `b` (b − a) */
export function monthDiff(a: MonthKey, b: MonthKey): number {
  const A = parseMonth(a), B = parseMonth(b);
  return (B.y - A.y) * 12 + (B.m - A.m);
}
export function daysInMonth(month: MonthKey): number {
  const { y, m } = parseMonth(month);
  return new Date(y, m, 0).getDate();
}
export function dateInMonth(month: MonthKey, day: number): ISODate {
  return `${month}-${pad(Math.min(Math.max(1, Math.round(day)), daysInMonth(month)))}`;
}
export function addDays(date: ISODate, n: number): ISODate {
  const { y, m, d } = parseISODate(date);
  return toISODate(new Date(y, m - 1, d + n));
}
export function daysBetween(a: ISODate, b: ISODate): number {
  const A = parseISODate(a), B = parseISODate(b);
  return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 86_400_000);
}
export function weekdayOf(date: ISODate): number {
  const { y, m, d } = parseISODate(date);
  return new Date(y, m - 1, d).getDay();
}

/* ------------------------------------------------------------------ */
/* Arithmétique exacte en centimes                                      */
/* ------------------------------------------------------------------ */

export const sum = (xs: Cents[]) => xs.reduce((a, b) => a + b, 0);
/** Accord simple : plural(2, "envie") → « 2 envies » */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n > 1 ? many : word}`;
export const euros = (e: number): Cents => Math.round(e * 100);

/** Division entière arrondie au centime supérieur (pour « à mettre de côté par mois ») */
export function ceilDiv(total: Cents, parts: number): Cents {
  if (parts <= 0) return total;
  return Math.ceil(total / parts);
}

/**
 * Répartit `total` en `parts` mensualités entières dont la somme est EXACTEMENT `total`
 * (méthode du plus fort reste). Ex. 1 000,00 € ÷ 12 → 4 × 83,34 € + 8 × 83,33 € = 1 000,00 €.
 */
export function splitEvenly(total: Cents, parts = 12): Cents[] {
  const base = Math.floor(total / parts);
  const rest = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Mensualité de lissage pour un mois donné (janvier = index 0) */
export function smoothedMonthly(annualTotal: Cents, month: MonthKey): Cents {
  return splitEvenly(annualTotal, 12)[parseMonth(month).m - 1];
}

export function pct(part: Cents, total: Cents): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((part * 100) / total)));
}
/** Jalons de jauge atteints : 25 / 50 / 75 / 100 % */
export function milestones(percent: number): number[] {
  return [25, 50, 75, 100].filter((m) => percent >= m);
}

/* ------------------------------------------------------------------ */
/* Mois budgétaire                                                      */
/* ------------------------------------------------------------------ */

export function emptyAllocations(): Allocations {
  return { envelopes: {}, emergency: 0, projects: {}, travel: 0, challenge: 0 };
}

export function getMonth(state: BudgetState, month: MonthKey): MonthlyBudget | undefined {
  return state.months.find((m) => m.month === month);
}

export function monthIncome(state: BudgetState, month: MonthKey): Cents {
  return sum(getMonth(state, month)?.incomeLines.map((l) => l.amount) ?? []);
}

/** Dernier revenu connu avant `month` (pour les projections des mois futurs) */
export function lastKnownIncome(state: BudgetState, month: MonthKey): Cents {
  const past = state.months
    .filter((m) => m.month < month && sum(m.incomeLines.map((l) => l.amount)) > 0)
    .sort((a, b) => (a.month < b.month ? 1 : -1));
  return past.length ? sum(past[0].incomeLines.map((l) => l.amount)) : 0;
}

/** Répartition du mois ; à défaut, celle du dernier mois renseigné (reconduite automatiquement) */
export function effectiveAllocations(state: BudgetState, month: MonthKey): Allocations {
  const mb = getMonth(state, month);
  if (mb) return mb.allocations;
  const prev = state.months.filter((m) => m.month < month).sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  return prev ? prev.allocations : emptyAllocations();
}

/** « Mois n° 1 à 12 » du cahier : compté depuis le premier mois du cahier, puis recommence */
export function monthNumber(state: BudgetState, month: MonthKey): number {
  const first = state.profile.startMonth ?? [...state.months].map((m) => m.month).sort()[0] ?? month;
  const diff = monthDiff(first, month);
  return (((diff % 12) + 12) % 12) + 1;
}

export const MONTH_QUOTES = [
  "Chaque euro mis de côté est une promesse que tu te fais à toi-même.",
  "Ce n'est pas ce que tu gagnes qui compte, c'est ce que tu décides de garder.",
  "Un budget n'est pas une prison, c'est une carte pour aller où tu veux.",
  "Petit à petit, tes économies deviennent tes libertés.",
  "Dépenser en conscience, c'est aussi prendre soin de toi.",
  "Tu n'as pas besoin d'en faire plus, juste d'y voir plus clair.",
  "Célèbre chaque objectif atteint, même le plus petit.",
  "Ton futur toi te remercie à chaque euro mis de côté.",
  "La sérénité commence quand on connaît ses chiffres.",
  "Un mois imparfait est un mois dont tu apprends quelque chose.",
  "Chaque projet épargné est un rêve qui prend forme.",
  "Tu construis, mois après mois, une vie plus libre et plus douce.",
];

/** Contributions d'épargne du mois, par projet (« Épargne du mois : Projet / Montant ») */
export function monthSavingsLines(state: BudgetState, month: MonthKey) {
  const inM = (c: Contribution) => monthOf(c.date) === month;
  const lines: { label: string; amount: Cents }[] = [];
  const ef = sum(state.emergencyFund.contributions.filter(inM).map((c) => c.amount));
  if (ef) lines.push({ label: "Fonds d'urgence", amount: ef });
  for (const p of state.savingsProjects) { const v = sum(p.contributions.filter(inM).map((c) => c.amount)); if (v) lines.push({ label: p.name, amount: v }); }
  for (const t of state.travelProjects) { const v = sum(t.contributions.filter(inM).map((c) => c.amount)); if (v) lines.push({ label: `${t.kind === "weekend" ? "Week-end" : "Voyage"} ${t.destination}`, amount: v }); }
  const cases = state.challenge.checks.filter((c) => monthOf(c.date) === month).length;
  if (cases) lines.push({ label: `Défi des 100 cases (${cases} case${cases > 1 ? "s" : ""})`, amount: cases * state.challenge.caseValue });
  return lines;
}

export function allocationTotal(a: Allocations): Cents {
  return sum(Object.values(a.envelopes)) + a.emergency + sum(Object.values(a.projects)) + a.travel + (a.weekend ?? 0) + a.challenge;
}

/* ------------------------------------------------------------------ */
/* Dettes & échéanciers                                                 */
/* ------------------------------------------------------------------ */

export interface DebtStatus {
  id: string;
  name: string;
  /** Numéro de la mensualité de ce mois (1 = première) */
  installmentIndex: number;
  totalMonths: number | null;
  active: boolean;
  installment: Cents;
  remainingBefore: Cents;
  remainingAfter: Cents;
  monthsPaidAfter: number;
  endMonth: MonthKey | null;
  closesThisMonth: boolean;
  finished: boolean;
  progressPct: number;
}

export function debtEndMonth(d: Debt): MonthKey | null {
  const candidates: number[] = [];
  if (d.totalMonths != null) candidates.push(d.totalMonths - d.monthsPaid);
  if (d.remainingDue > 0 && d.monthlyPayment > 0) candidates.push(Math.ceil(d.remainingDue / d.monthlyPayment));
  if (!candidates.length) return null;
  const left = Math.min(...candidates);
  if (left <= 0) return addMonths(d.referenceMonth, -1);
  return addMonths(d.referenceMonth, left - 1);
}

/**
 * Tant que mois_payés < durée_totale, la mensualité est due ce mois-ci.
 * Arrivée au terme, la dette se clôture et libère sa mensualité.
 */
export function debtStatus(d: Debt, month: MonthKey): DebtStatus {
  const elapsed = monthDiff(d.referenceMonth, month);
  const index = d.monthsPaid + elapsed + 1;
  const endMonth = debtEndMonth(d);
  const finished = endMonth != null && month > endMonth;
  const started = index >= 1;
  const active = started && !finished;
  const remainingBefore = d.remainingDue > 0
    ? Math.max(0, d.remainingDue - Math.max(0, elapsed) * d.monthlyPayment)
    : 0;
  const installment = active
    ? (d.remainingDue > 0 ? Math.min(d.monthlyPayment, remainingBefore) : d.monthlyPayment)
    : 0;
  const remainingAfter = Math.max(0, remainingBefore - installment);
  const monthsPaidAfter = d.totalMonths != null ? Math.min(d.totalMonths, Math.max(0, index)) : Math.max(0, index);
  const total = d.initialTotal || (d.totalMonths ? d.totalMonths * d.monthlyPayment : 0);
  const progressPct = d.totalMonths
    ? pct(monthsPaidAfter, d.totalMonths)
    : total > 0 ? pct(total - remainingAfter, total) : 0;
  return {
    id: d.id, name: d.name, installmentIndex: index, totalMonths: d.totalMonths,
    active, installment, remainingBefore, remainingAfter, monthsPaidAfter,
    endMonth, closesThisMonth: active && endMonth === month, finished: finished || (!active && started),
    progressPct: finished ? 100 : progressPct,
  };
}

/* ------------------------------------------------------------------ */
/* Habitudes mémorisées (essence, courses…)                             */
/* ------------------------------------------------------------------ */

export function habitOccurrences(h: RecurringHabit, month: MonthKey): ISODate[] {
  if (h.frequency === "monthly") return [dateInMonth(month, h.dayOfMonth)];
  const out: ISODate[] = [];
  for (let day = 1; day <= daysInMonth(month); day++) {
    const date = dateInMonth(month, day);
    if (weekdayOf(date) === h.weekday) out.push(date);
  }
  return out;
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

export function expenseMatchesHabit(category: string, h: RecurringHabit): boolean {
  const c = norm(category);
  return c === norm(h.category) || c === norm(h.name);
}

export interface HabitReport {
  id: string;
  name: string;
  amount: Cents;
  frequency: RecurringHabit["frequency"];
  occurrences: ISODate[];
  planned: Cents;
  spent: Cents;
  gap: Cents; // prévu − dépensé (positif = économie)
  weeks: { label: string; planned: Cents; spent: Cents; gap: Cents }[];
}

const WEEK_CHUNKS = [[1, 7], [8, 14], [15, 21], [22, 28], [29, 31]] as const;

export function habitReport(state: BudgetState, h: RecurringHabit, month: MonthKey): HabitReport {
  const occurrences = habitOccurrences(h, month);
  const expenses = state.expenses.filter((e) => monthOf(e.date) === month && expenseMatchesHabit(e.category, h));
  const planned = h.amount * occurrences.length;
  const spent = sum(expenses.map((e) => e.amount));
  const dim = daysInMonth(month);
  const weeks = WEEK_CHUNKS.filter(([a]) => a <= dim).map(([a, b], i) => {
    const inChunk = (d: ISODate) => { const day = parseISODate(d).d; return day >= a && day <= Math.min(b, dim); };
    const p = h.amount * occurrences.filter(inChunk).length;
    const s = sum(expenses.filter((e) => inChunk(e.date)).map((e) => e.amount));
    return { label: `Sem. ${i + 1}`, planned: p, spent: s, gap: p - s };
  });
  return { id: h.id, name: h.name, amount: h.amount, frequency: h.frequency, occurrences, planned, spent, gap: planned - spent, weeks };
}

/**
 * Mémoire IA : propose d'ajuster une habitude quand les 3 derniers mois constatés
 * s'écartent de plus de 10 % du montant prévu.
 */
export function habitSuggestions(state: BudgetState, month: MonthKey) {
  const out: { habitId: string; name: string; current: Cents; suggested: Cents; message: string }[] = [];
  for (const h of state.habits) {
    const months = [1, 2, 3].map((k) => addMonths(month, -k));
    const reports = months.map((m) => habitReport(state, h, m)).filter((r) => r.spent > 0);
    if (reports.length < 3) continue;
    const avgPerOcc = Math.round(sum(reports.map((r) => r.spent)) / sum(reports.map((r) => r.occurrences.length)));
    if (Math.abs(avgPerOcc - h.amount) * 10 > h.amount) {
      out.push({
        habitId: h.id, name: h.name, current: h.amount, suggested: avgPerOcc,
        message: `Ces 3 derniers mois, « ${h.name} » tourne autour de ${formatEUR(avgPerOcc)} par ${h.frequency === "weekly" ? "semaine" : "mois"}. On ajuste ?`,
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Épargne : fonds d'urgence, projets, voyage, défi 100 cases           */
/* ------------------------------------------------------------------ */

export const savedOf = (cs: Contribution[]) => sum(cs.map((c) => c.amount));

export function essentialsPerMonth(state: BudgetState, month: MonthKey): Cents {
  if (state.emergencyFund.essentialsOverride != null) return state.emergencyFund.essentialsOverride;
  const fixed = sum(state.fixedExpenses.map((f) => f.amount));
  const debts = sum(state.debts.map((d) => debtStatus(d, month).installment));
  const habits = sum(state.habits.map((h) => h.amount * habitOccurrences(h, month).length));
  const provisions = smoothedMonthly(sum(state.annualProvisions.map((p) => p.annualAmount)), month);
  return fixed + debts + habits + provisions;
}

export function emergencyReport(state: BudgetState, month: MonthKey, monthlyAllocation: Cents) {
  const ef = state.emergencyFund;
  const essentials = essentialsPerMonth(state, month);
  const target = essentials * ef.targetMonths;
  const saved = savedOf(ef.contributions);
  const percent = pct(saved, target);
  const remaining = Math.max(0, target - saved);
  return {
    essentials, targetMonths: ef.targetMonths, target, saved, remaining, percent,
    milestones: milestones(percent),
    /** Nombre de mois de dépenses essentielles déjà couverts (au dixième) */
    monthsCovered: essentials > 0 ? Math.floor((saved * 10) / essentials) / 10 : 0,
    monthsToGoal: monthlyAllocation > 0 ? Math.ceil(remaining / monthlyAllocation) : null,
    history: [...ef.contributions].sort((a, b) => (a.date < b.date ? 1 : -1)),
  };
}

export function projectReport(p: SavingsProject, month: MonthKey) {
  const saved = savedOf(p.contributions);
  const remaining = Math.max(0, p.target - saved);
  const monthsLeft = p.targetDate ? monthDiff(month, monthOf(p.targetDate)) + 1 : null;
  const monthlyNeeded = monthsLeft != null && monthsLeft > 0 ? ceilDiv(remaining, monthsLeft) : null;
  const percent = pct(saved, p.target);
  return {
    id: p.id, name: p.name, why: p.why, target: p.target, targetDate: p.targetDate,
    saved, remaining, monthsLeft, monthlyNeeded, percent, milestones: milestones(percent),
    late: monthsLeft != null && monthsLeft <= 0 && remaining > 0,
  };
}

export function travelReport(t: TravelProject, month: MonthKey) {
  const budget = sum(t.lines.map((l) => l.planned));
  const actual = sum(t.lines.map((l) => l.actual));
  const saved = savedOf(t.contributions);
  const remaining = Math.max(0, budget - saved);
  // On épargne jusqu'au mois précédant le départ
  const monthsLeft = t.departureDate ? Math.max(0, monthDiff(month, monthOf(t.departureDate))) : null;
  const monthlyNeeded = monthsLeft ? ceilDiv(remaining, monthsLeft) : monthsLeft === 0 ? remaining : null;
  const percent = pct(saved, budget);
  return {
    id: t.id, kind: t.kind ?? "voyage", destination: t.destination, budget, actual, saved, remaining, monthsLeft, monthlyNeeded,
    percent, milestones: milestones(percent),
    perTraveler: t.travelers > 0 ? Math.ceil(budget / t.travelers) : budget,
    perDay: t.durationDays > 0 ? Math.ceil(budget / t.durationDays) : budget,
    lines: t.lines.map((l) => ({ ...l, gap: l.planned - l.actual })),
  };
}

export function challengeReport(state: BudgetState) {
  const c = state.challenge;
  const checked = new Set(c.checks.map((x) => x.n));
  const total = 100 * c.caseValue;
  const saved = checked.size * c.caseValue;
  const percent = checked.size; // 1 case = 1 %
  return { caseValue: c.caseValue, total, saved, count: checked.size, checked, percent, milestones: milestones(percent) };
}

/* ------------------------------------------------------------------ */
/* LA CASCADE DU MOIS                                                    */
/* ------------------------------------------------------------------ */

export function computeMonth(state: BudgetState, month: MonthKey, today: ISODate) {
  const mb = getMonth(state, month);
  const allocations = effectiveAllocations(state, month);
  const paid = new Set(mb?.paidIds ?? []);

  // 1. Revenus
  const incomeRecorded = monthIncome(state, month);
  const incomeProjected = incomeRecorded > 0 ? incomeRecorded : lastKnownIncome(state, month);
  const income = incomeRecorded;

  // 2. Fixes & abonnements
  const fixedLines = state.fixedExpenses
    .map((f) => ({ ...f, paid: paid.has(f.id) }))
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  const fixed = sum(fixedLines.map((f) => f.amount));
  const toCancel = fixedLines.filter((f) => !f.keep);

  // 3. Dettes actives (déduites automatiquement tant que l'échéancier court)
  const debtLines = state.debts.map((d) => ({ ...debtStatus(d, month), dayOfMonth: d.dayOfMonth, paid: paid.has(d.id), monthlyPayment: d.monthlyPayment }));
  const debts = sum(debtLines.map((d) => d.installment));
  const debtsRemaining = sum(debtLines.map((d) => d.remainingBefore));
  const freedThisMonth = state.debts
    .filter((d) => debtEndMonth(d) === addMonths(month, -1))
    .map((d) => ({ id: d.id, name: d.name, amount: d.monthlyPayment }));

  // 4. Provisions annuelles & cadeaux lissés (Total ÷ 12)
  const provisionsAnnual = sum(state.annualProvisions.map((p) => p.annualAmount));
  const provisions = smoothedMonthly(provisionsAnnual, month);
  const giftsAnnual = sum(state.giftBudgets.map((g) => g.planned));
  const gifts = smoothedMonthly(giftsAnnual, month);
  const giftsSpent = sum(state.giftBudgets.map((g) => g.spent));

  // 4 bis. Dépenses ponctuelles prévues pour ce mois (factures en attente, achats prévus)
  const plannedLines = (state.plannedExpenses ?? []).filter((p) => p.month === month).sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  const planned = sum(plannedLines.map((p) => p.amount));

  const resteAVivre = income - fixed - debts - provisions - gifts - planned;

  // 5. Habitudes pré-réservées
  const habitLines = state.habits.map((h) => habitReport(state, h, month));
  const habits = sum(habitLines.map((h) => h.planned));

  const priorities = fixed + debts + provisions + gifts + planned + habits;
  const resteARepartir = income - priorities;

  // 6. Répartition
  const allocated = allocationTotal(allocations);
  const unallocated = resteARepartir - allocated;

  // Dépenses libres du journal (hors habitudes) par enveloppe
  const monthExpenses = state.expenses.filter((e) => monthOf(e.date) === month);
  const freeExpenses = monthExpenses.filter((e) => !state.habits.some((h) => expenseMatchesHabit(e.category, h)));
  const envelopeNames = Array.from(new Set([...state.profile.envelopeNames, ...Object.keys(allocations.envelopes)]));
  const envelopes = envelopeNames.map((name) => {
    const budget = allocations.envelopes[name] ?? 0;
    const spent = sum(freeExpenses.filter((e) => norm(e.category) === norm(name)).map((e) => e.amount));
    return { name, budget, spent, remaining: budget - spent, percent: pct(spent, budget) };
  });
  const otherSpent = sum(freeExpenses.filter((e) => !envelopeNames.some((n) => norm(n) === norm(e.category))).map((e) => e.amount));
  const variableSpent = sum(monthExpenses.map((e) => e.amount));

  // Épargne
  const emergency = emergencyReport(state, month, allocations.emergency);
  const projects = state.savingsProjects.map((p) => ({ ...projectReport(p, month), allocation: allocations.projects[p.id] ?? 0 }));
  const travels = state.travelProjects.map((t) => travelReport(t, month));
  const challenge = challengeReport(state);
  // Prévision (mois futur ou salaire pas encore saisi) : on part du dernier salaire connu
  const isForecast = incomeRecorded === 0 && incomeProjected > 0;
  const forecast = {
    isForecast,
    income: incomeProjected,
    resteAVivre: incomeProjected - fixed - debts - provisions - gifts - planned,
    resteARepartir: incomeProjected - priorities,
    unallocated: incomeProjected - priorities - allocated,
  };

  const savingsTotal = emergency.saved + sum(projects.map((p) => p.saved)) + sum(travels.map((t) => t.saved)) + challenge.saved;

  // Messages bienveillants
  const alerts: { tone: "info" | "attention" | "bravo"; text: string }[] = [];
  if (income === 0 && incomeProjected > 0 && month > monthOf(today))
    alerts.push({ tone: "info", text: `Mois à venir : tout est prévu avec ton dernier salaire (${formatEUR(incomeProjected)}). Ajoute tes factures en attente et tes achats prévus.` });
  else if (income === 0) alerts.push({ tone: "info", text: "Ajoute ton salaire du mois : tout le reste se calcule tout seul." });
  if (income > 0 && resteARepartir < 0)
    alerts.push({ tone: "attention", text: `Tes charges prioritaires dépassent tes revenus de ${formatEUR(-resteARepartir)}. Pas de panique : on regarde ensemble ce qui peut bouger.` });
  if (income > 0 && unallocated < 0)
    alerts.push({ tone: "attention", text: `Tu as réparti ${formatEUR(-unallocated)} de plus que ton reste à vivre. On ajuste une enveloppe ?` });
  if (income > 0 && unallocated > 0)
    alerts.push({ tone: "info", text: `Il reste ${formatEUR(unallocated)} à répartir : donne une mission à chaque euro.` });
  if (income > 0 && unallocated === 0 && resteARepartir >= 0)
    alerts.push({ tone: "bravo", text: "Chaque euro a une mission ce mois-ci. Bravo !" });
  for (const f of freedThisMonth) alerts.push({ tone: "bravo", text: `« ${f.name} » est terminé : ${formatEUR(f.amount)} libérés chaque mois !` });
  for (const d of debtLines.filter((x) => x.closesThisMonth)) alerts.push({ tone: "bravo", text: `Dernière mensualité pour « ${d.name} » ce mois-ci.` });
  if (toCancel.length)
    alerts.push({ tone: "info", text: `${plural(toCancel.length, "abonnement")} à résilier : ${formatEUR(sum(toCancel.map((t) => t.amount)))} récupérables chaque mois.` });
  const ready = state.wishlist.filter((w) => w.decision === "pending" && w.reviewOn <= today);
  if (ready.length) alerts.push({ tone: "info", text: ready.length === 1 ? `« ${ready[0].item} » a fini sa pause de 7 jours : c'est le moment de décider.` : `${ready.length} envies ont fini leur pause de 7 jours : c'est le moment de décider.` });

  return {
    month, today, income, incomeRecorded: incomeRecorded > 0, incomeProjected,
    fixed, fixedLines, toCancel, planned, plannedLines, forecast,
    debts, debtLines, debtsRemaining, freedThisMonth,
    provisions, provisionsAnnual, gifts, giftsAnnual, giftsSpent,
    resteAVivre, habits, habitLines, priorities, resteARepartir,
    allocations, allocated, unallocated,
    envelopes, otherSpent, variableSpent, freeExpenses,
    emergency, projects, travels, challenge, savingsTotal,
    /** Photo de situation */
    photo: {
      revenus: income,
      depensesFixes: fixed + provisions + gifts + planned,
      depensesVariables: habits + sum(envelopes.map((e) => e.budget)),
      depensesVariablesConstatees: variableSpent,
      epargneActuelle: savingsTotal,
      dettesARembourser: debtsRemaining,
      mensualitesDettes: debts,
      resteAVivre,
    },
    alerts,
  };
}

export type MonthReport = ReturnType<typeof computeMonth>;

/* ------------------------------------------------------------------ */
/* MENU PRINCIPAL : les 6 chiffres de l'écran d'ouverture               */
/* ------------------------------------------------------------------ */

/**
 * Les 6 cartes du menu principal, tirées de la cascade du mois (aucun calcul
 * en double : tout vient de computeMonth, donc tout se recalcule ensemble).
 *   Reste à vivre = Revenus − Dépenses fixes (fixes + annuel ÷ 12 + cadeaux ÷ 12 + prévus) − Mensualités des dettes
 * Les dépenses variables se paient ensuite avec ce reste à vivre :
 *   Encore disponible = Reste à vivre − Dépensé (journal du mois)
 * Mois futur ou salaire pas encore saisi : prévision avec le dernier salaire connu.
 */
export function mainMenu(r: MonthReport) {
  const fc = r.forecast;
  const revenus = fc.isForecast ? fc.income : r.income;
  const resteAVivre = fc.isForecast ? fc.resteAVivre : r.resteAVivre;
  return {
    month: r.month,
    isForecast: fc.isForecast,
    revenus,
    depensesFixes: { total: r.photo.depensesFixes, fixes: r.fixed, annuel: r.provisions, cadeaux: r.gifts, prevues: r.planned },
    depensesVariables: {
      prevu: r.photo.depensesVariables,
      habitudes: r.habits,
      enveloppes: sum(r.envelopes.map((e) => e.budget)),
      depense: r.variableSpent,
      reste: r.photo.depensesVariables - r.variableSpent,
    },
    epargne: {
      total: r.savingsTotal,
      urgence: r.emergency.saved,
      projets: sum(r.projects.map((p) => p.saved)),
      voyages: sum(r.travels.map((t) => t.saved)),
      defi: r.challenge.saved,
    },
    dettes: { restant: r.debtsRemaining, mensualites: r.debts, enCours: r.debtLines.filter((d) => d.active).length },
    resteAVivre,
    encoreDisponible: resteAVivre - r.variableSpent,
  };
}

export type MainMenu = ReturnType<typeof mainMenu>;

/* ------------------------------------------------------------------ */
/* Calendrier financier & solde prévisionnel jour par jour              */
/* ------------------------------------------------------------------ */

export type CalendarKind = "income" | "debit" | "event";
export interface CalendarEvent {
  kind: CalendarKind;
  label: string;
  amount: Cents; // signé : + revenu, − débit, 0 pour un événement
  projected?: boolean;
}
export interface CalendarDay {
  date: ISODate;
  day: number;
  events: CalendarEvent[];
  balance: Cents;
  isToday: boolean;
  isPast: boolean;
}

export function computeCalendar(state: BudgetState, month: MonthKey, today: ISODate) {
  const report = computeMonth(state, month, today);
  const mb = getMonth(state, month);
  const dim = daysInMonth(month);
  const byDay: CalendarEvent[][] = Array.from({ length: dim + 1 }, () => []);
  const at = (date: ISODate, ev: CalendarEvent) => { if (monthOf(date) === month) byDay[parseISODate(date).d].push(ev); };
  const payDate = dateInMonth(month, state.profile.payDay);

  // Revenus (pastille vert sauge)
  if (mb && report.income > 0) mb.incomeLines.forEach((l) => at(payDate, { kind: "income", label: l.label, amount: l.amount }));
  else if (report.incomeProjected > 0) at(payDate, { kind: "income", label: "Salaire (prévision)", amount: report.incomeProjected, projected: true });

  // Mises de côté le jour de paie
  const savingsTransfer = report.allocations.emergency + sum(Object.values(report.allocations.projects)) + report.allocations.travel + (report.allocations.weekend ?? 0) + report.allocations.challenge;
  if (report.provisions + report.gifts > 0) at(payDate, { kind: "debit", label: "Provisions ÷ 12 (annuel & cadeaux)", amount: -(report.provisions + report.gifts) });
  if (savingsTransfer > 0) at(payDate, { kind: "debit", label: "Virement épargne (fonds, projets, voyage, défi)", amount: -savingsTransfer });

  // Prélèvements fixes & crédits (pastille corail)
  state.fixedExpenses.forEach((f) => at(dateInMonth(month, f.dayOfMonth), { kind: "debit", label: f.name, amount: -f.amount }));
  report.debtLines.filter((d) => d.active).forEach((d) => at(dateInMonth(month, d.dayOfMonth), { kind: "debit", label: `${d.name} (${d.installmentIndex}${d.totalMonths ? `/${d.totalMonths}` : ""})`, amount: -d.installment }));

  // Dépenses ponctuelles prévues (factures en attente, achats)
  report.plannedLines.forEach((p) => at(dateInMonth(month, p.dayOfMonth), { kind: "debit", label: `${p.kind === "facture" ? "Facture" : p.kind === "achat" ? "Achat prévu" : "Prévu"} : ${p.label}`, amount: -p.amount, projected: !p.done }));

  // Habitudes pré-réservées
  state.habits.forEach((h) => habitOccurrences(h, month).forEach((date) => at(date, { kind: "debit", label: h.name, amount: -h.amount, projected: true })));

  // Dépenses libres réellement saisies
  report.freeExpenses.forEach((e) => at(e.date, { kind: "debit", label: e.description || e.category, amount: -e.amount }));

  // Événements de vie (pastille bleu ardoise)
  state.wishlist.filter((w) => w.decision === "pending").forEach((w) => at(w.reviewOn, { kind: "event", label: `Fin de pause : ${w.item}`, amount: 0 }));
  state.giftBudgets.filter((g) => g.date).forEach((g) => at(g.date as ISODate, { kind: "event", label: `${g.occasion}${g.person ? ` – ${g.person}` : ""}`, amount: 0 }));
  state.travelProjects.filter((t) => t.departureDate).forEach((t) => at(t.departureDate as ISODate, { kind: "event", label: `${t.kind === "weekend" ? "Week-end" : "Départ"} : ${t.destination}`, amount: 0 }));
  state.savingsProjects.filter((p) => p.targetDate).forEach((p) => at(p.targetDate as ISODate, { kind: "event", label: `Objectif : ${p.name}`, amount: 0 }));
  state.annualProvisions.filter((p) => p.dueMonth === parseMonth(month).m).forEach((p) => at(dateInMonth(month, 1), { kind: "event", label: `Échéance annuelle : ${p.name}`, amount: 0 }));
  report.debtLines.filter((d) => d.closesThisMonth).forEach((d) => at(dateInMonth(month, d.dayOfMonth), { kind: "event", label: `Dernière échéance : ${d.name}`, amount: 0 }));

  let balance = mb?.openingBalance ?? 0;
  const days: CalendarDay[] = [];
  for (let d = 1; d <= dim; d++) {
    const date = dateInMonth(month, d);
    balance += sum(byDay[d].map((e) => e.amount));
    days.push({ date, day: d, events: byDay[d], balance, isToday: date === today, isPast: date < today });
  }
  const lowest = days.reduce((lo, d) => (d.balance < lo.balance ? d : lo), days[0]);
  return {
    month, days, openingBalance: mb?.openingBalance ?? 0, endBalance: balance,
    lowest: { date: lowest.date, balance: lowest.balance },
    firstWeekday: (weekdayOf(dateInMonth(month, 1)) + 6) % 7, // 0 = lundi
  };
}

/* ------------------------------------------------------------------ */
/* Bilan annuel (12 mois)                                               */
/* ------------------------------------------------------------------ */

export function contributionsInMonth(state: BudgetState, month: MonthKey): Cents {
  const inM = (c: Contribution) => monthOf(c.date) === month;
  return (
    sum(state.emergencyFund.contributions.filter(inM).map((c) => c.amount)) +
    sum(state.savingsProjects.flatMap((p) => p.contributions).filter(inM).map((c) => c.amount)) +
    sum(state.travelProjects.flatMap((t) => t.contributions).filter(inM).map((c) => c.amount)) +
    state.challenge.checks.filter((c) => monthOf(c.date) === month).length * state.challenge.caseValue
  );
}

export function computeYear(state: BudgetState, year: number, today: ISODate) {
  let cumulative = 0;
  const rows = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${pad(i + 1)}`;
    const r = computeMonth(state, month, today);
    const hasData = r.incomeRecorded || state.expenses.some((e) => monthOf(e.date) === month);
    const depenses = hasData ? r.fixed + r.debts + r.provisions + r.gifts + r.planned + r.habits + sum(r.freeExpenses.map((e) => e.amount)) : 0;
    const epargne = contributionsInMonth(state, month);
    cumulative += epargne;
    return { month, revenus: r.income, depenses, epargne, cumul: cumulative, hasData, future: month > monthOf(today) };
  });
  const totals = {
    revenus: sum(rows.map((r) => r.revenus)),
    depenses: sum(rows.map((r) => r.depenses)),
    epargne: sum(rows.map((r) => r.epargne)),
  };
  return { year, rows, totals, tauxEpargne: pct(totals.epargne, totals.revenus) };
}

/* ------------------------------------------------------------------ */
/* « Avant d'acheter… » — évaluation d'une envie                        */
/* ------------------------------------------------------------------ */

export const PAUSE_DAYS = 7;
export const HOURS_PER_MONTH = 151.67; // durée légale mensuelle (35 h)

export function evaluateWish(state: BudgetState, wish: Pick<WishItem, "price" | "item">, today: ISODate) {
  const month = monthOf(today);
  const r = computeMonth(state, month, today);
  const shopping = r.envelopes.find((e) => norm(e.name) === "shopping");
  const shoppingLeft = shopping ? shopping.remaining : 0;
  const income = r.incomeProjected;
  const share = income > 0 ? Math.round((wish.price * 1000) / income) / 10 : null; // % au dixième
  const hoursOfWork = income > 0 ? Math.round((wish.price / income) * HOURS_PER_MONTH * 10) / 10 : null;
  const mainProject = r.projects.find((p) => p.allocation > 0) ?? null;
  const delayMonths = mainProject ? Math.round((wish.price * 10) / mainProject.allocation) / 10 : null;

  let verdict: "serein" | "a-reflechir" | "pas-maintenant";
  if (wish.price <= shoppingLeft) verdict = "serein";
  else if (wish.price <= shoppingLeft + Math.max(0, r.unallocated)) verdict = "a-reflechir";
  else verdict = "pas-maintenant";

  const lines: string[] = [];
  if (share != null) lines.push(`${wish.item} représente ${String(share).replace(".", ",")} % de tes revenus du mois (≈ ${String(hoursOfWork).replace(".", ",")} h de travail).`);
  if (shopping) lines.push(`Il reste ${formatEUR(shoppingLeft)} dans ton enveloppe Shopping.`);
  if (mainProject && delayMonths != null) lines.push(`Renoncer, c'est ≈ ${String(delayMonths).replace(".", ",")} mois d'avance pour ton projet « ${mainProject.name} ».`);
  const message =
    verdict === "serein" ? "Ça rentre dans ton enveloppe Shopping sans toucher à tes projets. Si l'envie est toujours là, fais-toi plaisir."
    : verdict === "a-reflechir" ? "Possible en prenant sur ton reste non réparti. Demande-toi si ça te rapproche de ce qui compte pour toi."
    : "Ce mois-ci, ça mordrait sur tes priorités. Tu peux renoncer (et l'épargner) ou le reprogrammer plus tard.";
  return { verdict, message, lines, shoppingLeft, share, hoursOfWork, delayMonths, projectName: mainProject?.name ?? null };
}

/* ------------------------------------------------------------------ */
/* Formatage (partagé moteur / interface)                               */
/* ------------------------------------------------------------------ */

const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export function formatEUR(c: Cents): string {
  return EUR.format(c / 100).replace(/ | /g, " ");
}
export function formatEURShort(c: Cents): string {
  const e = Math.round(c / 100);
  return `${e.toLocaleString("fr-FR").replace(/ | /g, " ")} €`;
}
const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export function monthLabel(month: MonthKey, withYear = true): string {
  const { y, m } = parseMonth(month);
  return withYear ? `${MONTHS_FR[m - 1]} ${y}` : MONTHS_FR[m - 1];
}
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export function dateLabel(date: ISODate, withYear = false): string {
  const { y, m, d } = parseISODate(date);
  return `${d} ${MONTHS_SHORT[m - 1]}${withYear ? ` ${y}` : ""}`;
}
