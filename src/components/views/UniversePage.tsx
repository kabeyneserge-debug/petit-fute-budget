"use client";
/**
 * Les 6 univers du menu principal. Chaque page ouverte depuis une carte garde
 * exactement la couleur de la carte : le bandeau d'en-tête reprend la carte
 * elle-même (fond pastel, bordure, arête), et le verrou de couleur (ThemeLock)
 * recolore toutes les pages et onglets qu'il contient.
 */
import { useMemo } from "react";
import { computeYear, mainMenu, monthLabel, plural, type MainMenu as Menu } from "@/lib/finance-engine";
import type { Route } from "@/lib/routes";
import { THEMES, ThemeLock, UNIVERSES, usePageTheme, type UniverseKey } from "@/lib/themes";
import { Bar, Button, Card, Empty, Icon, Money, PageHeader, Quote } from "../ui";
import { AllocationPanel, ExpenseTracker, PlannedCard, RevenusCard } from "./BudgetPanels";
import { AnnuellesPage, CadeauxPage, CoursesPage, DettesPage, FixesPage } from "./CahierPages";
import CalendarView from "./CalendarView";
import { SynthesePage } from "./HomeView";
import { cardContent, carteStyle, money } from "./MainMenu";
import ProjectsView from "./ProjectsView";
import { CahierTabs, MonthSwitcher, type ViewProps } from "./shared";

type TabDef = { key: string; label: string };

/** Onglets de chaque univers (l'épargne garde ses propres onglets du cahier) */
export const UNIVERSE_TABS: Record<UniverseKey, TabDef[]> = {
  revenus: [],
  fixes: [
    { key: "fixes", label: "Fixes & abonnements" },
    { key: "annuelles", label: "Annuelles ÷ 12" },
    { key: "cadeaux", label: "Cadeaux & fêtes ÷ 12" },
    { key: "prevues", label: "Factures & achats prévus" },
  ],
  variables: [
    { key: "suivi", label: "Suivi des dépenses" },
    { key: "courses", label: "Courses & habitudes" },
    { key: "enveloppes", label: "Mes enveloppes" },
  ],
  epargne: [],
  dettes: [],
  reste: [
    { key: "synthese", label: "Synthèse" },
    { key: "repartir", label: "Répartir" },
    { key: "calendrier", label: "Calendrier" },
  ],
};

export function defaultTab(u: UniverseKey): string | undefined {
  return u === "epargne" ? "epargne" : UNIVERSE_TABS[u][0]?.key;
}

/** Détail affiché sous le montant, dans le bandeau */
function breakdown(u: UniverseKey, m: Menu, payDay: number): { label: string; value: string }[] {
  switch (u) {
    case "revenus":
      return [{ label: "Jour de paie", value: `le ${payDay}` }, { label: "Reste à vivre", value: money(m.resteAVivre) }];
    case "fixes":
      return [
        { label: "Fixes", value: money(m.depensesFixes.fixes) },
        { label: "Annuel ÷ 12", value: money(m.depensesFixes.annuel) },
        { label: "Cadeaux ÷ 12", value: money(m.depensesFixes.cadeaux) },
        ...(m.depensesFixes.prevues > 0 ? [{ label: "Prévus", value: money(m.depensesFixes.prevues) }] : []),
      ];
    case "variables":
      return [
        { label: "Prévu", value: money(m.depensesVariables.prevu) },
        { label: "Dépensé", value: money(m.depensesVariables.depense) },
        { label: "Reste", value: money(m.depensesVariables.reste) },
      ];
    case "epargne":
      return [
        { label: "Fonds d'urgence", value: money(m.epargne.urgence) },
        { label: "Projets", value: money(m.epargne.projets) },
        { label: "Voyages", value: money(m.epargne.voyages) },
        { label: "Défi 100 cases", value: money(m.epargne.defi) },
      ];
    case "dettes":
      return [
        { label: "Mensualités", value: `${money(m.dettes.mensualites)} / mois` },
        { label: "En cours", value: plural(m.dettes.enCours, "crédit") },
      ];
    case "reste":
      return [
        { label: "Revenus", value: money(m.revenus) },
        { label: "− Dépenses fixes", value: money(m.depensesFixes.total) },
        { label: "− Mensualités", value: money(m.dettes.mensualites) },
        ...(m.depensesVariables.depense > 0 ? [{ label: "Encore dispo", value: money(m.encoreDisponible) }] : []),
      ];
  }
}

/** Le bandeau d'en-tête : la carte du menu, en grand */
function UniverseHeader({ u, m, payDay, onBack }: { u: UniverseKey; m: Menu; payDay: number; onBack: () => void }) {
  const t = THEMES[u];
  const title = UNIVERSES.find((x) => x.key === u)!.title;
  const c = cardContent(u, m);
  return (
    <section className="carte-menu px-4 pb-4 pt-3" style={carteStyle(u)} aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <button onClick={onBack} className="-ml-1 inline-flex h-9 items-center gap-1 rounded-full bg-white/75 pl-2 pr-3.5 text-[13px] font-bold active:scale-95" style={{ color: t.dark }}>
          <Icon name="left" className="h-4 w-4" strokeWidth={2.4} /> Menu
        </button>
        {m.isForecast && <span className="rounded-full bg-white/75 px-2.5 py-1 text-[11px] font-bold" style={{ color: t.dark }}>Prévision</span>}
      </div>
      <h1 className="titre mt-3 text-[12.5px] font-medium uppercase tracking-[.07em]" style={{ color: t.dark }}>{title}</h1>
      <p className="num mt-1.5 text-[34px] font-medium leading-none tracking-[-0.01em]" style={{ color: t.ink }}>{money(c.amount)}</p>
      {c.sub && <p className="mt-1.5 text-[13px] leading-snug" style={{ color: t.dark }}>{c.sub}</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {breakdown(u, m, payDay).map((b) => (
          <span key={b.label} className="inline-flex items-center gap-1 rounded-full border bg-white/70 px-2.5 py-1 text-[12px]" style={{ borderColor: t.accent, color: t.dark }}>
            {b.label} <b className="num font-bold" style={{ color: t.ink }}>{b.value}</b>
          </span>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- */
function RevenusYear({ state, month, setMonth, today }: ViewProps) {
  const year = Number(month.slice(0, 4));
  const y = useMemo(() => computeYear(state, year, today), [state, year, today]);
  return (
    <Card title={<span className="etiquette">Mes revenus de {year}</span>} right={<Money value={y.totals.revenus} className="text-[15px] font-bold" />}>
      <ul className="divide-y divide-menthe">
        {y.rows.map((row) => (
          <li key={row.month}>
            <button onClick={() => { setMonth(row.month); window.scrollTo({ top: 0 }); }} aria-current={row.month === month ? "true" : undefined}
              className="flex w-full items-center gap-2 py-2 text-left text-[14px]">
              <span className={row.month === month ? "flex-1 font-bold capitalize text-sauge-fonce" : "flex-1 capitalize"}>{monthLabel(row.month, false)}</span>
              {row.future && row.revenus === 0 ? <span className="text-[12px] text-doux">à venir</span> : <Money value={row.revenus} className="font-semibold" />}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function EnvelopesPage({ report: r, open }: ViewProps & { open: (r: Route) => void }) {
  return (
    <div className="space-y-4">
      <PageHeader title="Mes enveloppes" subtitle="Le budget de chaque envie du quotidien, et ce qu'il en reste" />
      <Card title={<span className="etiquette">Enveloppes du mois</span>} subtitle="Les dépenses notées dans une catégorie du même nom sont déduites automatiquement.">
        {r.envelopes.length === 0 && <Empty>Aucune enveloppe pour l&apos;instant.</Empty>}
        <ul className="space-y-3">
          {r.envelopes.map((e) => (
            <li key={e.name}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-[14px]">
                <span className="font-semibold">{e.name}</span>
                <span className="text-[12px] text-doux"><Money value={e.spent} className="font-bold text-foret" /> / <Money value={e.budget} /></span>
              </div>
              <Bar value={e.spent} max={Math.max(e.budget, 1)} tone={e.remaining < 0 ? "corail" : "sauge"} />
              <p className="mt-0.5 text-right text-[11px] text-doux">{e.remaining < 0 ? `Dépassement : ${money(-e.remaining)}` : `Reste ${money(e.remaining)}`}</p>
            </li>
          ))}
        </ul>
        {r.otherSpent > 0 && <p className="mt-3 text-[12px] text-doux">Hors enveloppes : <Money value={r.otherSpent} className="font-bold text-foret" /></p>}
      </Card>
      <Card title={<span className="etiquette">Habitudes pré-réservées</span>} right={<Money value={r.habits} className="text-[15px] font-bold" />}>
        {r.habitLines.length === 0 ? <Empty>Essence, courses… je les retiens dès que tu les notes.</Empty> : (
          <ul className="divide-y divide-menthe">
            {r.habitLines.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-2 py-1.5 text-[14px]">
                <span>{h.name}</span>
                <span className="text-[12px] text-doux"><Money value={h.spent} className="font-bold text-foret" /> / <Money value={h.planned} /></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Button variant="soft" className="w-full" onClick={() => open({ view: "reste", tab: "repartir" })}>
        Ajuster mes enveloppes dans « Répartir » <Icon name="right" className="h-4 w-4" />
      </Button>
    </div>
  );
}

/* ---------------------------------------------------------------- */
export default function UniversePage(props: ViewProps & {
  universe: UniverseKey;
  tab?: string;
  onTab: (tab: string) => void;
  onBack: () => void;
  open: (r: Route) => void;
}) {
  const { universe: u, onTab, onBack, open, ...view } = props;
  usePageTheme(u);
  const m = useMemo(() => mainMenu(view.report), [view.report]);
  const tabs = UNIVERSE_TABS[u];
  const tab = props.tab ?? defaultTab(u);
  const showMonth = u !== "epargne" && !(u === "reste" && tab === "calendrier");

  return (
    <ThemeLock.Provider value={u}>
      <div className="space-y-4">
        <UniverseHeader u={u} m={m} payDay={view.state.profile.payDay} onBack={onBack} />
        {tabs.length > 0 && (
          <CahierTabs value={tab ?? ""} onChange={(t) => { onTab(t); window.scrollTo({ top: 0 }); }}
            pages={tabs.map((x) => ({ ...x, theme: u }))} />
        )}
        {showMonth && <MonthSwitcher month={view.month} setMonth={view.setMonth} today={view.today} />}

        {u === "revenus" && (
          <>
            <PageHeader title="Mes revenus" subtitle="Salaire, primes, aides : tout ce qui rentre ce mois-ci" />
            <RevenusCard {...view} />
            <RevenusYear {...view} />
            <Quote>Dès que le salaire est saisi, tout le reste se calcule tout seul.</Quote>
          </>
        )}

        {u === "fixes" && tab === "fixes" && <FixesPage {...view} />}
        {u === "fixes" && tab === "annuelles" && <AnnuellesPage {...view} />}
        {u === "fixes" && tab === "cadeaux" && <CadeauxPage {...view} />}
        {u === "fixes" && tab === "prevues" && (
          <>
            <PageHeader title="Factures & achats prévus" subtitle="Ce qui va tomber : je le note, je ne le subis pas" />
            <PlannedCard {...view} />
          </>
        )}

        {u === "variables" && tab === "suivi" && (
          <>
            <PageHeader title="Suivi des dépenses" subtitle="Chaque dépense notée, chaque euro retrouvé" />
            <ExpenseTracker {...view} title="Mes dépenses du mois" />
            <Button variant="soft" className="w-full" onClick={() => open({ view: "bilan", tab: "releve" })}>
              <Icon name="file" className="h-4 w-4" /> Relevé PDF des dépenses du mois
            </Button>
          </>
        )}
        {u === "variables" && tab === "courses" && <CoursesPage {...view} />}
        {u === "variables" && tab === "enveloppes" && <EnvelopesPage {...view} open={open} />}

        {u === "epargne" && <ProjectsView {...view} initialTab={tab as never} onTabChange={onTab} />}

        {u === "dettes" && <DettesPage {...view} />}

        {u === "reste" && tab === "synthese" && <SynthesePage {...view} />}
        {u === "reste" && tab === "repartir" && (
          <>
            <PageHeader title="Répartir mon reste à vivre" subtitle="Chaque euro reçoit une mission" />
            <AllocationPanel {...view} />
          </>
        )}
        {u === "reste" && tab === "calendrier" && <CalendarView {...view} />}

        <button onClick={onBack} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-ligne bg-white text-[14px] font-semibold text-sauge-fonce">
          <Icon name="left" className="h-4 w-4" /> Revenir au menu principal
        </button>
      </div>
    </ThemeLock.Provider>
  );
}
