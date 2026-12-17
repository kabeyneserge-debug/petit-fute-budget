"use client";
/**
 * Écran d'ouverture : le menu principal.
 * 6 cartes pastel (2 colonnes × 3 lignes) sur fond crème #F7F2E7.
 * Chaque carte ouvre sa page, qui garde exactement la même couleur.
 */
import { useMemo, type ReactNode } from "react";
import { addMonths, formatEUR, mainMenu, monthLabel, monthNumber, type MainMenu as Menu } from "@/lib/finance-engine";
import type { Route } from "@/lib/routes";
import { MONTH_THEMES, PAGE_THEME, THEMES, UNIVERSES, usePageTheme, type ThemeName, type UniverseKey } from "@/lib/themes";
import { cx, Icon, Quote } from "../ui";
import type { ViewProps } from "./shared";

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

/** Style commun « carte du menu » : fond pastel, bordure nette, arête 3D */
export function carteStyle(key: ThemeName) {
  const t = THEMES[key];
  return { background: t.panel, borderColor: t.accent, boxShadow: `0 5px 0 ${t.edge ?? t.accent}, inset 0 2px 0 rgba(255,255,255,0.6)` };
}

function MenuCard({ k, title, content, onOpen }: { k: UniverseKey; title: string; content: { amount: number; sub?: string }; onOpen: () => void }) {
  const t = THEMES[k];
  const text = money(content.amount);
  // Le montant s'adapte à la largeur de la carte (petits téléphones, grands montants)
  const fit = Math.min(19, 172 / Math.max(8, text.length));
  return (
    <button onClick={onOpen} className="carte-menu mb-[5px] flex min-h-[118px] flex-col items-start px-3.5 pb-3.5 pt-3 text-left"
      style={carteStyle(k)} aria-label={`${title} : ${text}${content.sub ? `, ${content.sub}` : ""}. Ouvrir la page`}>
      <span className="titre text-[11px] font-medium uppercase leading-tight tracking-[.07em]" style={{ color: t.dark }}>{title}</span>
      <span className="num mt-2.5 whitespace-nowrap font-medium leading-none tracking-[-0.01em]" style={{ color: t.ink, fontSize: `min(28px, ${fit.toFixed(1)}cqw)` }}>{text}</span>
      {content.sub && <span className="mt-2 text-[12px] leading-snug" style={{ color: t.dark }}>{content.sub}</span>}
    </button>
  );
}

function MonthPill({ month, setMonth, today }: Pick<ViewProps, "month" | "setMonth" | "today">) {
  const current = today.slice(0, 7);
  const btn = "grid h-9 w-9 place-items-center rounded-full bg-white/80 text-foret shadow-[0_1px_2px_rgba(74,63,85,0.12)] active:scale-95";
  return (
    <div className="flex items-center justify-between gap-2">
      <button className={btn} onClick={() => setMonth(addMonths(month, -1))} aria-label="Mois précédent"><Icon name="left" className="h-4 w-4" /></button>
      <button onClick={() => setMonth(current)} className="min-w-0 text-center leading-tight">
        <span className="titre block text-[16px] font-semibold capitalize text-foret">{monthLabel(month)}</span>
        {month !== current && <span className="block text-[11px] font-semibold text-doux">{month > current ? "mois à venir · " : ""}revenir à aujourd&apos;hui</span>}
      </button>
      <button className={btn} onClick={() => setMonth(addMonths(month, 1))} aria-label="Mois suivant"><Icon name="right" className="h-4 w-4" /></button>
    </div>
  );
}

export default function MainMenu(props: ViewProps & { open: (r: Route) => void; footer?: ReactNode; isAdmin?: boolean }) {
  const { state, report: r, month, setMonth, today, open, footer, isAdmin } = props;
  usePageTheme(PAGE_THEME.menu);
  const m = useMemo(() => mainMenu(r), [r]);
  const n = monthNumber(state, month);
  const pending = state.wishlist.filter((w) => w.decision === "pending").length;

  const links: { label: string; theme: ThemeName; route: Route }[] = [
    { label: "Mon point de départ", theme: PAGE_THEME.depart, route: { view: "depart" } },
    { label: "Mes 4 objectifs", theme: PAGE_THEME.objectifs, route: { view: "objectifs" } },
    { label: `Suivi du mois n° ${n}`, theme: MONTH_THEMES[n - 1], route: { view: "bilan", tab: "suivi" } },
    { label: "Calendrier", theme: PAGE_THEME.calendrier, route: { view: "reste", tab: "calendrier" } },
    { label: pending ? `Avant d'acheter… · ${pending}` : "Avant d'acheter…", theme: PAGE_THEME.envies, route: { view: "epargne", tab: "envies" } },
    { label: "Défi des 100 cases", theme: PAGE_THEME.defi, route: { view: "epargne", tab: "defi" } },
    { label: "Mon bilan de l'année", theme: PAGE_THEME.annee, route: { view: "bilan", tab: "annee" } },
    { label: "Mes victoires", theme: PAGE_THEME.victoires, route: { view: "bilan", tab: "victoires" } },
    ...(isAdmin ? [{ label: "Espace gérante · QR codes", theme: "turquoise" as ThemeName, route: { view: "bilan", tab: "gerante" } as Route }] : []),
  ];

  return (
    <div className="space-y-4">
      <MonthPill month={month} setMonth={setMonth} today={today} />

      <nav aria-label="Menu principal" className="grid grid-cols-2 gap-x-3.5 gap-y-3">
        {UNIVERSES.map((u) => <MenuCard key={u.key} k={u.key} title={u.title} content={cardContent(u.key, m)} onOpen={() => open({ view: u.key })} />)}
      </nav>

      {r.alerts.length > 0 && (
        <div className="space-y-2">
          {r.alerts.slice(0, 2).map((a, i) => (
            <p key={i} className={cx("flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[13px] font-medium leading-snug",
              a.tone === "bravo" ? "bg-white/80 text-[#23572F]" : a.tone === "attention" ? "bg-[#FADCE8] text-[#86214D]" : "bg-white/80 text-foret")}>
              <Icon name={a.tone === "bravo" ? "trophy" : a.tone === "attention" ? "heart" : "spark"} className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{a.text}</span>
            </p>
          ))}
        </div>
      )}

      <section aria-labelledby="mon-cahier">
        <h2 id="mon-cahier" className="etiquette mb-2 px-1">Mon cahier</h2>
        <div className="grid grid-cols-2 gap-2">
          {links.map((l) => {
            const t = THEMES[l.theme];
            return (
              <button key={l.label} onClick={() => open(l.route)}
                className="flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] px-3 py-2 text-left text-[13px] font-semibold leading-tight active:scale-[0.98]"
                style={{ background: t.panel, borderColor: t.accent, color: t.dark }}>
                <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.strong }} />
                <span className="min-w-0 flex-1">{l.label}</span>
                <Icon name="right" className="h-3.5 w-3.5 shrink-0 opacity-70" />
              </button>
            );
          })}
        </div>
      </section>

      {footer}

      <Quote>Un budget n&apos;est pas une prison, c&apos;est une carte pour aller où tu veux.</Quote>
    </div>
  );
}
