"use client";
/**
 * Une couleur pastel par page : rose, violet, bleu, vert, jaune, orange.
 * Les variables CSS (globals.css, [data-pf=…]) recolorent toute l'interface :
 * fond de page, bordures, boutons, jauges, onglets.
 */
import { useEffect } from "react";

export type ThemeName = "rose" | "violet" | "bleu" | "vert" | "jaune" | "orange";

export const THEMES: Record<ThemeName, { label: string; bg: string; line: string; primary: string; dark: string; soft: string }> = {
  rose:   { label: "Rose",   bg: "#FDF1F6", line: "#F6D3E2", primary: "#C2477C", dark: "#9E2F60", soft: "#F2A6C4" },
  violet: { label: "Violet", bg: "#F5F0FE", line: "#E2D8FA", primary: "#7A5AC8", dark: "#5E40AA", soft: "#BBA8F0" },
  bleu:   { label: "Bleu",   bg: "#EEF5FD", line: "#CFE1F6", primary: "#3A78C2", dark: "#2A5E9E", soft: "#9CC3EE" },
  vert:   { label: "Vert",   bg: "#EEF7F2", line: "#CBE5D8", primary: "#2F8463", dark: "#246B50", soft: "#8CC9AE" },
  jaune:  { label: "Jaune",  bg: "#FEF9E6", line: "#F5E7B0", primary: "#9A7300", dark: "#7A5B00", soft: "#F2D46B" },
  orange: { label: "Orange", bg: "#FEF2E8", line: "#F8D8C2", primary: "#BF5A1A", dark: "#9A4612", soft: "#F6B583" },
};

/** Couleur de chaque page */
export const PAGE_THEME = {
  accueil: "rose",
  calendrier: "bleu",
  projets: "violet",
  bilan: "jaune",
  installer: "vert",
} as const satisfies Record<string, ThemeName>;

/** Applique la couleur de la page ouverte (fond, boutons, barre d'état du téléphone). */
export function usePageTheme(theme: ThemeName) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.pf = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEMES[theme].bg);
  }, [theme]);
}
