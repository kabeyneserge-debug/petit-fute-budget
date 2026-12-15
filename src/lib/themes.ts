"use client";
/**
 * Palette du « Cahier Budget Serein » : 12 pastels chauds relevés directement
 * sur les pages du PDF (fond de page, panneau, filet d'accent). Les tons
 * « strong » (boutons, texte blanc dessus ≥ 4,5:1) et « dark » (libellés,
 * chiffres colorés ≥ 6,5:1) sont dérivés de chaque accent en gardant sa teinte.
 * Les variables CSS de globals.css ([data-pf=…]) recolorent toute l'interface.
 */
import { useEffect } from "react";

export type ThemeName = "jaune" | "peche" | "bleu" | "abricot" | "menthe" | "mauve" | "turquoise" | "lavande" | "pervenche" | "rose" | "sauge" | "corail";

export interface Theme { label: string; bg: string; panel: string; accent: string; strong: string; dark: string }

export const THEMES: Record<ThemeName, Theme> = {
  jaune: { label: "Jaune crème", bg: "#FFFAE8", panel: "#F6F0CC", accent: "#F0D27E", strong: "#8E7121", dark: "#6F581A" },
  peche: { label: "Pêche", bg: "#FFF3EC", panel: "#FCDECC", accent: "#F6B49C", strong: "#B95936", dark: "#8C4329" },
  bleu: { label: "Bleu ciel", bg: "#EEF6FC", panel: "#D8EAF6", accent: "#9CC6EA", strong: "#3A78AE", dark: "#2C5B84" },
  abricot: { label: "Abricot", bg: "#FFF4E8", panel: "#F6E4CC", accent: "#F0B478", strong: "#A46629", dark: "#7B4D1F" },
  menthe: { label: "Menthe", bg: "#EEF9F4", panel: "#D8F0E4", accent: "#9CD8C0", strong: "#358263", dark: "#29634C" },
  mauve: { label: "Mauve", bg: "#FBF1F8", panel: "#EADEEA", accent: "#D29CC6", strong: "#B1529C", dark: "#853C75" },
  turquoise: { label: "Turquoise", bg: "#EDF8F8", panel: "#D2EAEA", accent: "#8ACCCC", strong: "#347F7F", dark: "#276060" },
  lavande: { label: "Lavande", bg: "#F7F0FC", panel: "#EADEF0", accent: "#C6A8DE", strong: "#935EBD", dark: "#713F9A" },
  pervenche: { label: "Pervenche", bg: "#F1F3FD", panel: "#D8DEF6", accent: "#A8B4EA", strong: "#5E70C2", dark: "#3E51A4" },
  rose: { label: "Rose", bg: "#FFF1F4", panel: "#F6DEE4", accent: "#E4A2B4", strong: "#C14E6D", dark: "#973550" },
  sauge: { label: "Vert sauge", bg: "#F3F8EE", panel: "#E4EAD8", accent: "#AECC9C", strong: "#587F41", dark: "#436032" },
  corail: { label: "Corail", bg: "#FFF0F0", panel: "#F6D2D2", accent: "#F09C9C", strong: "#C44E4E", dark: "#9A3333" },
};

/** Couleur de chaque page de l'application, comme dans le cahier */
export const PAGE_THEME = {
  // Accueil
  depart: "jaune",          // p.2  Mon point de départ
  objectifs: "peche",       // p.3  Comment utiliser ce cahier & Mes 4 objectifs
  fixes: "bleu",            // p.4  Dépenses fixes & abonnements
  annuelles: "abricot",     // p.5  Mes dépenses annuelles
  courses: "menthe",        // p.6  Budget courses
  cadeaux: "mauve",         // p.7  Budget cadeaux & fêtes
  dettes: "sauge",          // p.15 Mes dettes & remboursements
  repartir: "pervenche",    //      Répartir mon reste à vivre (application)
  // Calendrier
  calendrier: "bleu",
  // Projets & Défis
  voyage: "turquoise",      // p.8  Mon projet voyage
  weekend: "abricot",
  epargne: "lavande",       // p.9-12 Mon projet d'épargne
  urgence: "rose",          // p.13 Mon fonds d'urgence
  defi: "menthe",           // p.14 Défi des 100 cases
  envies: "mauve",          // p.42 Avant d'acheter…
  // Bilan & Règles IA
  annee: "jaune",           // p.40 Mon bilan de l'année
  victoires: "lavande",     // p.41 Mes victoires financières
  notes: "menthe",          // p.43-44 Notes
  ia: "pervenche",
  compte: "peche",
  installer: "turquoise",
} as const satisfies Record<string, ThemeName>;

/** Mois n° 1 à 12 : la couleur de chaque mois du cahier (p.16 à 39) */
export const MONTH_THEMES: ThemeName[] = ["rose", "lavande", "menthe", "peche", "bleu", "jaune", "corail", "pervenche", "sauge", "abricot", "mauve", "turquoise"];

/** Les 4 projets d'épargne (p.9 à 12) et les 4 objectifs (p.3) */
export const PROJECT_THEMES: ThemeName[] = ["lavande", "bleu", "pervenche", "mauve"];
export const OBJECTIVE_THEMES: ThemeName[] = ["rose", "bleu", "sauge", "mauve"];

/** Style local (cartes d'un projet, d'un objectif) : mêmes variables que la page */
export function themeVars(name: ThemeName): Record<string, string> {
  const t = THEMES[name];
  return { "--color-menthe": t.bg, "--color-panel": t.panel, "--color-ligne": t.accent, "--color-eau": t.accent, "--color-sauge": t.strong, "--color-sauge-fonce": t.dark } as Record<string, string>;
}

/** Applique la couleur de la page ouverte (fond, boutons, barre d'état du téléphone). */
export function usePageTheme(theme: ThemeName) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.pf = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEMES[theme].bg);
  }, [theme]);
}
