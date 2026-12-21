import { describe, expect, it } from "vitest";
import { applyActions, createEmptyState, uid } from "@/lib/actions";
import {
  computeCalendar, computeMonth, computeYear, debtStatus, emergencyReport, evaluateWish,
  habitOccurrences, mainMenu, projectReport, splitEvenly, sum, travelReport,
} from "@/lib/finance-engine";
import { toolCallsToActions, describeActions } from "@/lib/agent-tools";
import { parseFrench } from "@/lib/local-parser";
import { createExampleState } from "@/lib/demo-data";
import type { BudgetState, Debt } from "@/lib/types";
import type { BudgetAction } from "@/lib/actions";

const TODAY = "2026-12-14";
const M = "2026-12";

/** Exemple de référence de la spécification (docs/SPECIFICATIONS.md §4) */
function referenceState(): BudgetState {
  let s = createEmptyState();
  s = applyActions(s, [
    { type: "record_income", month: M, label: "Salaire", amount: 260000 },
    { type: "upsert", collection: "fixedExpenses", item: { id: "loyer", name: "Loyer", amount: 70000, dayOfMonth: 5, isSubscription: false, keep: true } },
    { type: "upsert", collection: "fixedExpenses", item: { id: "box", name: "Box", amount: 3000, dayOfMonth: 12, isSubscription: true, keep: true } },
    { type: "upsert", collection: "debts", item: { id: "auto", name: "Crédit auto", initialTotal: 792000, monthlyPayment: 22000, remainingDue: 132000, monthsPaid: 30, totalMonths: 36, referenceMonth: M, dayOfMonth: 10 } },
    { type: "upsert", collection: "annualProvisions", item: { id: "assur", name: "Assurance auto", annualAmount: 60000, dueMonth: 3 } },
    { type: "upsert", collection: "annualProvisions", item: { id: "impots", name: "Impôts", annualAmount: 60000, dueMonth: 9 } },
    { type: "upsert", collection: "giftBudgets", item: { id: "noel", occasion: "Noël", person: "Famille", date: "2026-12-24", planned: 30000, spent: 0 } },
    { type: "remember_habit", name: "Essence", amount: 5000, frequency: "monthly", date: TODAY, source: "user" },
  ]);
  return s;
}

describe("Arithmétique exacte", () => {
  it("÷ 12 sans perte : 1 000,00 € → 4 × 83,34 € + 8 × 83,33 €", () => {
    const parts = splitEvenly(100000, 12);
    expect(sum(parts)).toBe(100000);
    expect(parts.slice(0, 4)).toEqual([8334, 8334, 8334, 8334]);
    expect(parts[11]).toBe(8333);
  });
});

describe("Cascade du salaire", () => {
  it("2 600 € − fixes 730 € − crédit 220 € − provisions 100 € − cadeaux 25 € − essence 50 € = 1 475 € à répartir", () => {
    const r = computeMonth(referenceState(), M, TODAY);
    expect(r.income).toBe(260000);
    expect(r.fixed).toBe(73000);
    expect(r.debts).toBe(22000);
    expect(r.provisions).toBe(10000); // (600 + 600) ÷ 12
    expect(r.gifts).toBe(2500); // 300 ÷ 12
    expect(r.resteAVivre).toBe(260000 - 73000 - 22000 - 10000 - 2500); // 1 525 €
    expect(r.habits).toBe(5000);
    expect(r.resteARepartir).toBe(147500);
  });

  it("l'IA retient la nouvelle habitude : essence 50 → 70 € recalcule tout (−20 €)", () => {
    const s = applyActions(referenceState(), [{ type: "remember_habit", name: "essence", amount: 7000, date: TODAY, source: "ia" }]);
    const r = computeMonth(s, M, TODAY);
    expect(r.habits).toBe(7000);
    expect(r.resteARepartir).toBe(145500);
    expect(s.habits[0].history.map((h) => h.amount)).toEqual([5000, 7000]);
  });

  it("répartition : non réparti = reste à répartir − enveloppes − épargne", () => {
    const s = applyActions(referenceState(), [
      { type: "set_allocation", month: M, target: { kind: "envelope", name: "Loisirs" }, amount: 20000 },
      { type: "set_allocation", month: M, target: { kind: "emergency" }, amount: 30000 },
      { type: "set_allocation", month: M, target: { kind: "challenge" }, amount: 2500 },
    ]);
    const r = computeMonth(s, M, TODAY);
    expect(r.allocated).toBe(52500);
    expect(r.unallocated).toBe(95000);
  });
});

describe("Dettes & échéancier", () => {
  const d: Debt = { id: "x", name: "Crédit auto", initialTotal: 792000, monthlyPayment: 22000, remainingDue: 22000, monthsPaid: 35, totalMonths: 36, referenceMonth: M, dayOfMonth: 10 };
  it("dernière mensualité en décembre, clôture et libération en janvier", () => {
    const dec = debtStatus(d, M);
    expect(dec.active).toBe(true);
    expect(dec.installmentIndex).toBe(36);
    expect(dec.closesThisMonth).toBe(true);
    const jan = debtStatus(d, "2027-01");
    expect(jan.active).toBe(false);
    expect(jan.installment).toBe(0);
    let s = createEmptyState();
    s = applyActions(s, [{ type: "upsert", collection: "debts", item: { ...d } }]);
    expect(computeMonth(s, "2027-01", "2027-01-05").freedThisMonth).toEqual([{ id: "x", name: "Crédit auto", amount: 22000 }]);
  });
  it("30/36 payés en décembre 2026 → fin en mai 2027", () => {
    const r = computeMonth(referenceState(), M, TODAY);
    expect(r.debtLines[0].endMonth).toBe("2027-05");
    expect(debtStatus(referenceState().debts[0], "2027-06").active).toBe(false);
  });
});

describe("Habitudes hebdomadaires", () => {
  it("courses le samedi : 4 occurrences en décembre 2026, 5 en janvier 2027", () => {
    const h = { id: "c", name: "Courses", amount: 8500, frequency: "weekly" as const, weekday: 6, dayOfMonth: 1, category: "Courses", history: [] };
    expect(habitOccurrences(h, "2026-12")).toEqual(["2026-12-05", "2026-12-12", "2026-12-19", "2026-12-26"]);
    expect(habitOccurrences(h, "2027-01").length).toBe(5);
  });
});

describe("Épargne", () => {
  it("fonds d'urgence : essentiels × 3 mois et jalons", () => {
    const s = applyActions(referenceState(), [{ type: "contribute", target: "emergency", amount: 150000, date: TODAY }]);
    const e = emergencyReport(s, M, 30000);
    // essentiels = fixes 730 + crédit 220 + essence 50 + provisions 100 = 1 100 €
    expect(e.essentials).toBe(110000);
    expect(e.target).toBe(330000);
    expect(e.percent).toBe(45);
    expect(e.milestones).toEqual([25]);
    expect(e.monthsToGoal).toBe(6); // (3 300 − 1 500) ÷ 300
  });
  it("projet : 900 € pour fin mai 2027, 420 € épargnés → 80 €/mois sur 6 mois", () => {
    const p = projectReport({ id: "v", name: "Vélo", target: 90000, targetDate: "2027-05-31", why: "", contributions: [{ id: "a", date: TODAY, amount: 42000, note: "" }] }, M);
    expect(p.monthsLeft).toBe(6);
    expect(p.monthlyNeeded).toBe(8000);
    expect(p.percent).toBe(46);
  });
  it("voyage : budget = somme des postes, épargne jusqu'au mois du départ", () => {
    const t = travelReport({ id: "t", destination: "Lisbonne", departureDate: "2027-07-15", durationDays: 7, travelers: 2, wishes: [], contributions: [{ id: "c", date: TODAY, amount: 40000, note: "" }], lines: [{ id: "1", label: "Transport", planned: 32000, actual: 0 }, { id: "2", label: "Logement", planned: 98000, actual: 0 }] }, M);
    expect(t.budget).toBe(130000);
    expect(t.monthsLeft).toBe(7);
    expect(t.monthlyNeeded).toBe(12858); // 900 € ÷ 7 arrondi au centime supérieur
  });
  it("défi des 100 cases à 5 € = 500 € ; cocher/décocher", () => {
    let s = createEmptyState();
    s = applyActions(s, [{ type: "toggle_challenge_case", n: 1, date: TODAY }, { type: "toggle_challenge_case", n: 2, date: TODAY }, { type: "toggle_challenge_case", n: 1, date: TODAY }]);
    const r = computeMonth(s, M, TODAY).challenge;
    expect(r.total).toBe(50000);
    expect(r.count).toBe(1);
    expect(r.saved).toBe(500);
  });
});

describe("Avant d'acheter… (pause 7 jours)", () => {
  it("J+7 puis renoncement → montant transféré vers l'épargne + victoire", () => {
    let s = applyActions(referenceState(), [{ type: "add_wish", item: "Manteau", price: 8500, date: TODAY }]);
    expect(s.wishlist[0].reviewOn).toBe("2026-12-21");
    s = applyActions(s, [{ type: "decide_wish", id: s.wishlist[0].id, decision: "renounce", date: "2026-12-21" }]);
    expect(s.emergencyFund.contributions.at(-1)?.amount).toBe(8500);
    expect(s.victories.length).toBe(1);
  });
  it("acheter → dépense Shopping dans le journal", () => {
    let s = applyActions(referenceState(), [{ type: "add_wish", item: "Manteau", price: 8500, date: TODAY }]);
    s = applyActions(s, [{ type: "decide_wish", id: s.wishlist[0].id, decision: "buy", date: TODAY }]);
    expect(s.expenses[0]).toMatchObject({ category: "Shopping", amount: 8500 });
  });
  it("évaluation de l'impact", () => {
    const s = applyActions(referenceState(), [{ type: "set_allocation", month: M, target: { kind: "envelope", name: "Shopping" }, amount: 5000 }]);
    expect(evaluateWish(s, { item: "Manteau", price: 4000 }, TODAY).verdict).toBe("serein");
    expect(evaluateWish(s, { item: "Manteau", price: 8500 }, TODAY).verdict).toBe("a-reflechir");
  });
});

describe("Calendrier & bilan", () => {
  it("solde prévisionnel de fin de mois = ouverture + revenus − tous les flux du mois", () => {
    const s = applyActions(referenceState(), [{ type: "patch_month", month: M, patch: { openingBalance: 10000 } }]);
    const cal = computeCalendar(s, M, TODAY);
    const r = computeMonth(s, M, TODAY);
    expect(cal.endBalance).toBe(10000 + r.income - r.fixed - r.debts - r.provisions - r.gifts - r.habits);
    expect(cal.days[0].events.some((e) => e.kind === "income")).toBe(true);
    expect(cal.days[4].events.some((e) => e.label === "Loyer")).toBe(true);
  });
  it("bilan : 12 lignes et cumul d'épargne", () => {
    const s = createExampleState(TODAY);
    const y = computeYear(s, 2026, TODAY);
    expect(y.rows).toHaveLength(12);
    expect(y.rows[11].cumul).toBe(y.totals.epargne);
    expect(y.totals.revenus).toBe(12 * 260000 + 30000);
  });
});

describe("Saisie rapide en langage naturel (parseur local)", () => {
  it("exemple de la spec", () => {
    const s = referenceState();
    const { calls } = parseFrench("Salaire reçu 2 500 €, crédit auto 220 €, essence 50 €, j'ajoute une envie manteau à 85 € en pause 7 jours", s);
    expect(calls).toEqual([
      { name: "record_income", input: { amount: 2500, label: "Salaire" } },
      { name: "mark_paid", input: { name: "Crédit auto" } },
      { name: "remember_habit", input: { name: "Essence", amount: 50, frequency: undefined } },
      { name: "add_wish", input: { item: "Manteau", price: 85 } },
    ]);
    const { actions } = toolCallsToActions(calls, s, TODAY);
    const after = applyActions(s, actions);
    const r = computeMonth(after, M, TODAY);
    expect(r.income).toBe(250000);
    expect(after.wishlist[0].reviewOn).toBe("2026-12-21");
    expect(describeActions(actions, s, after, TODAY).join(" ")).toContain("Reste à répartir");
  });
  it("décimales, dépenses et nouveaux crédits", () => {
    const s = createEmptyState();
    const { calls } = parseFrench("j'ai fait 45,30 € de courses; prêt étudiant 150 € sur 24 mois; abonnement Netflix 13,49 € le 15", s);
    expect(calls[0]).toEqual({ name: "log_expense", input: { description: "Courses", amount: 45.3, category: "Courses" } });
    expect(calls[1]).toMatchObject({ name: "add_debt", input: { monthly_payment: 150, total_months: 24 } });
    expect(calls[2]).toMatchObject({ name: "add_fixed_expense", input: { name: "Netflix", amount: 13.49, day_of_month: 15, is_subscription: true } });
  });
  it("l'outil valide et rejette les montants aberrants", () => {
    const { actions, notes } = toolCallsToActions([{ name: "record_income", input: { amount: -3 } }, { name: "hack", input: {} }], createEmptyState(), TODAY);
    expect(actions).toHaveLength(0);
    expect(notes.length).toBe(2);
  });
});

describe("Données d'exemple", () => {
  it("décembre 2026 : le budget d'exemple est cohérent", () => {
    const s = createExampleState(TODAY);
    const r = computeMonth(s, M, TODAY);
    expect(r.income).toBe(260000);
    expect(r.debtLines.find((d) => d.name.startsWith("Lave"))?.closesThisMonth).toBe(true);
    expect(r.resteARepartir).toBeGreaterThan(0);
    expect(uid()).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("Edge Function de l'agent", () => {
  it("utilise exactement les mêmes outils et la même consigne que l'app", async () => {
    const { readFileSync } = await import("node:fs");
    const { AGENT_TOOLS, AGENT_SYSTEM_PROMPT } = await import("@/lib/agent-tools");
    const cfg = JSON.parse(readFileSync("supabase/functions/agent/agent-config.json", "utf8"));
    expect(cfg.system).toBe(AGENT_SYSTEM_PROMPT);
    expect(cfg.tools).toEqual(JSON.parse(JSON.stringify(AGENT_TOOLS)));
  });
});

describe("Dépenses à prévoir, week-end et mois prochain", () => {
  it("une facture prévue en janvier est déduite de janvier, pas de décembre", () => {
    const s = applyActions(referenceState(), [{ type: "upsert", collection: "plannedExpenses", item: { id: "edf", month: "2027-01", label: "Facture EDF", amount: 12000, dayOfMonth: 8, kind: "facture", done: false } }]);
    expect(computeMonth(s, M, TODAY).resteARepartir).toBe(147500);
    const jan = computeMonth(s, "2027-01", TODAY);
    expect(jan.planned).toBe(12000);
    expect(computeCalendar(s, "2027-01", TODAY).days[7].events.some((e) => e.label.includes("Facture EDF"))).toBe(true);
  });
  it("le mois prochain est visible à l'avance : charges fixes + prévision de salaire", () => {
    const jan = computeMonth(referenceState(), "2027-01", TODAY);
    expect(jan.incomeRecorded).toBe(false);
    expect(jan.fixed).toBe(73000);
    expect(jan.forecast.isForecast).toBe(true);
    expect(jan.forecast.income).toBe(260000);
    // janvier : provisions 100 € (1 200 ÷ 12), cadeaux 25 €, essence 50 €
    expect(jan.forecast.resteARepartir).toBe(260000 - 73000 - 22000 - 10000 - 2500 - 5000);
  });
  it("week-end : budget, épargne et répartition séparés du voyage", () => {
    let s = applyActions(createEmptyState(), [
      { type: "upsert", collection: "travelProjects", item: { id: "v", kind: "voyage", destination: "Lisbonne", departureDate: "2027-07-15", durationDays: 7, travelers: 2, lines: [], wishes: [], contributions: [] } },
      { type: "upsert", collection: "travelProjects", item: { id: "w", kind: "weekend", destination: "Annecy", departureDate: "2027-02-14", durationDays: 2, travelers: 2, lines: [{ id: "1", label: "Hébergement", planned: 16000, actual: 0 }], wishes: [], contributions: [] } },
      { type: "set_allocation", month: M, target: { kind: "weekend" }, amount: 4000 },
    ]);
    s = applyActions(s, [{ type: "contribute", target: "weekend", amount: 4000, date: TODAY }]);
    const r = computeMonth(s, M, TODAY);
    const we = r.travels.find((t) => t.kind === "weekend")!;
    expect(we.saved).toBe(4000);
    expect(we.monthlyNeeded).toBe(6000); // (160 − 40) ÷ 2 mois avant le départ
    expect(r.travels.find((t) => t.kind === "voyage")!.saved).toBe(0);
    expect(r.allocated).toBe(4000);
  });
  it("une ancienne sauvegarde sans « plannedExpenses » reste lisible", () => {
    const old = { ...createEmptyState() } as Partial<BudgetState>;
    delete old.plannedExpenses;
    const s = applyActions(old as BudgetState, []);
    expect(s.plannedExpenses).toEqual([]);
    expect(computeMonth(s, M, TODAY).planned).toBe(0);
  });
});

describe("Saisie rapide : dépenses à prévoir et week-end", () => {
  it("« facture EDF 120 € le mois prochain » est prévue pour le mois suivant", () => {
    const s = referenceState();
    const { calls } = parseFrench("facture EDF en attente 120 € le mois prochain", s, TODAY);
    expect(calls[0]).toMatchObject({ name: "plan_expense", input: { amount: 120, kind: "facture" } });
    expect(String(calls[0].input.label)).toMatch(/EDF/);
    const { actions } = toolCallsToActions(calls, s, TODAY);
    const after = applyActions(s, actions);
    expect(after.plannedExpenses[0].month).toBe("2027-01");
    expect(computeMonth(after, "2027-01", TODAY).planned).toBe(12000);
  });
  it("« j'ai mis 40 € de côté pour le week-end » vise le week-end", () => {
    const { calls } = parseFrench("j'ai mis 40 € de côté pour le week-end", createEmptyState());
    expect(calls[0]).toMatchObject({ name: "add_to_savings", input: { target: "weekend", amount: 40 } });
  });
});

describe("Cahier Budget Serein (v2)", () => {
  it("Mois n° 1 à 12 depuis le premier mois du cahier, puis recommence", async () => {
    const { monthNumber, MONTH_QUOTES } = await import("@/lib/finance-engine");
    const s = applyActions(createEmptyState(), [{ type: "patch_profile", patch: { startMonth: "2026-03" } }]);
    expect(monthNumber(s, "2026-03")).toBe(1);
    expect(monthNumber(s, "2026-12")).toBe(10);
    expect(monthNumber(s, "2027-03")).toBe(1);
    expect(MONTH_QUOTES[9]).toMatch(/imparfait/);
  });
  it("une sauvegarde v1 reçoit 4 objectifs vides, des notes et des astuces (migration douce)", () => {
    const v1 = createEmptyState() as unknown as Record<string, unknown>;
    const profile = { ...(v1.profile as object) } as Record<string, unknown>;
    delete profile.objectives; delete profile.notes; delete profile.groceryTips; delete profile.startMonth;
    const s = applyActions({ ...v1, profile, months: [{ id: "m", month: M, incomeLines: [], openingBalance: 0, allocations: { envelopes: {}, emergency: 0, projects: {}, travel: 0, challenge: 0 }, paidIds: [], smallVictory: "" }] } as unknown as BudgetState, []);
    expect(s.profile.objectives).toHaveLength(4);
    expect(s.profile.notes).toBe("");
    expect(s.profile.groceryTips.length).toBeGreaterThan(0);
    expect(s.months[0].review).toBe("");
  });
  it("Épargne du mois : Projet / Montant", async () => {
    const { monthSavingsLines } = await import("@/lib/finance-engine");
    const s = createExampleState(TODAY);
    const lines = monthSavingsLines(s, M);
    expect(lines.find((l) => l.label === "Fonds d'urgence")).toBeTruthy();
    expect(lines.some((l) => l.label.startsWith("Voyage"))).toBe(true);
  });
});

describe("Menu principal (écran d'ouverture)", () => {
  /** Les chiffres de la maquette : 1 500 € de revenus, 357,99 € de fixes, 314 €/mois de crédit, 200 € d'épargne */
  function menuState(): BudgetState {
    let s = createEmptyState();
    s = applyActions(s, [
      { type: "record_income", month: M, label: "Salaire", amount: 150000 },
      { type: "upsert", collection: "fixedExpenses", item: { id: "loyer", name: "Loyer", amount: 30000, dayOfMonth: 5, isSubscription: false, keep: true } },
      { type: "upsert", collection: "annualProvisions", item: { id: "assur", name: "Assurance", annualAmount: 36000, dueMonth: 3 } },
      { type: "upsert", collection: "giftBudgets", item: { id: "noel", occasion: "Noël", person: "Famille", date: "2026-12-24", planned: 33588, spent: 0 } },
      { type: "upsert", collection: "debts", item: { id: "auto", name: "Crédit auto", initialTotal: 1130400, monthlyPayment: 31400, remainingDue: 314000, monthsPaid: 26, totalMonths: 36, referenceMonth: M, dayOfMonth: 10 } },
      { type: "contribute", target: "emergency", amount: 20000, date: TODAY },
    ]);
    return s;
  }

  it("reproduit la maquette : 1 500 − 357,99 − 314 = 828,01 € de reste à vivre", () => {
    const m = mainMenu(computeMonth(menuState(), M, TODAY));
    expect(m.revenus).toBe(150000);
    expect(m.depensesFixes.total).toBe(35799); // 300 + 360 ÷ 12 + 335,88 ÷ 12
    expect(m.depensesFixes).toMatchObject({ fixes: 30000, annuel: 3000, cadeaux: 2799, prevues: 0 });
    expect(m.depensesVariables).toMatchObject({ prevu: 0, depense: 0 });
    expect(m.epargne.total).toBe(20000);
    expect(m.dettes.mensualites).toBe(31400);
    expect(m.resteAVivre).toBe(82801);
  });

  it("chaque saisie recalcule le menu : salaire, fixe, crédit, dépense, facture prévue", () => {
    const base = menuState();
    const before = mainMenu(computeMonth(base, M, TODAY));
    const s = applyActions(base, [
      { type: "record_income", month: M, label: "Prime", amount: 10000, mode: "add" },
      { type: "upsert", collection: "fixedExpenses", item: { id: "box", name: "Box", amount: 3000, dayOfMonth: 12, isSubscription: true, keep: true } },
      { type: "upsert", collection: "plannedExpenses", item: { id: "edf", month: M, label: "Facture EDF", amount: 12000, dayOfMonth: 20, kind: "facture", done: false } },
      { type: "upsert", collection: "expenses", item: { id: "c1", date: TODAY, description: "Courses", category: "Courses", amount: 4550 } },
      { type: "remember_habit", name: "Essence", amount: 6000, frequency: "monthly", date: TODAY, source: "user" },
    ]);
    const m = mainMenu(computeMonth(s, M, TODAY));
    expect(m.revenus).toBe(before.revenus + 10000);
    expect(m.depensesFixes.total).toBe(before.depensesFixes.total + 3000 + 12000);
    expect(m.depensesVariables.depense).toBe(4550);
    expect(m.depensesVariables.habitudes).toBe(6000);
    expect(m.resteAVivre).toBe(m.revenus - m.depensesFixes.total - m.dettes.mensualites);
    expect(m.encoreDisponible).toBe(m.resteAVivre - 4550);
  });

  it("mois prochain : prévision avec le dernier salaire, charges fixes déjà visibles", () => {
    const m = mainMenu(computeMonth(menuState(), "2027-01", TODAY));
    expect(m.isForecast).toBe(true);
    expect(m.revenus).toBe(150000);
    expect(m.depensesFixes.fixes).toBe(30000);
    expect(m.resteAVivre).toBe(150000 - m.depensesFixes.total - m.dettes.mensualites);
  });
});

describe("Projets d'épargne : plus de limite à 4", () => {
  it("on peut créer 7 projets, tous comptés dans l'épargne et la répartition", () => {
    let s = createEmptyState();
    const names = ["Caution appart", "Canapé", "Billet avion", "Visa Cameroun", "Permis", "Mariage", "Ordinateur"];
    s = applyActions(s, names.map((name, i) => ({ type: "upsert", collection: "savingsProjects", item: { id: `p${i}`, name, target: 100000, targetDate: "2027-12-01", why: "", contributions: [] } })) as BudgetAction[]);
    s = applyActions(s, [{ type: "contribute", target: "project:p6", amount: 5000, date: TODAY }, { type: "set_allocation", month: M, target: { kind: "project", id: "p5" }, amount: 2000 }] as BudgetAction[]);
    const r = computeMonth(s, M, TODAY);
    expect(r.projects).toHaveLength(7);
    expect(r.projects.find((p) => p.id === "p6")?.saved).toBe(5000);
    expect(r.projects.find((p) => p.id === "p5")?.allocation).toBe(2000);
    expect(mainMenu(r).epargne.projets).toBe(5000);
  });
  it("l'assistant IA accepte un 5ᵉ projet", () => {
    let s = createEmptyState();
    s = applyActions(s, [0, 1, 2, 3].map((i) => ({ type: "upsert", collection: "savingsProjects", item: { id: `q${i}`, name: `Projet ${i}`, target: 10000, targetDate: null, why: "", contributions: [] } })) as BudgetAction[]);
    const { actions } = toolCallsToActions([{ name: "add_savings_project", input: { name: "Vacances au bled", target: 150000 } }], s, TODAY);
    expect(actions.some((a) => a.type === "upsert" && a.collection === "savingsProjects")).toBe(true);
  });
});
