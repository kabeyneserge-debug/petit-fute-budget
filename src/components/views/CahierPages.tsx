"use client";
/**
 * Pages du « Cahier Budget Serein », avec leurs intitulés exacts :
 * Comment utiliser ce cahier & Mes 4 objectifs · Dépenses fixes & abonnements ·
 * Mes dépenses annuelles · Budget courses · Budget cadeaux & fêtes ·
 * Mes dettes & remboursements · Suivi mensuel (Mois n° 1 à 12) & Suivi des dépenses.
 */
import { useMemo, useState } from "react";
import { uid } from "@/lib/actions";
import {
  addMonths, dateLabel, formatEUR, habitReport, MONTH_QUOTES, monthLabel, monthNumber, monthSavingsLines, smoothedMonthly, sum,
} from "@/lib/finance-engine";
import { MONTH_THEMES, OBJECTIVE_THEMES, themeVars } from "@/lib/themes";
import type { RecurringHabit } from "@/lib/types";
import { AddForm, AmountInput, Bar, Button, Card, Check, cx, Empty, Field, Gauge, Icon, inputCls, Money, PageHeader, parseEurosInput, Quote, THead, TotalLine } from "../ui";
import { Del, ExpenseTracker, PlannedCard, RevenusCard } from "./BudgetPanels";
import { MonthSwitcher, type ViewProps } from "./shared";

const MONTH_NAMES = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const SHORT_MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const shortMonth = (m: string) => `${SHORT_MONTHS[Number(m.slice(5)) - 1]} ${m.slice(2, 4)}`;

/* ================================================================== */
/* Comment utiliser ce cahier & Mes 4 objectifs                         */
/* ================================================================== */
export function ObjectifsPage({ state, dispatch, toast }: ViewProps) {
  const steps = [
    "Note ton point de départ : sans pression, sans jugement.",
    "Choisis tes projets d'épargne : voyage, imprévus, plaisir…",
    "Remplis un mois à la fois. Tu commences quand tu veux, écris juste le mois.",
    "Fais ton bilan, félicite-toi et ajuste pour le mois suivant.",
  ];
  const objectives = state.profile.objectives;
  const save = (i: number, patch: Partial<(typeof objectives)[number]>) =>
    dispatch({ type: "patch_profile", patch: { objectives: objectives.map((o, k) => (k === i ? { ...o, ...patch } : o)) } });
  return (
    <div className="space-y-4">
      <PageHeader title="Comment utiliser ce cahier" subtitle="4 étapes simples, à ton rythme" />
      <ol className="space-y-2.5">
        {steps.map((t, i) => (
          <li key={i} className="flex items-center gap-3 rounded-2xl border border-ligne bg-white px-3.5 py-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-eau text-[14px] font-bold text-foret">{i + 1}</span>
            <span className="text-[14px] leading-snug text-foret">{t}</span>
          </li>
        ))}
      </ol>
      <h2 className="text-center text-[18px] font-bold text-foret"><span className="text-corail">♥</span> Mes 4 objectifs <span className="text-corail">♥</span></h2>
      <div className="grid grid-cols-2 gap-2.5">
        {objectives.map((o, i) => (
          <div key={i} className="rounded-2xl border p-3" style={{ ...themeVars(OBJECTIVE_THEMES[i]), background: "var(--color-panel)", borderColor: "var(--color-ligne)" }}>
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-eau text-[13px] font-bold text-foret">{i + 1}</span>
              <span className="titre text-[13px] font-semibold text-foret">Objectif {i + 1}</span>
              <span className="ml-auto"><Check checked={o.done} label={`Objectif ${i + 1} atteint`} onChange={() => { save(i, { done: !o.done }); if (!o.done && o.title) toast(`Bravo ! « ${o.title} » est atteint.`, "bravo"); }} /></span>
            </div>
            <textarea defaultValue={o.title} onBlur={(e) => e.target.value !== o.title && save(i, { title: e.target.value.trim() })} rows={3}
              placeholder="Mon objectif…" aria-label={`Objectif ${i + 1}`}
              className={cx("mt-2 w-full resize-none rounded-xl border border-white/70 bg-white/70 px-2.5 py-2 text-[14px] text-foret outline-none focus:border-sauge", o.done && "line-through")} />
            <label className="mt-2 block">
              <span className="etiquette">Pour le</span>
              <input type="date" defaultValue={o.forDate ?? ""} onChange={(e) => save(i, { forDate: e.target.value || null })}
                className="mt-1 h-9 w-full rounded-lg border border-white/70 bg-white/70 px-2 text-[13px] text-foret" />
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Dépenses fixes & abonnements                                         */
/* ================================================================== */
export function FixesPage({ state, report: r, dispatch }: ViewProps) {
  const fixes = state.fixedExpenses.filter((f) => !f.isSubscription).sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  const subs = state.fixedExpenses.filter((f) => f.isSubscription).sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  const [f, setF] = useState({ name: "", amount: "", day: "" });
  const [s, setS] = useState({ name: "", amount: "", day: "", renewal: "" });
  const tplF = "minmax(0,1fr) 6.5rem 4.2rem 2rem";
  const tplS = "minmax(0,1fr) 5.6rem 6.4rem 3.4rem";
  const upd = (id: string, item: Record<string, unknown>) => dispatch({ type: "upsert", collection: "fixedExpenses", item: { id, ...item } });
  return (
    <div className="space-y-4">
      <PageHeader title="Dépenses fixes & abonnements" subtitle="Ce qui tombe chaque mois, sans surprise" />
      <Card>
        <THead cols={["Dépense fixe", "Montant", "Jour du mois", ""]} template={tplF} />
        {fixes.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Loyer, assurance, électricité, mutuelle…</p>}
        {fixes.map((x) => (
          <div key={x.id} className="grid items-center gap-2 border-b border-menthe px-1 py-2 last:border-0" style={{ gridTemplateColumns: tplF }}>
            <span className="hyphens-auto pl-2 text-[13.5px] font-semibold leading-tight" lang="fr">{x.name}</span>
            <AmountInput label={x.name} value={x.amount} onCommit={(c) => upd(x.id, { amount: c })} />
            <select className="h-10 rounded-xl border border-ligne bg-white px-1 text-center text-[14px]" value={x.dayOfMonth} onChange={(e) => upd(x.id, { dayOfMonth: Number(e.target.value) })} aria-label={`Jour du mois ${x.name}`}>
              {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
            <Del label={x.name} onClick={() => dispatch({ type: "remove", collection: "fixedExpenses", id: x.id })} />
          </div>
        ))}
        <AddForm label="Ajouter une dépense fixe" valid={!!f.name.trim() && parseEurosInput(f.amount) != null}
          onSubmit={() => { dispatch({ type: "upsert", collection: "fixedExpenses", item: { id: uid(), name: f.name.trim(), amount: parseEurosInput(f.amount)!, dayOfMonth: Math.min(31, Math.max(1, Number(f.day) || state.profile.payDay)), isSubscription: false, keep: true, renewal: null } }); setF({ name: "", amount: "", day: "" }); }}>
          <input className={inputCls} placeholder="Dépense fixe (ex. Loyer)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Dépense fixe" />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} inputMode="decimal" placeholder="Montant €" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} aria-label="Montant" />
            <input className={inputCls} inputMode="numeric" placeholder="Jour du mois" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} aria-label="Jour du mois" />
          </div>
        </AddForm>
        <TotalLine label="Total mensuel" value={r.fixed}>
          {subs.length > 0 && <p className="mt-0.5 text-right text-[11px] text-doux">dont abonnements : {formatEUR(sum(subs.map((x) => x.amount)))}</p>}
        </TotalLine>
      </Card>

      <Card>
        <THead cols={["Abonnement", "Prix", "Renouvellement", "Garder ?"]} template={tplS} />
        {subs.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Streaming, téléphone, box, salle de sport…</p>}
        {subs.map((x) => (
          <div key={x.id} className="grid items-center gap-2 border-b border-menthe px-1 py-2 last:border-0" style={{ gridTemplateColumns: tplS }}>
            <span className="flex min-w-0 items-center gap-1 pl-2">
              <span className={cx("hyphens-auto text-[13.5px] font-semibold leading-tight", !x.keep && "text-doux line-through decoration-corail")} lang="fr">{x.name}</span>
            </span>
            <AmountInput label={x.name} value={x.amount} onCommit={(c) => upd(x.id, { amount: c })} />
            <input type="date" className="h-10 w-full rounded-xl border border-ligne bg-white px-1 text-[12px]" defaultValue={x.renewal ?? ""} onChange={(e) => upd(x.id, { renewal: e.target.value || null })} aria-label={`Renouvellement ${x.name}`} />
            <button onClick={() => upd(x.id, { keep: !x.keep })} aria-label={`Garder ${x.name}`}
              className={cx("h-9 rounded-xl text-[12px] font-bold", x.keep ? "bg-eau text-foret" : "bg-corail/20 text-[#9a3f27]")}>{x.keep ? "Oui" : "Non"}</button>
          </div>
        ))}
        <AddForm label="Ajouter un abonnement" valid={!!s.name.trim() && parseEurosInput(s.amount) != null}
          onSubmit={() => { dispatch({ type: "upsert", collection: "fixedExpenses", item: { id: uid(), name: s.name.trim(), amount: parseEurosInput(s.amount)!, dayOfMonth: Math.min(31, Math.max(1, Number(s.day) || state.profile.payDay)), isSubscription: true, keep: true, renewal: s.renewal || null } }); setS({ name: "", amount: "", day: "", renewal: "" }); }}>
          <input className={inputCls} placeholder="Abonnement (ex. Streaming)" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} aria-label="Abonnement" />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} inputMode="decimal" placeholder="Prix € / mois" value={s.amount} onChange={(e) => setS({ ...s, amount: e.target.value })} aria-label="Prix" />
            <input className={inputCls} inputMode="numeric" placeholder="Jour du prélèvement" value={s.day} onChange={(e) => setS({ ...s, day: e.target.value })} aria-label="Jour" />
          </div>
          <Field label="Renouvellement"><input className={inputCls} type="date" value={s.renewal} onChange={(e) => setS({ ...s, renewal: e.target.value })} /></Field>
        </AddForm>
        {r.toCancel.length > 0 && <p className="mt-3 rounded-xl bg-panel px-3 py-2 text-[13px] text-foret">« Garder ? Non » : {formatEUR(sum(r.toCancel.map((t) => t.amount)))} par mois à récupérer en résiliant.</p>}
      </Card>
    </div>
  );
}

/* ================================================================== */
/* Mes dépenses annuelles                                               */
/* ================================================================== */
export function AnnuellesPage({ state, report: r, month, dispatch }: ViewProps) {
  const [p, setP] = useState({ name: "", amount: "", due: "" });
  const tpl = "minmax(0,1fr) 6.2rem 4.8rem 4.4rem";
  const upd = (id: string, item: Record<string, unknown>) => dispatch({ type: "upsert", collection: "annualProvisions", item: { id, ...item } });
  return (
    <div className="space-y-4">
      <PageHeader title="Mes dépenses annuelles" subtitle="Celles qui arrivent une fois par an : je les anticipe">
        <p className="mx-auto mt-1 max-w-[40ch] text-[11.5px] text-doux">(ex. : impôts, assurances, vacances, rentrée scolaire, fêtes de fin d&apos;année, entretien auto, santé, réparations maison, abonnements annuels, loisirs…)</p>
      </PageHeader>
      <Card>
        <THead cols={["Dépense", "Montant", "Échéance", "Par mois"]} template={tpl} />
        {state.annualProvisions.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Plus de mauvaise surprise : liste-les une fois pour toutes.</p>}
        {state.annualProvisions.map((x) => (
          <div key={x.id} className="border-b border-menthe px-1 py-2 last:border-0">
            <div className="flex items-start justify-between gap-2 pl-2">
              <span className="text-[14px] font-semibold leading-snug">{x.name}</span>
              <button aria-label={`Supprimer ${x.name}`} className="mt-0.5 text-doux/50 hover:text-corail" onClick={() => dispatch({ type: "remove", collection: "annualProvisions", id: x.id })}><Icon name="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-1.5 grid items-center gap-2" style={{ gridTemplateColumns: tpl }}>
              <span />
              <AmountInput label={x.name} value={x.annualAmount} onCommit={(c) => upd(x.id, { annualAmount: c })} />
              <select className="h-10 rounded-xl border border-ligne bg-white px-0.5 text-[12px]" value={x.dueMonth ?? ""} onChange={(e) => upd(x.id, { dueMonth: Number(e.target.value) || null })} aria-label={`Échéance ${x.name}`}>
                <option value="">—</option>
                {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m.length > 4 ? `${m.slice(0, 4)}.` : m}</option>)}
              </select>
              <Money value={Math.round(x.annualAmount / 12)} className="text-right text-[13px] font-bold text-sauge-fonce" />
            </div>
          </div>
        ))}
        <AddForm label="Ajouter une dépense annuelle" valid={!!p.name.trim() && !!parseEurosInput(p.amount)}
          onSubmit={() => { dispatch({ type: "upsert", collection: "annualProvisions", item: { id: uid(), name: p.name.trim(), annualAmount: parseEurosInput(p.amount)!, dueMonth: Number(p.due) || null } }); setP({ name: "", amount: "", due: "" }); }}>
          <input className={inputCls} placeholder="Dépense (ex. Assurance auto)" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} aria-label="Dépense" />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} inputMode="decimal" placeholder="Montant annuel €" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} aria-label="Montant" />
            <select className={inputCls} value={p.due} onChange={(e) => setP({ ...p, due: e.target.value })} aria-label="Échéance">
              <option value="">Échéance</option>
              {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </div>
        </AddForm>
        <TotalLine label="Total annuel" value={r.provisionsAnnual}>
          <p className="mt-1.5 text-[13px] text-foret">À mettre de côté chaque mois : total ÷ 12 = <b className="num text-sauge-fonce">{formatEUR(smoothedMonthly(r.provisionsAnnual, month))}</b></p>
        </TotalLine>
      </Card>
    </div>
  );
}

/* ================================================================== */
/* Budget courses                                                       */
/* ================================================================== */
export function CoursesPage({ state, month, today, dispatch, toast }: ViewProps) {
  const year = Number(month.slice(0, 4));
  const courses = state.habits.find((h) => /course/i.test(h.name) || /course/i.test(h.category));
  const others = state.habits.filter((h) => h !== courses);
  const [weekly, setWeekly] = useState("");
  const [tip, setTip] = useState("");
  const rows = useMemo(() => courses ? Array.from({ length: 12 }, (_, i) => {
    const m = `${year}-${String(i + 1).padStart(2, "0")}`;
    return { m, ...habitReport(state, courses, m) };
  }) : [], [state, courses, year]);
  const current = courses ? habitReport(state, courses, month) : null;
  const tpl = "minmax(0,1fr) 5.2rem 5.2rem 5.2rem";
  const tips = state.profile.groceryTips;
  return (
    <div className="space-y-4">
      <PageHeader title="Budget courses" subtitle="Manger bien sans me faire peur à la caisse" />
      {courses && current ? (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-ligne bg-white p-3">
              <p className="etiquette">Par semaine</p>
              <AmountInput className="mt-1.5" label="Budget courses par semaine" value={courses.frequency === "weekly" ? courses.amount : Math.round(courses.amount / 4)}
                onCommit={(c) => { dispatch({ type: "remember_habit", name: courses.name, amount: c, frequency: "weekly", date: today, source: "user" }); toast(`Budget courses : ${formatEUR(c)} par semaine. Tout est recalculé.`); }} />
            </div>
            <div className="rounded-2xl border border-ligne bg-white p-3">
              <p className="etiquette">Par mois</p>
              <Money value={current.planned} className="mt-2.5 block text-[20px] font-extrabold text-sauge-fonce" />
              <p className="text-[11px] text-doux">{courses.frequency === "weekly" ? `${current.occurrences.length} semaines en ${monthLabel(month, false)}` : "montant mensuel"}</p>
            </div>
          </div>
          <Card>
            <THead cols={["Mois", "Prévu", "Dépensé", "Écart"]} template={tpl} />
            {rows.map((x) => (
              <div key={x.m} className={cx("grid items-center gap-2 border-b border-menthe px-3 py-1.5 text-[13px] last:border-0", x.m === month && "rounded-lg bg-panel")} style={{ gridTemplateColumns: tpl }}>
                <span className="font-semibold capitalize">{MONTH_NAMES[Number(x.m.slice(5)) - 1]}</span>
                <Money value={x.planned} className="text-right" />
                <span className="text-right">{x.spent ? <Money value={x.spent} /> : "—"}</span>
                <span className={cx("text-right font-bold", x.spent === 0 ? "text-doux/60" : x.gap >= 0 ? "text-sauge-fonce" : "text-[#a8432b]")}>{x.spent ? <Money value={x.gap} signed /> : "—"}</span>
              </div>
            ))}
          </Card>
        </>
      ) : (
        <Card title="Mon budget courses" subtitle="Combien veux-tu prévoir par semaine ?">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = parseEurosInput(weekly); if (c) dispatch({ type: "remember_habit", name: "Courses", amount: c, frequency: "weekly", date: today, source: "user" }); }}>
            <input className={inputCls} inputMode="decimal" placeholder="Ex. 85 €" value={weekly} onChange={(e) => setWeekly(e.target.value)} aria-label="Budget courses par semaine" />
            <Button type="submit" small className="shrink-0">Valider</Button>
          </form>
        </Card>
      )}

      <Card title={<span className="etiquette">Mes astuces pour dépenser moins</span>}>
        <ul className="space-y-1.5">
          {tips.map((t, i) => (
            <li key={i} className="flex items-start gap-2 text-[14px]">
              <span className="mt-1 text-sauge">✿</span><span className="flex-1">{t}</span>
              <button aria-label="Retirer l'astuce" className="text-doux/50 hover:text-corail" onClick={() => dispatch({ type: "patch_profile", patch: { groceryTips: tips.filter((_, k) => k !== i) } })}><Icon name="close" className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (tip.trim()) { dispatch({ type: "patch_profile", patch: { groceryTips: [...tips, tip.trim()] } }); setTip(""); } }}>
          <input className={inputCls} placeholder="Ma nouvelle astuce" value={tip} onChange={(e) => setTip(e.target.value)} aria-label="Nouvelle astuce" />
          <Button type="submit" small variant="soft" className="shrink-0">Ajouter</Button>
        </form>
      </Card>

      {others.length > 0 && <OtherHabits habits={others} state={state} month={month} today={today} dispatch={dispatch} />}
    </div>
  );
}

function OtherHabits({ habits, state, month, today, dispatch }: { habits: RecurringHabit[] } & Pick<ViewProps, "state" | "month" | "today" | "dispatch">) {
  return (
    <Card title={<span className="etiquette">Mes autres habitudes (mémorisées par l&apos;IA)</span>} subtitle="Pré-réservées dès le salaire. Change un montant : l'IA retient la nouvelle habitude.">
      {habits.map((h) => {
        const rep = habitReport(state, h, month);
        return (
          <div key={h.id} className="border-b border-menthe py-2.5 last:border-0">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{h.name}</p>
                <button className="text-[11px] font-semibold text-sauge-fonce" onClick={() => dispatch({ type: "upsert", collection: "habits", item: { id: h.id, frequency: h.frequency === "weekly" ? "monthly" : "weekly" } })}>
                  {h.frequency === "weekly" ? `par semaine · ${rep.occurrences.length} fois ce mois` : "par mois"} ⇄
                </button>
              </div>
              <AmountInput className="w-28" label={h.name} value={h.amount} onCommit={(c) => dispatch({ type: "remember_habit", name: h.name, amount: c, date: today, source: "user" })} />
              <Del label={h.name} onClick={() => dispatch({ type: "remove", collection: "habits", id: h.id })} />
            </div>
            <p className="mt-1 text-[12px] text-doux">Prévu {formatEUR(rep.planned)} · dépensé {formatEUR(rep.spent)} · écart <b className={rep.gap >= 0 ? "text-sauge-fonce" : "text-[#a8432b]"}>{formatEUR(rep.gap)}</b></p>
          </div>
        );
      })}
    </Card>
  );
}

/* ================================================================== */
/* Budget cadeaux & fêtes                                               */
/* ================================================================== */
export function CadeauxPage({ state, report: r, month, dispatch }: ViewProps) {
  const [g, setG] = useState({ occasion: "", person: "", date: "", planned: "" });
  const tpl = "minmax(0,1fr) 3.6rem 5.6rem 5.6rem";
  const gifts = [...state.giftBudgets].sort((a, b) => ((a.date ?? "9") < (b.date ?? "9") ? -1 : 1));
  const upd = (id: string, item: Record<string, unknown>) => dispatch({ type: "upsert", collection: "giftBudgets", item: { id, ...item } });
  return (
    <div className="space-y-4">
      <PageHeader title="Budget cadeaux & fêtes" subtitle="Plus de mauvaises surprises : je prévois toute l'année">
        <p className="mx-auto mt-1 max-w-[40ch] text-[11.5px] text-doux">(ex. : Noël, anniversaires, fête des mères, fête des pères, Saint-Valentin, Pâques, naissance, mariage, baptême…)</p>
      </PageHeader>
      <Card>
        <THead cols={["Occasion / Personne", "Date", "Budget", "Dépensé"]} template={tpl} />
        {gifts.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Note chaque occasion de l&apos;année.</p>}
        {gifts.map((x) => (
          <div key={x.id} className="border-b border-menthe px-1 py-2 last:border-0">
            <div className="flex items-start justify-between gap-2 pl-2">
              <span className="text-[14px] font-semibold leading-snug">{x.occasion}{x.person && <span className="font-normal text-doux"> · {x.person}</span>}</span>
              <button aria-label={`Supprimer ${x.occasion}`} className="mt-0.5 text-doux/50 hover:text-corail" onClick={() => dispatch({ type: "remove", collection: "giftBudgets", id: x.id })}><Icon name="close" className="h-4 w-4" /></button>
            </div>
            <div className="mt-1.5 grid items-center gap-2" style={{ gridTemplateColumns: tpl }}>
              <span />
              <span className="text-center text-[12px] text-doux">{x.date ? dateLabel(x.date) : "—"}</span>
              <AmountInput label={`Budget ${x.occasion}`} value={x.planned} onCommit={(c) => upd(x.id, { planned: c })} />
              <AmountInput label={`Dépensé ${x.occasion}`} value={x.spent} onCommit={(c) => upd(x.id, { spent: c })} />
            </div>
          </div>
        ))}
        <AddForm label="Ajouter une occasion" valid={!!g.occasion.trim() && parseEurosInput(g.planned) != null}
          onSubmit={() => { dispatch({ type: "upsert", collection: "giftBudgets", item: { id: uid(), occasion: g.occasion.trim(), person: g.person.trim(), date: g.date || null, planned: parseEurosInput(g.planned)!, spent: 0 } }); setG({ occasion: "", person: "", date: "", planned: "" }); }}>
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Occasion" value={g.occasion} onChange={(e) => setG({ ...g, occasion: e.target.value })} aria-label="Occasion" />
            <input className={inputCls} placeholder="Personne" value={g.person} onChange={(e) => setG({ ...g, person: e.target.value })} aria-label="Personne" />
            <input className={inputCls} type="date" value={g.date} onChange={(e) => setG({ ...g, date: e.target.value })} aria-label="Date" />
            <input className={inputCls} inputMode="decimal" placeholder="Budget €" value={g.planned} onChange={(e) => setG({ ...g, planned: e.target.value })} aria-label="Budget" />
          </div>
        </AddForm>
        <TotalLine label="Total de l'année" value={r.giftsAnnual}>
          <p className="mt-1.5 text-[13px] text-foret">À mettre de côté chaque mois : total ÷ 12 = <b className="num text-sauge-fonce">{formatEUR(smoothedMonthly(r.giftsAnnual, month))}</b></p>
          <p className="text-[11px] text-doux">Déjà dépensé : {formatEUR(r.giftsSpent)}</p>
        </TotalLine>
      </Card>
    </div>
  );
}

/* ================================================================== */
/* Mes dettes & remboursements                                          */
/* ================================================================== */
export function DettesPage({ state, report: r, month, dispatch }: ViewProps) {
  const mb = state.months.find((m) => m.month === month);
  const [small, setSmall] = useState(mb?.smallVictory ?? "");
  const [d, setD] = useState({ name: "", monthly: "", total: "", paid: "", initial: "", day: "" });
  return (
    <div className="space-y-4">
      <PageHeader title="Mes dettes & remboursements" subtitle="Un pas à la fois : tu avances déjà" />
      <Card>
        <THead cols={["Dette · Total", "Mensualité", "Reste dû", "Fin"]} template="minmax(0,1fr) 5rem 4.8rem 3.6rem" />
        {r.debtLines.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Aucun crédit en cours : une belle liberté !</p>}
        {r.debtLines.map((x) => {
          const debt = state.debts.find((dd) => dd.id === x.id)!;
          const total = debt.initialTotal || (x.totalMonths ?? 0) * debt.monthlyPayment;
          return (
            <div key={x.id} className="border-b border-menthe py-2.5 last:border-0">
              <div className="grid items-center gap-2 px-3 text-[13px]" style={{ gridTemplateColumns: "minmax(0,1fr) 5rem 4.8rem 3.6rem" }}>
                <span className="min-w-0"><span className="block text-[14px] font-semibold leading-tight">{x.name}</span><span className="text-[11px] text-doux">total {formatEUR(total)}</span></span>
                <Money value={debt.monthlyPayment} className="text-right font-bold" />
                <Money value={x.remainingAfter} className="text-right" />
                <span className="text-right text-[11px] text-doux">{x.endMonth ? shortMonth(x.endMonth) : "—"}</span>
              </div>
              <div className="mt-2 flex items-center gap-2 px-3">
                <div className="flex-1"><Gauge percent={x.progressPct} compact label={`Remboursement ${x.name}`} /></div>
                <span className="text-[11px] text-doux">{x.active ? `${x.installmentIndex}${x.totalMonths ? `/${x.totalMonths}` : ""}` : "Terminé ✓"}</span>
                <Del label={x.name} onClick={() => dispatch({ type: "remove", collection: "debts", id: x.id })} />
              </div>
              {x.closesThisMonth && <p className="mt-1 px-3 text-[12px] font-semibold text-sauge-fonce">Dernière échéance ce mois-ci : {formatEUR(debt.monthlyPayment)} libérés dès le mois prochain !</p>}
            </div>
          );
        })}
        <AddForm label="Ajouter une dette" valid={!!d.name.trim() && !!parseEurosInput(d.monthly)}
          onSubmit={() => {
            const monthly = parseEurosInput(d.monthly)!;
            const total = Number(d.total) || null;
            const paid = Number(d.paid) || 0;
            dispatch({ type: "upsert", collection: "debts", item: {
              id: uid(), name: d.name.trim(), monthlyPayment: monthly, totalMonths: total, monthsPaid: paid,
              initialTotal: parseEurosInput(d.initial) ?? (total ? total * monthly : 0),
              remainingDue: total ? Math.max(0, total - paid) * monthly : 0,
              referenceMonth: month, dayOfMonth: Math.min(31, Math.max(1, Number(d.day) || state.profile.payDay)),
            } });
            setD({ name: "", monthly: "", total: "", paid: "", initial: "", day: "" });
          }}>
          <input className={inputCls} placeholder="Dette (ex. Crédit auto)" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} aria-label="Dette" />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Mensualité €"><input className={inputCls} inputMode="decimal" value={d.monthly} onChange={(e) => setD({ ...d, monthly: e.target.value })} /></Field>
            <Field label="Total €"><input className={inputCls} inputMode="decimal" value={d.initial} onChange={(e) => setD({ ...d, initial: e.target.value })} /></Field>
            <Field label="Durée (mois)"><input className={inputCls} inputMode="numeric" value={d.total} onChange={(e) => setD({ ...d, total: e.target.value })} /></Field>
            <Field label="Mois déjà payés"><input className={inputCls} inputMode="numeric" value={d.paid} onChange={(e) => setD({ ...d, paid: e.target.value })} /></Field>
          </div>
        </AddForm>
        <TotalLine label="Mensualités ce mois-ci" value={r.debts}>
          <p className="mt-0.5 text-right text-[11px] text-doux">Reste dû au total : {formatEUR(r.debtsRemaining)}</p>
        </TotalLine>
      </Card>

      <Card title={<span className="etiquette">Ma petite victoire du mois</span>}>
        <textarea className={cx(inputCls, "h-20 py-2")} value={small} onChange={(e) => setSmall(e.target.value)}
          onBlur={() => small !== (mb?.smallVictory ?? "") && dispatch({ type: "patch_month", month, patch: { smallVictory: small.trim() } })}
          placeholder="Ex. J'ai payé ma mensualité sans stress" aria-label="Ma petite victoire du mois" />
      </Card>
    </div>
  );
}

/* ================================================================== */
/* Suivi mensuel : Mois n° 1 à 12 & Suivi des dépenses                  */
/* ================================================================== */
export function SuiviMensuelPage(props: ViewProps & { onOpenReleve?: () => void }) {
  const { state, report: r, month, setMonth, today, dispatch } = props;
  const n = monthNumber(state, month);
  const mb = state.months.find((m) => m.month === month);
  const [review, setReview] = useState(mb?.review ?? "");
  const paid = new Set(mb?.paidIds ?? []);
  const savings = monthSavingsLines(state, month);
  const savingsTotal = sum(savings.map((s) => s.amount));
  const journal = sum(state.expenses.filter((e) => e.date.startsWith(month)).map((e) => e.amount));
  const totalDepenses = r.fixed + r.debts + r.planned + journal;
  const reste = r.income - totalDepenses - savingsTotal;
  const fixedRows = [
    ...r.fixedLines.map((f) => ({ id: f.id, label: f.name, day: f.dayOfMonth, amount: f.amount })),
    ...r.debtLines.filter((d) => d.active).map((d) => ({ id: d.id, label: d.name, day: d.dayOfMonth, amount: d.installment })),
  ].sort((a, b) => a.day - b.day);
  const theme = MONTH_THEMES[n - 1];
  return (
    <div className="space-y-4" style={themeVars(theme)}>
      <div className="flex items-center gap-3">
        <span className="titre rounded-full bg-eau px-4 py-1.5 text-[13px] font-bold tracking-wide text-foret">MOIS N° {n}</span>
        <span className="text-[13px] text-doux">Mois de : <b className="text-foret">{monthLabel(month)}</b></span>
      </div>
      <MonthSwitcher month={month} setMonth={setMonth} today={today} />
      <Quote>{MONTH_QUOTES[n - 1]}</Quote>

      <RevenusCard {...props} />

      <Card title={<span className="etiquette">Mes dépenses fixes</span>} right={<span className="etiquette">payé</span>}>
        {fixedRows.length === 0 && <Empty>Ajoute tes dépenses fixes dans « Dépenses fixes & abonnements ».</Empty>}
        {fixedRows.map((x) => (
          <div key={x.id} className="flex items-center gap-3 border-b border-menthe py-2 last:border-0">
            <Check checked={paid.has(x.id)} label={`${x.label} payé`} onChange={() => dispatch({ type: "toggle_paid", month, id: x.id })} />
            <span className={cx("min-w-0 flex-1 truncate text-[14px]", paid.has(x.id) && "text-doux line-through decoration-eau")}>{x.label} <span className="text-[11px] text-doux">· le {x.day}</span></span>
            <Money value={x.amount} className="text-[14px] font-bold" />
          </div>
        ))}
        <div className="mt-2"><Bar value={fixedRows.filter((x) => paid.has(x.id)).length} max={Math.max(1, fixedRows.length)} tone="eau" /></div>
      </Card>

      <PlannedCard {...props} />

      <Card title={<span className="etiquette">Épargne du mois</span>}>
        <THead cols={["Projet", "Montant"]} template="minmax(0,1fr) 7rem" />
        {savings.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Pas encore de versement ce mois-ci : « Répartir » puis « Valider les virements ».</p>}
        {savings.map((s) => (
          <div key={s.label} className="grid items-center gap-2 border-b border-menthe px-3 py-2 text-[14px] last:border-0" style={{ gridTemplateColumns: "minmax(0,1fr) 7rem" }}>
            <span className="truncate">{s.label}</span><Money value={s.amount} className="text-right font-bold text-sauge-fonce" />
          </div>
        ))}
      </Card>

      <div className="grid grid-cols-3 gap-2">
        {[{ l: "Total revenus", v: r.income }, { l: "Total dépenses", v: totalDepenses }, { l: "Reste du mois", v: reste }].map((x) => (
          <div key={x.l} className="rounded-2xl border border-ligne bg-white px-2 py-2.5 text-center">
            <p className="etiquette !text-[9.5px]">{x.l}</p>
            <Money value={x.v} className={cx("mt-0.5 block text-[15px] font-extrabold", x.l === "Reste du mois" && (x.v < 0 ? "text-[#a8432b]" : "text-sauge-fonce"))} />
          </div>
        ))}
      </div>
      <p className="-mt-2 text-center text-[11px] text-doux">Dépenses = fixes + crédits + prévus + dépenses notées · Reste = revenus − dépenses − épargne du mois</p>

      <ExpenseTracker {...props} title={`Suivi des dépenses · Mois n° ${n}`} />

      <Card title={<span className="etiquette">Bilan du mois</span>}>
        <textarea className={cx(inputCls, "h-24 py-2")} value={review} onChange={(e) => setReview(e.target.value)}
          onBlur={() => review !== (mb?.review ?? "") && dispatch({ type: "patch_month", month, patch: { review: review.trim() } })}
          placeholder="Ce qui a bien marché, ce que j'ajuste le mois prochain…" aria-label="Bilan du mois" />
        <button className="mt-2 text-[12px] font-semibold text-sauge-fonce" onClick={() => setMonth(addMonths(month, 1))}>Préparer le mois suivant →</button>
      </Card>
      {props.onOpenReleve && (
        <Button className="w-full" onClick={props.onOpenReleve}><Icon name="file" className="h-4 w-4" /> Relevé PDF de ce mois</Button>
      )}
    </div>
  );
}
