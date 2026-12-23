/**
 * Relevé du mois : toutes les données du mois, prêtes à afficher, imprimer ou
 * mettre en PDF. Fonction pure (aucun calcul nouveau) : tout vient de la
 * cascade `computeMonth`, donc les chiffres sont exactement ceux de l'app.
 */
import { computeMonth, dateLabel, formatEUR, mainMenu, monthLabel, monthNumber, monthSavingsLines, sum } from "./finance-engine";
import { cardContent, money } from "./menu-cards";
import { UNIVERSES, type ThemeName, type UniverseKey } from "./themes";
import type { BudgetState, Cents, ISODate, MonthKey } from "./types";

export interface StatementTable {
  id: string;
  title: string;
  subtitle?: string;
  theme: ThemeName;
  columns: { label: string; align?: "left" | "right" | "center" }[];
  rows: string[][];
  total?: { label: string; value: string };
  empty?: string;
}

export interface StatementLine { label: string; value: string; strong?: boolean }

export interface Statement {
  month: MonthKey;
  title: string;
  monthNo: number;
  name: string;
  generatedOn: string;
  isForecast: boolean;
  tiles: { key: UniverseKey; title: string; amount: string; sub?: string }[];
  /** Bilan chiffré du mois (comme la page « Mois n° » du cahier) */
  summary: StatementLine[];
  /** Comment se calcule le reste à vivre (comme le menu principal) */
  cascade: StatementLine[];
  tables: StatementTable[];
  review: string;
  smallVictory: string;
  totals: { revenus: Cents; depenses: Cents; epargne: Cents; resteDuMois: Cents; depense: Cents; resteAVivre: Cents };
}

const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const longDate = (d: ISODate) => `${Number(d.slice(8, 10))} ${MONTHS_FR[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const yesNo = (b: boolean) => (b ? "Oui" : "Non");

export function buildStatement(state: BudgetState, month: MonthKey, today: ISODate): Statement {
  const r = computeMonth(state, month, today);
  const m = mainMenu(r);
  const mb = state.months.find((x) => x.month === month);

  // Bilan chiffré (page « Mois n° » du cahier)
  const savings = monthSavingsLines(state, month);
  const epargne = sum(savings.map((s) => s.amount));
  const expenses = state.expenses.filter((e) => e.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
  const depense = sum(expenses.map((e) => e.amount));
  const depenses = r.fixed + r.debts + r.planned + depense;
  const resteDuMois = r.income - depenses - epargne;

  const tables: StatementTable[] = [];

  // Revenus
  tables.push({
    id: "revenus", title: "Mes revenus", theme: "revenus",
    subtitle: m.isForecast ? `Salaire du mois pas encore saisi : prévision avec le dernier salaire (${formatEUR(m.revenus)}).` : undefined,
    columns: [{ label: "Revenu" }, { label: "Montant", align: "right" }],
    rows: (mb?.incomeLines ?? []).map((l) => [l.label, formatEUR(l.amount)]),
    total: { label: "Total des revenus", value: formatEUR(r.income) },
    empty: "Aucun revenu saisi pour ce mois.",
  });

  // Dépenses fixes & abonnements
  tables.push({
    id: "fixes", title: "Dépenses fixes & abonnements", theme: "fixes",
    columns: [{ label: "Dépense" }, { label: "Jour", align: "center" }, { label: "Montant", align: "right" }, { label: "Payé", align: "center" }],
    rows: r.fixedLines.map((f) => [`${f.name}${f.isSubscription ? " (abonnement)" : ""}${f.keep ? "" : " · à résilier"}`, `le ${f.dayOfMonth}`, formatEUR(f.amount), yesNo(f.paid)]),
    total: { label: "Total mensuel", value: formatEUR(r.fixed) },
    empty: "Aucune dépense fixe.",
  });

  if (state.annualProvisions.length) {
    tables.push({
      id: "annuelles", title: "Dépenses annuelles ÷ 12", theme: "fixes",
      columns: [{ label: "Dépense" }, { label: "Échéance", align: "center" }, { label: "Par an", align: "right" }, { label: "Par mois", align: "right" }],
      rows: state.annualProvisions.map((p) => [p.name, p.dueMonth ? MONTHS_FR[p.dueMonth - 1] : "—", formatEUR(p.annualAmount), formatEUR(Math.round(p.annualAmount / 12))]),
      total: { label: `Total ${formatEUR(r.provisionsAnnual)} ÷ 12`, value: formatEUR(r.provisions) },
    });
  }
  if (state.giftBudgets.length) {
    tables.push({
      id: "cadeaux", title: "Cadeaux & fêtes ÷ 12", theme: "fixes",
      columns: [{ label: "Occasion" }, { label: "Pour" }, { label: "Date", align: "center" }, { label: "Prévu", align: "right" }],
      rows: state.giftBudgets.map((g) => [g.occasion, g.person || "—", g.date ? dateLabel(g.date, true) : "—", formatEUR(g.planned)]),
      total: { label: `Total ${formatEUR(r.giftsAnnual)} ÷ 12`, value: formatEUR(r.gifts) },
    });
  }
  if (r.plannedLines.length) {
    const kinds = { facture: "Facture", achat: "Achat", autre: "Autre" } as const;
    tables.push({
      id: "prevues", title: "Factures & achats prévus", theme: "fixes",
      columns: [{ label: "Libellé" }, { label: "Jour", align: "center" }, { label: "Type", align: "center" }, { label: "Montant", align: "right" }, { label: "Réglé", align: "center" }],
      rows: r.plannedLines.map((p) => [p.label, `le ${p.dayOfMonth}`, kinds[p.kind], formatEUR(p.amount), yesNo(p.done)]),
      total: { label: "Total prévu", value: formatEUR(r.planned) },
    });
  }

  // Dettes
  const debts = r.debtLines.filter((d) => d.active);
  if (debts.length) {
    tables.push({
      id: "dettes", title: "Dettes & mensualités", theme: "dettes",
      columns: [{ label: "Crédit" }, { label: "Mensualité", align: "right" }, { label: "Reste dû", align: "right" }, { label: "Fin", align: "center" }],
      rows: debts.map((d) => [d.name, formatEUR(d.installment), formatEUR(d.remainingBefore), d.endMonth ? `${SHORT[Number(d.endMonth.slice(5, 7)) - 1]} ${d.endMonth.slice(0, 4)}` : "—"]),
      total: { label: "Total des mensualités", value: formatEUR(r.debts) },
    });
  }

  // Dépenses du mois (journal)
  tables.push({
    id: "depenses", title: "Mes dépenses du mois", theme: "variables",
    columns: [{ label: "Date", align: "center" }, { label: "Description" }, { label: "Catégorie" }, { label: "Montant", align: "right" }],
    rows: expenses.map((e) => [dateLabel(e.date), e.description || "—", e.category || "—", formatEUR(e.amount)]),
    total: { label: `${expenses.length} dépense${expenses.length > 1 ? "s" : ""} notée${expenses.length > 1 ? "s" : ""}`, value: formatEUR(depense) },
    empty: "Aucune dépense notée ce mois-ci.",
  });

  if (expenses.length) {
    const byCat = new Map<string, { n: number; total: Cents }>();
    for (const e of expenses) {
      const k = e.category || "Autre";
      const c = byCat.get(k) ?? { n: 0, total: 0 };
      byCat.set(k, { n: c.n + 1, total: c.total + e.amount });
    }
    const cats = [...byCat.entries()].sort((a, b) => b[1].total - a[1].total);
    tables.push({
      id: "categories", title: "Dépenses par catégorie", theme: "variables",
      columns: [{ label: "Catégorie" }, { label: "Nombre", align: "center" }, { label: "Montant", align: "right" }, { label: "Part", align: "right" }],
      rows: cats.map(([k, v]) => [k, String(v.n), formatEUR(v.total), `${depense ? Math.round((v.total / depense) * 100) : 0} %`]),
    });
  }

  const envelopes = r.envelopes.filter((e) => e.budget > 0 || e.spent > 0);
  if (envelopes.length) {
    tables.push({
      id: "enveloppes", title: "Mes enveloppes", theme: "variables",
      columns: [{ label: "Enveloppe" }, { label: "Budget", align: "right" }, { label: "Dépensé", align: "right" }, { label: "Reste", align: "right" }],
      rows: envelopes.map((e) => [e.name, formatEUR(e.budget), formatEUR(e.spent), money(e.remaining)]),
    });
  }

  // Épargne
  tables.push({
    id: "epargne", title: "Épargne du mois", theme: "epargne",
    subtitle: `Épargne actuelle, tous projets confondus : ${formatEUR(m.epargne.total)}`,
    columns: [{ label: "Projet" }, { label: "Versé ce mois", align: "right" }],
    rows: savings.map((s) => [s.label, formatEUR(s.amount)]),
    total: { label: "Total épargné ce mois", value: formatEUR(epargne) },
    empty: "Aucun versement ce mois-ci.",
  });

  return {
    month,
    title: cap(monthLabel(month)),
    monthNo: monthNumber(state, month),
    name: state.profile.displayName?.trim() ?? "",
    generatedOn: longDate(today),
    isForecast: m.isForecast,
    tiles: UNIVERSES.map((u) => {
      const c = cardContent(u.key, m);
      return { key: u.key, title: u.title, amount: money(c.amount), sub: c.sub === "touche pour saisir ton salaire" ? "salaire pas encore saisi" : c.sub };
    }),
    summary: [
      { label: "Total des revenus", value: formatEUR(r.income) },
      { label: "Total des dépenses", value: formatEUR(depenses) },
      { label: "Épargne du mois", value: formatEUR(epargne) },
      { label: "Reste du mois", value: money(resteDuMois), strong: true },
    ],
    cascade: [
      { label: "Revenus", value: formatEUR(m.revenus) },
      { label: "− Dépenses fixes", value: formatEUR(m.depensesFixes.total) },
      { label: "− Mensualités des dettes", value: formatEUR(m.dettes.mensualites) },
      { label: "= Reste à vivre", value: money(m.resteAVivre), strong: true },
      { label: "− Déjà dépensé", value: formatEUR(m.depensesVariables.depense) },
      { label: "= Encore disponible", value: money(m.encoreDisponible), strong: true },
    ],
    tables,
    review: mb?.review?.trim() ?? "",
    smallVictory: mb?.smallVictory?.trim() ?? "",
    totals: { revenus: r.income, depenses, epargne, resteDuMois, depense, resteAVivre: m.resteAVivre },
  };
}

/** Nom du fichier : lettres, chiffres et tirets uniquement */
export function statementFileName(month: MonthKey): string {
  return `Releve-Petit-Fute-Budget-${month}.pdf`;
}

/** Texte de l'e-mail / du message qui accompagne le PDF */
export function statementMessage(st: Statement): { subject: string; body: string } {
  const pick = (k: UniverseKey) => st.tiles.find((t) => t.key === k)!.amount;
  return {
    subject: `Mon relevé Petit Futé Budget – ${st.title}`,
    body: [
      `Voici mon relevé du mois de ${st.title.toLowerCase()} (Petit Futé Budget).`,
      "",
      `Revenus du mois : ${pick("revenus")}`,
      `Dépenses fixes : ${pick("fixes")}`,
      `Dépenses notées : ${formatEUR(st.totals.depense)}`,
      `Épargne actuelle : ${pick("epargne")}`,
      `Reste à vivre : ${pick("reste")}`,
    ].join("\n"),
  };
}

/**
 * Le PDF utilise les polices standard (Helvetica, encodage WinAnsi) : on garde
 * les accents, « € », « ÷ », « œ », et on remplace le reste (espaces fines,
 * signe moins typographique, emojis…).
 */
const WINANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
export function pdfSafe(s: string): string {
  return s
    .replace(/[\u202F\u2009\u2007\u00A0]/g, " ")
    .replace(/\u2212/g, "-")
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A1-\u00FF]/g, (ch) => (WINANSI_EXTRA.includes(ch) ? ch : ""));
}
