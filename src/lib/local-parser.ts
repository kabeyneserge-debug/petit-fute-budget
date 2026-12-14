/**
 * Parseur local (sans IA) des phrases en français.
 * Utilisé : 1) quand aucune clé API IA n'est configurée, 2) hors-ligne,
 * 3) dans la démo. Il produit exactement les mêmes appels d'outils que l'agent IA.
 */
import type { BudgetState } from "./types";
import type { ToolCall } from "./agent-tools";
import { addMonths } from "./finance-engine";

const MONEY = /(\d{1,3}(?:[   .]\d{3})+|\d+)(?:[,.](\d{1,2}))?\s*(?:€|euros?\b|eur\b|e\b)/gi;
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function toEuros(intPart: string, dec?: string): number {
  const i = Number(intPart.replace(/[   .]/g, ""));
  const d = dec ? Number(dec.padEnd(2, "0")) / 100 : 0;
  return i + d;
}

const STOP = new Set(["j", "je", "ai", "a", "le", "la", "les", "un", "une", "des", "de", "du", "d", "mon", "ma", "mes", "pour", "en", "et", "au", "aux", "recu", "reçu", "paye", "payé", "payee", "preleve", "prélevé", "ajoute", "j'ajoute", "nouveau", "nouvelle", "par", "mois", "semaine", "chaque", "ce", "cette", "est", "sur"]);

function cleanName(raw: string): string {
  const words = raw
    .replace(/⟦\d+⟧/g, " ")
    .replace(/[:()]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^(j'|d'|l')/i, ""))
    .filter((w) => w && !STOP.has(norm(w)) && !/^\d+$/.test(w));
  const s = words.join(" ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

function guessCategory(t: string): string {
  if (/course|supermarche|marche|epicerie|carrefour|leclerc|lidl|auchan|intermarche/.test(t)) return "Courses";
  if (/essence|carburant|plein|gasoil|diesel|station/.test(t)) return "Essence";
  if (/cine|resto|restaurant|bar\b|concert|sortie|jeu|livre|loisir/.test(t)) return "Loisirs";
  if (/vetement|habit|chaussure|basket|shopping|pull|manteau|jean|robe/.test(t)) return "Shopping";
  if (/pharmacie|medecin|docteur|dentiste|sante|lunettes|kine/.test(t)) return "Santé";
  if (/bricolage|meuble|maison|deco|ikea|menage|jardin/.test(t)) return "Maison";
  return "Imprévus";
}

export function parseFrench(input: string, state: BudgetState, today?: string): { calls: ToolCall[]; unknown: string[] } {
  const amounts: number[] = [];
  const protectedText = input.replace(MONEY, (_m, a: string, b?: string) => {
    amounts.push(toEuros(a, b));
    return ` ⟦${amounts.length - 1}⟧ `;
  });
  const clauses = protectedText.split(/[,;\n]+|\s+(?:et|puis|aussi)\s+|\.\s+/i).map((c) => c.trim()).filter(Boolean);
  const calls: ToolCall[] = [];
  const unknown: string[] = [];

  for (const clause of clauses) {
    const t = norm(clause);
    const tok = clause.match(/⟦(\d+)⟧/);
    let amount = tok ? amounts[Number(tok[1])] : undefined;
    if (amount == null) {
      const bare = clause.match(/(?:^|\s)(\d+(?:[,.]\d{1,2})?)(?:\s|$)/);
      if (bare && !/jours?|mois|cases?|fois|x\b/.test(t.slice(t.indexOf(bare[1]) + bare[1].length, t.indexOf(bare[1]) + bare[1].length + 8)))
        amount = Number(bare[1].replace(",", "."));
    }
    const before = tok ? clause.slice(0, clause.indexOf(tok[0])) : clause;

    // 1. Sas « Avant d'acheter… »
    if (/envie|j'aimerais|je voudrais|avant d'acheter|en pause|wishlist/.test(t) && amount != null) {
      const m = clause.match(/(?:envie(?:\s+d[e']\s*)?|j'aimerais(?:\s+acheter)?|je voudrais(?:\s+acheter)?|acheter)\s+(.+?)\s+(?:à|a|de|pour|:)?\s*⟦/i);
      const item = cleanName(m ? m[1] : before) || "Mon envie";
      calls.push({ name: "add_wish", input: { item, price: amount } });
      continue;
    }
    // 1 bis. Dépenses à prévoir (facture en attente, achat prévu, mois prochain)
    if (amount != null && /mois prochain|prochain mois|en attente|je prevois|prevoir|prevu pour|a payer en|a regler/.test(t)) {
      const now = new Date();
      const thisMonth = today ? today.slice(0, 7) : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const month = /mois prochain|prochain mois/.test(t) ? addMonths(thisMonth, 1) : thisMonth;
      const kind = /facture/.test(t) ? "facture" : /achat|acheter|achete/.test(t) ? "achat" : "autre";
      const day = clause.match(/le\s+(\d{1,2})\b/i);
      const label = cleanName(before.replace(/je pr[ée]vois( de)?|pr[ée]voir|(une |la )?facture|d'acheter|acheter|en attente|payer|r[ée]gler/gi, " ")) || (kind === "facture" ? "Facture" : "Achat prévu");
      calls.push({ name: "plan_expense", input: { label: kind === "facture" && !/facture/i.test(label) ? `Facture ${label}` : label, amount, month, day_of_month: day ? Number(day[1]) : undefined, kind } });
      continue;
    }
    // 2. Revenus
    if (/salaire|paie\b|paye\b|prime|revenu|allocation|\bcaf\b|virement recu/.test(t) && amount != null) {
      const label = /prime/.test(t) ? "Prime" : /allocation|\bcaf\b/.test(t) ? "Allocation" : /salaire|paie|paye/.test(t) ? "Salaire" : "Autre revenu";
      calls.push({ name: "record_income", input: { amount, label } });
      continue;
    }
    // 3. Victoires
    if (/victoire/.test(t)) {
      calls.push({ name: "add_victory", input: { title: clause.replace(/.*victoire\s*:?\s*/i, "") || clause } });
      continue;
    }
    // 4. Défi des 100 cases
    if (/\bcases?\b|defi/.test(t)) {
      const n = clause.match(/(\d+)\s*cases?/i);
      calls.push({ name: "check_challenge_cases", input: { count: n ? Number(n[1]) : 1 } });
      continue;
    }
    // 5. Épargne
    if (amount != null && /(mis|mets|met|verse|place|ajoute|epargne)\b.*(cote|epargne|fonds|coussin|livret|projet|voyage|week-?end)|fonds d'urgence|coussin/.test(t)) {
      const project = state.savingsProjects.find((p) => t.includes(norm(p.name)));
      const target = project ? "project" : /week-?end/.test(t) ? "weekend" : /voyage/.test(t) ? "travel" : "emergency";
      calls.push({ name: "add_to_savings", input: { target, amount, project_name: project?.name } });
      continue;
    }
    // 6. Dépenses annuelles à lisser
    if (amount != null && /par an|annuel|\/an\b|impot|taxe fonciere|assurance auto|entretien|rentree/.test(t) && !/mois/.test(t)) {
      calls.push({ name: "add_annual_provision", input: { name: cleanName(before.replace(/par an|annuel(le)?/gi, "")) || "Dépense annuelle", annual_amount: amount } });
      continue;
    }
    // 7. Cadeaux & fêtes
    if (amount != null && /cadeau|noel|anniv|mariage|fete des|bapteme/.test(t)) {
      const person = clause.match(/(?:pour|de)\s+([A-ZÉÈ][\wéèêëàâîïôöûüç-]+)/);
      const occasion = /noel/.test(t) ? "Noël" : /anniv/.test(t) ? "Anniversaire" : /mariage/.test(t) ? "Mariage" : /bapteme/.test(t) ? "Baptême" : "Fête";
      calls.push({ name: "add_gift", input: { occasion, person: person?.[1] ?? "", planned: amount } });
      continue;
    }
    // 8. Crédits & dettes
    if (amount != null && /credit|pret\b|dette|emprunt|leasing|\bloa\b|\d+\s*x\b|paiement en/.test(t)) {
      const name = cleanName(before) || "Crédit";
      const existing = state.debts.find((d) => norm(d.name).includes(norm(name)) || norm(name).includes(norm(d.name)));
      if (existing) calls.push({ name: "mark_paid", input: { name: existing.name } });
      else {
        const months = clause.match(/(\d+)\s*mois/i);
        const paid = clause.match(/(\d+)\s*(?:deja\s*)?(?:payee?s|rembourse)/i);
        calls.push({ name: "add_debt", input: { name, monthly_payment: amount, total_months: months ? Number(months[1]) : undefined, months_paid: paid ? Number(paid[1]) : undefined } });
      }
      continue;
    }
    // 9. Habitudes (essence, courses) ou dépense réelle
    const isPast = /j'ai|j ai|depense|paye|fait le plein|achete|regle/.test(t);
    if (amount != null && /essence|carburant|plein|gasoil|diesel|courses|supermarche/.test(t)) {
      const name = /course|supermarche/.test(t) ? "Courses" : "Essence";
      if (isPast) calls.push({ name: "log_expense", input: { description: name, amount, category: name } });
      else calls.push({ name: "remember_habit", input: { name, amount, frequency: /semaine|hebdo/.test(t) ? "weekly" : /mois|mensuel/.test(t) ? "monthly" : undefined } });
      continue;
    }
    // 10. Dépenses fixes & abonnements
    if (amount != null && /loyer|abonnement|box|forfait|assurance|electricite|edf|gaz|internet|mutuelle|netflix|spotify|disney|telephone|mobile|salle de sport|creche|cantine|par mois|mensuel/.test(t)) {
      const name = cleanName(before.replace(/abonnement/i, "")) || "Abonnement";
      const existing = state.fixedExpenses.find((f) => norm(f.name) === norm(name));
      if (existing && isPast) calls.push({ name: "mark_paid", input: { name: existing.name } });
      else {
        const day = clause.match(/le\s+(\d{1,2})\b/i);
        calls.push({ name: "add_fixed_expense", input: { name, amount, day_of_month: day ? Number(day[1]) : undefined, is_subscription: /abonnement|netflix|spotify|disney|box|forfait|salle/.test(t), keep: !/resilier|inutile/.test(t) } });
      }
      continue;
    }
    // 11. Répartition en enveloppe
    const env = state.profile.envelopeNames.find((n) => t.includes(norm(n)));
    if (amount != null && env && /enveloppe|budget|reserve|alloue/.test(t)) {
      calls.push({ name: "set_allocation", input: { target: "envelope", name: env, amount } });
      continue;
    }
    // 12. Dépense libre
    if (amount != null) {
      const description = cleanName(before) || "Dépense";
      calls.push({ name: "log_expense", input: { description, amount, category: env ?? guessCategory(t) } });
      continue;
    }
    unknown.push(clause.replace(/⟦\d+⟧/g, "").trim());
  }
  return { calls, unknown: unknown.filter(Boolean) };
}
