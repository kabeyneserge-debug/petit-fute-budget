/**
 * Navigation de l'application (sans rechargement, compatible GitHub Pages).
 *
 * - Au lancement : toujours le menu principal (les 6 cartes).
 * - Ouvrir une carte ajoute une entrée d'historique : le bouton « Retour » du
 *   téléphone (ou « ← Menu ») ramène au menu, puis quitte l'app.
 * - Changer d'onglet dans une page remplace l'entrée (pas d'empilement).
 * - L'adresse reflète la page ouverte : #fixes/annuelles, #reste/calendrier…
 */
import type { UniverseKey } from "./themes";

export type Route =
  | { view: "menu" }
  | { view: UniverseKey; tab?: string }
  | { view: "depart" }
  | { view: "objectifs" }
  | { view: "bilan"; tab?: string };

export const MENU: Route = { view: "menu" };

export const UNIVERSE_KEYS: UniverseKey[] = ["revenus", "fixes", "variables", "epargne", "dettes", "reste"];

export function isUniverse(view: string): view is UniverseKey {
  return (UNIVERSE_KEYS as string[]).includes(view);
}

export function routeTab(r: Route): string | undefined {
  return "tab" in r ? r.tab : undefined;
}

export function sameRoute(a: Route, b: Route) {
  return a.view === b.view && routeTab(a) === routeTab(b);
}

/** Fragment d'adresse d'une page ("" pour le menu) */
export function routeHash(r: Route): string {
  if (r.view === "menu") return "";
  const tab = routeTab(r);
  return `#${r.view}${tab ? `/${tab}` : ""}`;
}

/** Raccourcis de l'icône (manifest) et anciens liens : ?view=… / ?action=… */
export function routeFromQuery(q: URLSearchParams): Route | null {
  const v = q.get("view");
  const a = q.get("action");
  if (a === "envie") return { view: "epargne", tab: "envies" };
  if (v === "calendrier") return { view: "reste", tab: "calendrier" };
  if (v === "projets") return { view: "epargne" };
  if (v === "bilan") return { view: "bilan" };
  if (v && isUniverse(v)) return { view: v };
  return null;
}
