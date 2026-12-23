"use client";
/**
 * Couleurs de l'application.
 *
 * 1. Les 6 univers du menu principal (écran d'ouverture) : couleurs exactes de
 *    la maquette (fond pastel + bordure). Toute page ouverte depuis une carte
 *    — ou depuis un onglet lié à la même catégorie — prend exactement ces
 *    couleurs : bandeau, cartes internes, pastilles, bordures, boutons.
 * 2. La palette du « Cahier Budget Serein » : 12 pastels chauds relevés sur le
 *    PDF, pour les autres pages (objectifs, Mois n° 1 à 12, bilan…).
 *
 * Les tons « strong » (boutons, texte blanc dessus ≥ 4,5:1), « dark »
 * (libellés ≥ 7:1 sur le pastel) et « ink » (montants ≥ 11:1) sont dérivés de
 * la bordure en gardant sa teinte. Les variables CSS de globals.css
 * ([data-pf=…]) recolorent toute l'interface.
 */
import { createContext, useContext, useEffect } from "react";

export type UniverseKey = "revenus" | "fixes" | "variables" | "epargne" | "dettes" | "reste";

export type ThemeName =
  | UniverseKey | "creme"
  | "jaune" | "peche" | "bleu" | "abricot" | "menthe" | "mauve" | "turquoise" | "lavande" | "pervenche" | "rose" | "sauge" | "corail";

export interface Theme {
  label: string;
  /** fond de la page */
  bg: string;
  /** pastel : bandeau, en-têtes, pastilles */
  panel: string;
  /** bordures et filets */
  accent: string;
  /** boutons (texte blanc) */
  strong: string;
  /** libellés colorés */
  dark: string;
  /** montants (encre très foncée de la même teinte) */
  ink?: string;
  /** arête 3D sous les cartes du menu */
  edge?: string;
}

export const THEMES: Record<ThemeName, Theme> = {
  // Menu principal — couleurs exactes demandées (fond / bordure)
  revenus: { label: "Vert menthe", bg: "#ECF8EB", panel: "#D9F2DE", accent: "#9ED8AC", strong: "#358448", dark: "#23572F", ink: "#16361D", edge: "#6DC782" },
  fixes: { label: "Bleu ciel", bg: "#ECF4F9", panel: "#D8ECFA", accent: "#9AC9F2", strong: "#3479B4", dark: "#1E4F79", ink: "#13314C", edge: "#5CAAEE" },
  variables: { label: "Jaune citron", bg: "#FCF8E0", panel: "#FAF2C8", accent: "#E8D67A", strong: "#847526", dark: "#5B5017", ink: "#3B340F", edge: "#E2C73E" },
  epargne: { label: "Pêche abricot", bg: "#FEF0E3", panel: "#FDE4CE", accent: "#F3BD8E", strong: "#A46630", dark: "#6C411B", ink: "#432811", edge: "#F09A4E" },
  dettes: { label: "Lilas lavande", bg: "#F2EDFA", panel: "#E6DDFB", accent: "#BEB0EC", strong: "#7C62D1", dark: "#4B2CB1", ink: "#2D1A69", edge: "#9178E2" },
  reste: { label: "Rose pastel", bg: "#FCECF0", panel: "#FADCE8", accent: "#EC9EC0", strong: "#C8427D", dark: "#86214D", ink: "#51142E", edge: "#E4639C" },
  creme: { label: "Crème", bg: "#F7F2E7", panel: "#EFE6D2", accent: "#E0D0AE", strong: "#8D704A", dark: "#5A4830" },
  // Cahier Budget Serein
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

/** Les 6 cartes du menu principal, dans l'ordre de la maquette (2 colonnes × 3 lignes) */
export const UNIVERSES: { key: UniverseKey; title: string }[] = [
  { key: "revenus", title: "Revenus du mois" },
  { key: "fixes", title: "Dépenses fixes" },
  { key: "variables", title: "Dépenses variables" },
  { key: "epargne", title: "Épargne actuelle" },
  { key: "dettes", title: "Dettes à rembourser" },
  { key: "reste", title: "Reste à vivre" },
];

/** Couleur des pages qui ne dépendent pas d'une carte du menu (cahier) */
export const PAGE_THEME = {
  menu: "creme",
  depart: "jaune",          // p.2  Mon point de départ
  objectifs: "peche",       // p.3  Comment utiliser ce cahier & Mes 4 objectifs
  releve: "bleu",           // Mon relevé du mois (PDF)
  // Pages rattachées aux cartes du menu (même couleur que la carte)
  fixes: "fixes",
  annuelles: "fixes",
  cadeaux: "fixes",
  courses: "variables",
  dettes: "dettes",
  repartir: "reste",
  calendrier: "reste",
  voyage: "epargne",
  weekend: "epargne",
  epargne: "epargne",
  urgence: "epargne",
  defi: "epargne",
  envies: "epargne",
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

/** Les 4 objectifs (p.3) */
export const OBJECTIVE_THEMES: ThemeName[] = ["rose", "bleu", "sauge", "mauve"];

/**
 * Verrou de couleur : à l'intérieur d'un univers du menu, toutes les pages et
 * tous les onglets prennent la couleur de la carte, quelle que soit la couleur
 * qu'ils auraient eue seuls.
 */
export const ThemeLock = createContext<ThemeName | null>(null);
export function useThemeLock() { return useContext(ThemeLock); }

/** Style local (cartes d'un objectif, d'un mois) : mêmes variables que la page */
export function themeVars(name: ThemeName): Record<string, string> {
  const t = THEMES[name];
  return { "--color-menthe": t.bg, "--color-panel": t.panel, "--color-ligne": t.accent, "--color-eau": t.accent, "--color-sauge": t.strong, "--color-sauge-fonce": t.dark } as Record<string, string>;
}

/** Applique la couleur de la page ouverte (fond, boutons, barre d'état du téléphone). */
export function usePageTheme(theme: ThemeName) {
  const lock = useThemeLock();
  const t = lock ?? theme;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.pf = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEMES[t].bg);
  }, [t]);
}
