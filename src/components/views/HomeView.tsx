"use client";
import { useMemo, useState } from "react";
import { addMonths, computeMonth, dateLabel, dateInMonth, formatEUR, monthLabel } from "@/lib/finance-engine";
import { Badge, Card, cx, Icon, inputCls, Money, PageHeader, Quote } from "../ui";
import { CahierTabs, MonthSwitcher, type ViewProps } from "./shared";
import { AnnuellesPage, CadeauxPage, CoursesPage, DettesPage, FixesPage, ObjectifsPage } from "./CahierPages";
import { AllocationPanel } from "./BudgetPanels";
import { PAGE_THEME, usePageTheme, type ThemeName } from "@/lib/themes";


function DepartPage(props: ViewProps) {
  const { report: r, state, month, setMonth, today, dispatch } = props;
  const [goal, setGoal] = useState(state.profile.annualGoal);
  const [why, setWhy] = useState(state.profile.annualGoalWhy);

  // Mois futur (ou salaire pas encore saisi) : prévision à partir du dernier salaire connu
  const fc = r.forecast;
  const income = fc.isForecast ? fc.income : r.income;
  const resteAVivre = fc.isForecast ? fc.resteAVivre : r.resteAVivre;
  const resteARepartir = fc.isForecast ? fc.resteARepartir : r.resteARepartir;
  const unallocated = fc.isForecast ? fc.unallocated : r.unallocated;
  const next = addMonths(month, 1);
  const nr = useMemo(() => computeMonth(state, next, today), [state, next, today]);

  const photo = [
    { label: "Revenus du mois", hint: fc.isForecast ? "prévision : dernier salaire" : undefined, value: income, tone: "text-sauge" },
    { label: "Dépenses fixes", hint: r.planned > 0 ? `dont ${formatEUR(r.planned)} prévus (factures, achats)` : "fixes + annuel ÷ 12 + cadeaux ÷ 12", value: r.photo.depensesFixes, tone: "text-foret" },
    { label: "Dépenses variables", hint: `dépensé : ${formatEUR(r.photo.depensesVariablesConstatees)}`, value: r.photo.depensesVariables, tone: "text-foret" },
    { label: "Épargne actuelle", value: r.photo.epargneActuelle, tone: "text-sauge" },
    { label: "Dettes à rembourser", hint: `${formatEUR(r.photo.mensualitesDettes)} / mois`, value: r.photo.dettesARembourser, tone: "text-[#a8432b]" },
    { label: "Reste à vivre", hint: fc.isForecast ? "prévision" : undefined, value: resteAVivre, tone: resteAVivre < 0 ? "text-[#a8432b]" : "text-sauge" },
  ];

  const steps = [
    { label: fc.isForecast ? "Revenus (prévision)" : "Revenus", value: income, kind: "in" as const },
    { label: "Fixes & abonnements", value: -r.fixed, kind: "out" as const },
    { label: "Dettes actives", value: -r.debts, kind: "out" as const },
    { label: "Provisions annuelles ÷ 12", value: -r.provisions, kind: "out" as const },
    { label: "Cadeaux & fêtes ÷ 12", value: -r.gifts, kind: "out" as const },
    { label: "Dépenses prévues (factures, achats)", value: -r.planned, kind: "out" as const },
    { label: "Habitudes pré-réservées", value: -r.habits, kind: "out" as const },
    { label: "Reste à répartir", value: resteARepartir, kind: "total" as const },
    { label: "Déjà réparti", value: -r.allocated, kind: "out" as const },
    { label: "Non réparti", value: unallocated, kind: "total" as const },
  ];
  const scale = Math.max(income, r.priorities, 1);

  // Échéances du mois prochain, visibles à l'avance
  const upcoming = [
    ...nr.fixedLines.map((f) => ({ day: f.dayOfMonth, label: f.name, amount: f.amount, tag: "fixe" })),
    ...nr.debtLines.filter((d) => d.active).map((d) => ({ day: d.dayOfMonth, label: d.name, amount: d.installment, tag: "crédit" })),
    ...nr.plannedLines.map((p) => ({ day: p.dayOfMonth, label: p.label, amount: p.amount, tag: p.kind === "facture" ? "facture" : p.kind === "achat" ? "achat" : "prévu" })),
  ].sort((a, b) => a.day - b.day);
  const [showAll, setShowAll] = useState(false);

  return (
    <div className="space-y-4">
      <MonthSwitcher month={month} setMonth={setMonth} today={today} />

      <PageHeader title="Mon point de départ" subtitle="Pas de jugement : juste une photo de ma situation aujourd'hui" />

      {r.alerts.length > 0 && (
        <div className="space-y-2">
          {r.alerts.slice(0, 3).map((a, i) => (
            <div key={i} className={cx("flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[13px] font-medium leading-snug",
              a.tone === "bravo" ? "bg-sauge/10 text-sauge-fonce" : a.tone === "attention" ? "bg-corail/12 text-[#8f3a24]" : "bg-white text-foret border border-ligne")}>
              <Icon name={a.tone === "bravo" ? "trophy" : a.tone === "attention" ? "heart" : "spark"} className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{a.text}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {photo.map((p) => (
          <div key={p.label} className="rounded-2xl border border-ligne bg-white px-3.5 py-3">
            <p className="etiquette">{p.label}</p>
            <Money value={p.value} className={cx("mt-0.5 block text-[19px] font-extrabold", p.tone)} />
            {p.hint && <p className="mt-0.5 text-[11px] leading-tight text-doux">{p.hint}</p>}
          </div>
        ))}
      </div>

      <Card title={<span className="etiquette">Mon objectif financier de l&apos;année</span>}>
        <textarea className={cx(inputCls, "h-20 py-2")} value={goal} onChange={(e) => setGoal(e.target.value)}
          onBlur={() => goal.trim() !== state.profile.annualGoal && dispatch({ type: "patch_profile", patch: { annualGoal: goal.trim() } })}
          placeholder="Ex. Constituer 3 mois de coussin de sécurité" aria-label="Mon objectif financier de l'année" />
      </Card>
      <Card title={<span className="etiquette">Pourquoi c&apos;est important pour moi</span>}>
        <textarea className={cx(inputCls, "h-20 py-2")} value={why} onChange={(e) => setWhy(e.target.value)}
          onBlur={() => why.trim() !== state.profile.annualGoalWhy && dispatch({ type: "patch_profile", patch: { annualGoalWhy: why.trim() } })}
          placeholder="Ex. Dormir tranquille, même si la voiture tombe en panne" aria-label="Pourquoi c'est important pour moi" />
      </Card>

      <Card title={<span className="etiquette">La cascade du mois</span>} subtitle={r.income > 0 ? `Calculée automatiquement dès l'entrée du salaire de ${monthLabel(month, false)}.` : fc.isForecast ? "Prévision avec ton dernier salaire : saisis le vrai montant le jour de paie." : "Ajoute ton salaire : je déduis tout le reste automatiquement."}
        right={fc.isForecast ? <Badge tone="ardoise">Prévision</Badge> : undefined}>
        <ol className="space-y-1.5">
          {steps.map((s) => (
            <li key={s.label} className={cx("grid grid-cols-[1fr_6.75rem] items-center gap-x-3", s.kind === "total" && "border-t border-menthe pt-1.5")}>
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className={cx("truncate text-[13px]", s.kind === "total" ? "font-bold text-foret" : "text-doux")}>{s.kind === "out" ? "− " : s.kind === "total" ? "= " : ""}{s.label}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-menthe">
                  <div className={cx("h-full rounded-full", s.kind === "in" ? "bg-sauge" : s.kind === "total" ? (s.value < 0 ? "bg-corail" : "bg-sauge-fonce") : "bg-eau")}
                    style={{ width: `${Math.min(100, (Math.abs(s.value) / scale) * 100)}%` }} />
                </div>
              </div>
              <Money value={s.value} className={cx("text-right text-[14px] font-bold", s.kind === "total" ? (s.value < 0 ? "text-[#a8432b]" : "text-sauge-fonce") : s.kind === "in" ? "text-sauge" : "text-foret")} />
            </li>
          ))}
        </ol>
      </Card>

      <Card title={<span className="etiquette">Aperçu de {monthLabel(next)}</span>} subtitle="Tes charges du mois prochain, visibles dès maintenant pour t'organiser en avance."
        right={<Badge tone="ardoise">À venir</Badge>}>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { l: "Salaire prévu", v: nr.incomeRecorded ? nr.income : nr.forecast.income },
            { l: "Charges fixes", v: nr.fixed },
            { l: "Crédits", v: nr.debts },
            { l: "Prévu (factures, achats)", v: nr.planned },
            { l: "Annuel & cadeaux ÷ 12", v: nr.provisions + nr.gifts },
            { l: "Habitudes", v: nr.habits },
          ].map((x) => (
            <div key={x.l} className="rounded-xl bg-menthe/70 px-1.5 py-2">
              <p className="text-[10px] font-semibold leading-tight text-doux">{x.l}</p>
              <Money value={x.v} className="text-[13px] font-bold" />
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-sauge/10 px-3 py-2.5">
          <span className="text-[13px] font-bold text-foret">Reste à répartir prévu</span>
          <Money value={nr.incomeRecorded ? nr.resteARepartir : nr.forecast.resteARepartir} className={cx("text-[17px] font-extrabold", (nr.incomeRecorded ? nr.resteARepartir : nr.forecast.resteARepartir) < 0 ? "text-[#a8432b]" : "text-sauge-fonce")} />
        </div>
        {nr.freedThisMonth.map((f) => <p key={f.id} className="mt-2 text-[12px] font-semibold text-sauge-fonce">« {f.name} » est terminé : {formatEUR(f.amount)} libérés à partir de {monthLabel(next, false)} !</p>)}
        {upcoming.length > 0 && (
          <ul className="mt-3 divide-y divide-menthe">
            {(showAll ? upcoming : upcoming.slice(0, 6)).map((u, i) => (
              <li key={i} className="flex items-center gap-2 py-1.5 text-[13px]">
                <span className="w-14 shrink-0 text-[11px] font-semibold text-doux">{dateLabel(dateInMonth(next, u.day))}</span>
                <span className="min-w-0 flex-1 truncate">{u.label}</span>
                <Badge tone={u.tag === "facture" || u.tag === "crédit" ? "corail" : u.tag === "achat" ? "ardoise" : "doux"}>{u.tag}</Badge>
                <Money value={u.amount} className="w-20 text-right font-bold" />
              </li>
            ))}
          </ul>
        )}
        {upcoming.length > 6 && <button className="mt-1 text-[12px] font-semibold text-sauge-fonce" onClick={() => setShowAll(!showAll)}>{showAll ? "Voir moins" : `Voir les ${upcoming.length} échéances`}</button>}
        <button onClick={() => setMonth(next)} className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-ligne text-[13px] font-semibold text-sauge-fonce hover:bg-menthe">
          Ouvrir {monthLabel(next, false)} pour prévoir une facture ou un achat <Icon name="right" className="h-4 w-4" />
        </button>
      </Card>

      <Quote>Chaque euro mis de côté est une promesse que tu te fais à toi-même.</Quote>

    </div>
  );
}

type Page = "depart" | "objectifs" | "fixes" | "annuelles" | "courses" | "cadeaux" | "dettes" | "repartir";

export const ACCUEIL_PAGES: { key: Page; label: string; theme: ThemeName }[] = [
  { key: "depart", label: "Mon point de départ", theme: PAGE_THEME.depart },
  { key: "objectifs", label: "Mes 4 objectifs", theme: PAGE_THEME.objectifs },
  { key: "fixes", label: "Dépenses fixes & abonnements", theme: PAGE_THEME.fixes },
  { key: "annuelles", label: "Mes dépenses annuelles", theme: PAGE_THEME.annuelles },
  { key: "courses", label: "Budget courses", theme: PAGE_THEME.courses },
  { key: "cadeaux", label: "Budget cadeaux & fêtes", theme: PAGE_THEME.cadeaux },
  { key: "dettes", label: "Mes dettes & remboursements", theme: PAGE_THEME.dettes },
  { key: "repartir", label: "Répartir mon reste à vivre", theme: PAGE_THEME.repartir },
];

/** Accueil : les pages « budget » du cahier, chacune dans sa couleur */
export default function HomeView(props: ViewProps) {
  const [page, setPage] = useState<Page>("depart");
  usePageTheme(ACCUEIL_PAGES.find((p) => p.key === page)!.theme);
  return (
    <div className="space-y-4">
      <CahierTabs value={page} onChange={(p) => { setPage(p); window.scrollTo({ top: 0 }); }} pages={ACCUEIL_PAGES} />
      {page !== "depart" && page !== "objectifs" && <MonthSwitcher month={props.month} setMonth={props.setMonth} today={props.today} />}
      {page === "depart" && <DepartPage {...props} />}
      {page === "objectifs" && <ObjectifsPage {...props} />}
      {page === "fixes" && <FixesPage {...props} />}
      {page === "annuelles" && <AnnuellesPage {...props} />}
      {page === "courses" && <CoursesPage {...props} />}
      {page === "cadeaux" && <CadeauxPage {...props} />}
      {page === "dettes" && <DettesPage {...props} />}
      {page === "repartir" && <><PageHeader title="Répartir mon reste à vivre" subtitle="Chaque euro reçoit une mission" /><AllocationPanel {...props} /></>}
    </div>
  );
}
