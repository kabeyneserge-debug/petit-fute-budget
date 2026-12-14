"use client";
import { useState } from "react";
import { formatEUR, monthLabel } from "@/lib/finance-engine";
import { Badge, Card, cx, Icon, Money, Quote, Tabs } from "../ui";
import { MonthSwitcher, type ViewProps } from "./shared";
import { AllocationPanel, ChargesPanel, JournalPanel } from "./BudgetPanels";

type Tab = "charges" | "repartir" | "journal";

export default function HomeView(props: ViewProps) {
  const { report: r, state, month, setMonth, today, dispatch } = props;
  const [tab, setTab] = useState<Tab>("charges");
  const [editGoal, setEditGoal] = useState(false);
  const [goal, setGoal] = useState(state.profile.annualGoal);
  const [why, setWhy] = useState(state.profile.annualGoalWhy);

  const photo = [
    { label: "Revenus du mois", value: r.photo.revenus, tone: "text-sauge" },
    { label: "Dépenses fixes", hint: "fixes + annuel ÷ 12 + cadeaux ÷ 12", value: r.photo.depensesFixes, tone: "text-foret" },
    { label: "Dépenses variables", hint: `dépensé : ${formatEUR(r.photo.depensesVariablesConstatees)}`, value: r.photo.depensesVariables, tone: "text-foret" },
    { label: "Épargne actuelle", value: r.photo.epargneActuelle, tone: "text-sauge" },
    { label: "Dettes à rembourser", hint: `${formatEUR(r.photo.mensualitesDettes)} / mois`, value: r.photo.dettesARembourser, tone: "text-[#a8432b]" },
    { label: "Reste à vivre", value: r.photo.resteAVivre, tone: r.photo.resteAVivre < 0 ? "text-[#a8432b]" : "text-sauge" },
  ];

  const steps = [
    { label: "Revenus", value: r.income, kind: "in" as const },
    { label: "Fixes & abonnements", value: -r.fixed, kind: "out" as const },
    { label: "Dettes actives", value: -r.debts, kind: "out" as const },
    { label: "Provisions annuelles ÷ 12", value: -r.provisions, kind: "out" as const },
    { label: "Cadeaux & fêtes ÷ 12", value: -r.gifts, kind: "out" as const },
    { label: "Habitudes pré-réservées", value: -r.habits, kind: "out" as const },
    { label: "Reste à répartir", value: r.resteARepartir, kind: "total" as const },
    { label: "Déjà réparti", value: -r.allocated, kind: "out" as const },
    { label: "Non réparti", value: r.unallocated, kind: "total" as const },
  ];
  const scale = Math.max(r.income, r.priorities, 1);

  return (
    <div className="space-y-4">
      <MonthSwitcher month={month} setMonth={setMonth} today={today} />

      <div>
        <h1 className="text-[22px] font-extrabold leading-tight text-foret">Ma photo de situation</h1>
        <p className="text-[13px] text-doux">Pas de jugement : juste une photo de ta situation aujourd&apos;hui.</p>
      </div>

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
            <p className="text-[12px] font-semibold text-doux">{p.label}</p>
            <Money value={p.value} className={cx("mt-0.5 block text-[19px] font-extrabold", p.tone)} />
            {p.hint && <p className="mt-0.5 text-[11px] leading-tight text-doux">{p.hint}</p>}
          </div>
        ))}
      </div>

      <Card title="Mon objectif financier de l'année" right={<button className="text-[13px] font-semibold text-sauge" onClick={() => { setGoal(state.profile.annualGoal); setWhy(state.profile.annualGoalWhy); setEditGoal(!editGoal); }}>{editGoal ? "Fermer" : "Modifier"}</button>}>
        {editGoal ? (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); dispatch({ type: "patch_profile", patch: { annualGoal: goal.trim(), annualGoalWhy: why.trim() } }); setEditGoal(false); }}>
            <input className="h-10 w-full rounded-xl border border-ligne px-3" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex. 3 mois de coussin de sécurité" aria-label="Objectif" />
            <textarea className="min-h-[72px] w-full rounded-xl border border-ligne px-3 py-2" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Pourquoi c'est important pour moi" aria-label="Pourquoi" />
            <button className="h-10 w-full rounded-xl bg-sauge font-semibold text-white">Enregistrer</button>
          </form>
        ) : state.profile.annualGoal ? (
          <>
            <p className="text-[16px] font-bold text-sauge-fonce">{state.profile.annualGoal}</p>
            {state.profile.annualGoalWhy && <p className="mt-1 text-[13px] text-doux"><span className="font-semibold">Pourquoi c&apos;est important pour moi : </span>{state.profile.annualGoalWhy}</p>}
          </>
        ) : (
          <p className="text-[13px] text-doux">Un budget n&apos;est pas une prison, c&apos;est une carte pour aller où tu veux. Où veux-tu aller cette année ?</p>
        )}
      </Card>

      <Card title="La cascade du mois" subtitle={r.income > 0 ? `Calculée automatiquement dès l'entrée du salaire de ${monthLabel(month, false)}.` : "Ajoute ton salaire : je déduis tout le reste automatiquement."}
        right={!r.incomeRecorded && r.incomeProjected > 0 ? <Badge tone="ardoise">Prévision</Badge> : undefined}>
        <ol className="space-y-1.5">
          {steps.map((s) => (
            <li key={s.label} className={cx("grid grid-cols-[1fr_6.75rem] items-center gap-x-3", s.kind === "total" && "border-t border-menthe pt-1.5")}>
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className={cx("truncate text-[13px]", s.kind === "total" ? "font-bold text-foret" : "text-doux")}>{s.kind === "out" ? "− " : s.kind === "total" ? "= " : ""}{s.label}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-menthe">
                  <div className={cx("h-full rounded-full", s.kind === "in" ? "bg-sauge" : s.kind === "total" ? (s.value < 0 ? "bg-corail" : "bg-ardoise") : "bg-eau")}
                    style={{ width: `${Math.min(100, (Math.abs(s.value) / scale) * 100)}%` }} />
                </div>
              </div>
              <Money value={s.value} className={cx("text-right text-[14px] font-bold", s.kind === "total" ? (s.value < 0 ? "text-[#a8432b]" : "text-ardoise") : s.kind === "in" ? "text-sauge" : "text-foret")} />
            </li>
          ))}
        </ol>
      </Card>

      <Quote>Chaque euro mis de côté est une promesse que tu te fais à toi-même.</Quote>

      <Tabs<Tab> value={tab} onChange={setTab} options={[
        { value: "charges", label: "Revenus & charges" },
        { value: "repartir", label: `Répartir · ${formatEUR(r.unallocated)}` },
        { value: "journal", label: "Journal" },
      ]} />
      {tab === "charges" && <ChargesPanel {...props} />}
      {tab === "repartir" && <AllocationPanel {...props} />}
      {tab === "journal" && <JournalPanel {...props} />}
    </div>
  );
}
