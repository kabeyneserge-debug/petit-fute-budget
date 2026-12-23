/**
 * Les 6 cartes du menu principal : montant et ligne d'explication.
 * Partagé par le menu, les pages univers et le relevé PDF du mois.
 */
import { formatEUR, type MainMenu as Menu } from "./finance-engine";
import type { UniverseKey } from "./themes";

export function money(v: number) {
  return `${v < 0 ? "− " : ""}${formatEUR(Math.abs(v))}`;
}

/** Montant et ligne d'explication de chaque carte */
export function cardContent(key: UniverseKey, m: Menu): { amount: number; sub?: string } {
  switch (key) {
    case "revenus":
      return { amount: m.revenus, sub: m.isForecast ? "prévision : dernier salaire" : m.revenus === 0 ? "touche pour saisir ton salaire" : undefined };
    case "fixes":
      return { amount: m.depensesFixes.total, sub: `fixes + annuel ÷ 12 + cadeaux ÷ 12${m.depensesFixes.prevues > 0 ? " + prévus" : ""}` };
    case "variables":
      return { amount: m.depensesVariables.prevu, sub: `dépensé : ${money(m.depensesVariables.depense)}` };
    case "epargne":
      return { amount: m.epargne.total };
    case "dettes":
      return { amount: m.dettes.restant, sub: `${money(m.dettes.mensualites)} / mois` };
    case "reste":
      return {
        amount: m.resteAVivre,
        sub: m.isForecast ? "prévision" : m.depensesVariables.depense > 0 ? `encore dispo : ${money(m.encoreDisponible)}` : undefined,
      };
  }
}
