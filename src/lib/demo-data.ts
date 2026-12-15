/**
 * Budget d'exemple réaliste (dates relatives à aujourd'hui) pour tester
 * l'application immédiatement. Tous les montants sont en centimes.
 */
import type { BudgetState, ISODate, MonthlyBudget } from "./types";
import { createEmptyState, DEFAULT_GROCERY_TIPS, normalizeState, uid } from "./actions";
import { addDays, addMonths, dateInMonth, monthOf, parseMonth } from "./finance-engine";

export function createExampleState(today: ISODate): BudgetState {
  const s = createEmptyState();
  const month = monthOf(today);
  const { y } = parseMonth(month);
  const firstMonth = `${y}-01`;

  s.profile = {
    displayName: "",
    annualGoal: "Constituer 3 mois de coussin de sécurité",
    annualGoalWhy: "Dormir tranquille, même si la voiture tombe en panne.",
    payDay: 1,
    envelopeNames: ["Loisirs", "Shopping", "Maison", "Santé", "Imprévus"],
    onboarded: true,
    objectives: [
      { title: "3 mois de coussin de sécurité", forDate: `${y}-12-31`, done: false },
      { title: "Vélo électrique pour aller au travail", forDate: `${y + 1}-05-31`, done: false },
      { title: "Finir le crédit auto sans retard", forDate: `${y + 1}-05-31`, done: false },
      { title: "Une semaine à Lisbonne en été", forDate: `${y + 1}-07-15`, done: false },
    ],
    notes: "Idées pour économiser :\n- Comparer l'assurance auto avant mars\n- Vendre le vieux vélo\n\nQuestions pour la banque :\n- Frais de tenue de compte ?",
    startMonth: firstMonth,
    groceryTips: [...DEFAULT_GROCERY_TIPS],
  };

  const projVelo = uid();
  const projOrdi = uid();
  const allocations = {
    envelopes: { Loisirs: 8000, Shopping: 4000, Maison: 3000, Santé: 3000, Imprévus: 2500 },
    emergency: 10000,
    projects: { [projVelo]: 6000, [projOrdi]: 3000 },
    travel: 7000,
    weekend: 4000,
    challenge: 2000,
  };

  // Mois de janvier jusqu'au mois en cours
  const months: MonthlyBudget[] = [];
  for (let m = firstMonth; m <= month; m = addMonths(m, 1)) {
    const lines = [{ id: uid(), label: "Salaire", amount: 260000 }];
    if (m.endsWith("-06")) lines.push({ id: uid(), label: "Prime", amount: 30000 });
    months.push({
      id: uid(), month: m, incomeLines: lines, openingBalance: 32000,
      allocations: structuredClone(allocations), paidIds: [], smallVictory: "",
    });
  }
  s.months = months;
  const current = months[months.length - 1];
  current.smallVictory = "J'ai renoncé aux baskets : 70 € de plus dans mon coussin !";
  current.review = "Mois serein : courses dans le budget, deux virements d'épargne faits le jour de paie.";

  s.fixedExpenses = [
    { id: uid(), name: "Loyer", amount: 72000, dayOfMonth: 5, isSubscription: false, keep: true },
    { id: uid(), name: "Mutuelle", amount: 4200, dayOfMonth: 6, isSubscription: false, keep: true },
    { id: uid(), name: "Assurance habitation", amount: 1800, dayOfMonth: 8, isSubscription: false, keep: true },
    { id: uid(), name: "Électricité", amount: 6800, dayOfMonth: 10, isSubscription: false, keep: true },
    { id: uid(), name: "Box internet", amount: 3000, dayOfMonth: 12, isSubscription: true, keep: true },
    { id: uid(), name: "Forfait mobile", amount: 1500, dayOfMonth: 12, isSubscription: true, keep: true },
    { id: uid(), name: "Streaming vidéo", amount: 1349, dayOfMonth: 15, isSubscription: true, keep: false, renewal: `${y + 1}-01-15` },
    { id: uid(), name: "Salle de sport", amount: 2990, dayOfMonth: 3, isSubscription: true, keep: true },
  ];
  current.paidIds = s.fixedExpenses.filter((f) => f.dayOfMonth < Number(today.slice(8))).map((f) => f.id);

  s.debts = [
    { id: uid(), name: "Crédit auto", initialTotal: 792000, monthlyPayment: 22000, remainingDue: 132000, monthsPaid: 30, totalMonths: 36, referenceMonth: month, dayOfMonth: 10 },
    { id: uid(), name: "Lave-linge en 4×", initialTotal: 44996, monthlyPayment: 11249, remainingDue: 11249, monthsPaid: 3, totalMonths: 4, referenceMonth: month, dayOfMonth: 20 },
  ];

  s.annualProvisions = [
    { id: uid(), name: "Assurance auto", annualAmount: 54000, dueMonth: 3 },
    { id: uid(), name: "Entretien auto", annualAmount: 36000, dueMonth: 9 },
    { id: uid(), name: "Impôts (régularisation)", annualAmount: 30000, dueMonth: 9 },
    { id: uid(), name: "Santé (lunettes, dentiste)", annualAmount: 24000, dueMonth: null },
    { id: uid(), name: "Réparations maison", annualAmount: 18000, dueMonth: null },
  ];

  const ny = y + 1;
  s.giftBudgets = [
    { id: uid(), occasion: "Noël", person: "Famille", date: `${y}-12-24`, planned: 30000, spent: 18000 },
    { id: uid(), occasion: "Anniversaire", person: "Maman", date: `${ny}-03-14`, planned: 6000, spent: 0 },
    { id: uid(), occasion: "Anniversaire", person: "Léo", date: `${ny}-06-02`, planned: 4000, spent: 0 },
    { id: uid(), occasion: "Mariage", person: "Sarah & Tom", date: `${ny}-07-10`, planned: 12000, spent: 0 },
    { id: uid(), occasion: "Fête des pères", person: "Papa", date: `${ny}-06-21`, planned: 3000, spent: 0 },
  ];

  s.habits = [
    { id: uid(), name: "Courses", amount: 8500, frequency: "weekly", weekday: 6, dayOfMonth: 1, category: "Courses", history: [{ date: `${y}-01-03`, amount: 8000, source: "user" }, { date: `${y}-04-02`, amount: 8500, source: "ia" }] },
    { id: uid(), name: "Essence", amount: 5000, frequency: "weekly", weekday: 5, dayOfMonth: 1, category: "Essence", history: [{ date: `${y}-01-03`, amount: 5000, source: "user" }] },
  ];

  // Versements d'épargne étalés sur l'année
  const emergencyContribs = [];
  const veloContribs = [];
  const ordiContribs = [];
  const travelContribs = [];
  for (const mb of months) {
    const d = dateInMonth(mb.month, 2);
    if (mb.month === month && d > today) continue;
    emergencyContribs.push({ id: uid(), date: d, amount: 15000, note: "Virement automatique" });
    if (mb.month >= `${y}-06`) veloContribs.push({ id: uid(), date: d, amount: 6000, note: "" });
    if (mb.month >= `${y}-09`) ordiContribs.push({ id: uid(), date: d, amount: 6000, note: "" });
    if (mb.month >= `${y}-08`) travelContribs.push({ id: uid(), date: d, amount: 8000, note: "" });
  }
  emergencyContribs.push({ id: uid(), date: addDays(today, -2), amount: 7000, note: "Renoncé : Baskets" });
  s.emergencyFund = { targetMonths: 3, essentialsOverride: null, contributions: emergencyContribs };

  s.savingsProjects = [
    { id: projVelo, name: "Vélo électrique", target: 90000, targetDate: `${ny}-05-31`, why: "Aller au travail en pédalant et laisser la voiture au garage.", contributions: veloContribs },
    { id: projOrdi, name: "Ordinateur portable", target: 120000, targetDate: `${ny}-09-30`, why: "Reprendre ma formation en ligne le soir.", contributions: ordiContribs },
  ];

  const weekendContribs = [];
  for (const mb of months.slice(-3)) {
    const d = dateInMonth(mb.month, 2);
    if (d <= today) weekendContribs.push({ id: uid(), date: d, amount: 4000, note: "" });
  }
  const nextMonth = addMonths(month, 1);
  const in2 = addMonths(month, 2);
  s.travelProjects = [{
    id: uid(), kind: "voyage", destination: "Lisbonne", departureDate: `${ny}-07-15`, durationDays: 7, travelers: 2,
    lines: [
      { id: uid(), label: "Transport", planned: 32000, actual: 0 },
      { id: uid(), label: "Logement", planned: 49000, actual: 0 },
      { id: uid(), label: "Repas", planned: 28000, actual: 0 },
      { id: uid(), label: "Activités", planned: 15000, actual: 0 },
      { id: uid(), label: "Souvenirs", planned: 6000, actual: 0 },
    ],
    wishes: ["Le tram 28 au lever du jour", "Pastéis de Belém encore tièdes", "Coucher de soleil au Miradouro"],
    contributions: travelContribs,
  }, {
    id: uid(), kind: "weekend", destination: "Annecy", departureDate: dateInMonth(in2, 14), durationDays: 2, travelers: 2,
    lines: [
      { id: uid(), label: "Transport", planned: 9000, actual: 0 },
      { id: uid(), label: "Hébergement", planned: 16000, actual: 0 },
      { id: uid(), label: "Repas", planned: 11000, actual: 0 },
      { id: uid(), label: "Activités", planned: 6000, actual: 0 },
    ],
    wishes: ["Tour du lac à vélo", "Fondue au coin du feu"],
    contributions: weekendContribs,
  }];

  s.plannedExpenses = [
    { id: uid(), month, label: "Facture garagiste en attente", amount: 7500, dayOfMonth: 18, kind: "facture", done: false },
    { id: uid(), month: nextMonth, label: "Régularisation électricité", amount: 12000, dayOfMonth: 8, kind: "facture", done: false },
    { id: uid(), month: in2, label: "Pneus hiver", amount: 28000, dayOfMonth: 15, kind: "achat", done: false },
  ];

  s.challenge = {
    caseValue: 500,
    checks: Array.from({ length: 23 }, (_, i) => ({ n: [3, 7, 12, 15, 18, 21, 25, 30, 33, 41, 44, 50, 52, 58, 61, 66, 70, 77, 80, 85, 91, 96, 100][i], date: addDays(today, -60 + i * 2) })),
  };

  s.wishlist = [
    { id: uid(), item: "Manteau d'hiver", price: 8500, addedOn: addDays(today, -3), reviewOn: addDays(today, 4), decision: "pending", decidedOn: null, transferTo: null },
    { id: uid(), item: "Casque audio", price: 12900, addedOn: addDays(today, -8), reviewOn: addDays(today, -1), decision: "pending", decidedOn: null, transferTo: null },
    { id: uid(), item: "Baskets", price: 7000, addedOn: addDays(today, -9), reviewOn: addDays(today, -2), decision: "renounce", decidedOn: addDays(today, -2), transferTo: "emergency" },
  ];

  const inMonth = (day: number) => dateInMonth(month, Math.min(day, Number(today.slice(8))));
  s.expenses = [
    { id: uid(), date: inMonth(5), description: "Courses de la semaine", category: "Courses", amount: 8240 },
    { id: uid(), date: inMonth(12), description: "Courses de la semaine", category: "Courses", amount: 9110 },
    { id: uid(), date: inMonth(4), description: "Plein", category: "Essence", amount: 4800 },
    { id: uid(), date: inMonth(11), description: "Plein", category: "Essence", amount: 5230 },
    { id: uid(), date: inMonth(6), description: "Cinéma", category: "Loisirs", amount: 1800 },
    { id: uid(), date: inMonth(9), description: "Pharmacie", category: "Santé", amount: 1250 },
    { id: uid(), date: inMonth(10), description: "T-shirt", category: "Shopping", amount: 1999 },
    { id: uid(), date: inMonth(13), description: "Ampoules & vis", category: "Maison", amount: 1430 },
  ];

  s.victories = [
    { id: uid(), title: "Premier mois où chaque euro a une mission", date: `${y}-02-28`, done: true },
    { id: uid(), title: "Fonds d'urgence : 25 % atteint", date: `${y}-07-02`, done: true },
    { id: uid(), title: "J'ai renoncé à « Baskets » et mis l'argent de côté", date: addDays(today, -2), done: true },
    { id: uid(), title: "Résilier l'abonnement streaming inutilisé", date: today, done: false },
    { id: uid(), title: "Tenir la pause de 7 jours trois fois de suite", date: today, done: false },
  ];

  return normalizeState(s);
}
