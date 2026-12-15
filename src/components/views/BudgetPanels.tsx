"use client";
/**
 * Blocs réutilisés par plusieurs pages du cahier : revenus du mois, dépenses à
 * prévoir, suivi des dépenses, répartition du reste à vivre.
 */
import { useState } from "react";
import { uid, type BudgetAction } from "@/lib/actions";
import { addMonths, dateInMonth, dateLabel, formatEUR, monthLabel, sum } from "@/lib/finance-engine";
import type { Cents } from "@/lib/types";
import { AddForm, AmountInput, Badge, Bar, Button, Card, Check, cx, Empty, Icon, inputCls, Money, parseEurosInput, Row, THead } from "../ui";
import { CATEGORY_SUGGESTIONS, type ViewProps } from "./shared";

export const Del = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button onClick={onClick} aria-label={`Supprimer ${label}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-doux/70 hover:bg-corail/10 hover:text-corail">
    <Icon name="trash" className="h-4 w-4" />
  </button>
);

/* ================================================================== */
/* Mes revenus (salaire, primes…)                                       */
/* ================================================================== */
export function RevenusCard({ state, report: r, month, dispatch, toast }: ViewProps) {
  const mb = state.months.find((m) => m.month === month);
  const [inc, setInc] = useState({ label: "Prime", amount: "" });
  return (
    <Card title={<span className="etiquette">Mes revenus</span>} right={<Money value={r.income} className="text-[17px] font-extrabold text-sauge-fonce" />}>
      {(mb?.incomeLines ?? []).map((l) => (
        <Row key={l.id}>
          <span className="flex-1 text-[14px] font-semibold">{l.label}</span>
          <AmountInput className="w-32" label={l.label} value={l.amount} onCommit={(c) => dispatch({ type: "record_income", month, label: l.label, amount: c })} />
          <Del label={l.label} onClick={() => dispatch({ type: "patch_month", month, patch: { incomeLines: (mb?.incomeLines ?? []).filter((x) => x.id !== l.id) } })} />
        </Row>
      ))}
      {!mb?.incomeLines.length && (
        <div className="flex items-center gap-2">
          <span className="flex-1 text-[14px] font-semibold">Salaire</span>
          <AmountInput className="w-36" label="Salaire" value={0} placeholder="2 600" onCommit={(c) => { dispatch({ type: "record_income", month, label: "Salaire", amount: c }); toast("Salaire enregistré : tout le budget est recalculé.", "bravo"); }} />
        </div>
      )}
      <AddForm label="Ajouter un revenu" valid={!!inc.label.trim() && parseEurosInput(inc.amount) != null}
        onSubmit={() => { dispatch({ type: "record_income", month, label: inc.label.trim(), amount: parseEurosInput(inc.amount)!, mode: "add" }); setInc({ label: "Prime", amount: "" }); }}>
        <div className="grid grid-cols-2 gap-2">
          <input className={inputCls} value={inc.label} onChange={(e) => setInc({ ...inc, label: e.target.value })} aria-label="Libellé" />
          <input className={inputCls} inputMode="decimal" placeholder="Montant €" value={inc.amount} onChange={(e) => setInc({ ...inc, amount: e.target.value })} aria-label="Montant" />
        </div>
      </AddForm>
      <div className="mt-3 flex items-center justify-between text-[13px] text-doux">
        <span>Jour habituel de paie</span>
        <select className="h-9 rounded-lg border border-ligne bg-white px-2 font-semibold text-foret" value={state.profile.payDay}
          onChange={(e) => dispatch({ type: "patch_profile", patch: { payDay: Number(e.target.value) } })} aria-label="Jour de paie">
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>le {i + 1}</option>)}
        </select>
      </div>
    </Card>
  );
}

/* ================================================================== */
/* À prévoir : factures en attente, achats prévus                       */
/* ================================================================== */
export function PlannedCard({ state, report: r, month, dispatch, toast }: ViewProps) {
  const [pl, setPl] = useState({ label: "", amount: "", day: "", kind: "facture" as "facture" | "achat" | "autre", month });
  return (
    <Card title={<span className="etiquette">À prévoir ce mois-ci</span>} subtitle="Factures en attente, achats prévus : déduits du mois et visibles dans le calendrier."
      right={<Money value={r.planned} className="text-[15px] font-bold" />}>
      {r.plannedLines.length === 0 && <Empty>Une facture qui arrive, un achat prévu ? Note-le ici, même pour le mois prochain.</Empty>}
      {r.plannedLines.map((x) => (
        <Row key={x.id}>
          <Check checked={x.done} label={`${x.label} réglé`} onChange={() => dispatch({ type: "upsert", collection: "plannedExpenses", item: { id: x.id, done: !x.done } })} />
          <div className="min-w-0 flex-1">
            <p className={cx("truncate text-[14px] font-semibold", x.done && "text-doux line-through decoration-eau")}>{x.label}</p>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-doux">
              <span>le {x.dayOfMonth}</span>
              <Badge tone={x.kind === "facture" ? "corail" : x.kind === "achat" ? "ardoise" : "doux"}>{x.kind === "facture" ? "Facture en attente" : x.kind === "achat" ? "Achat prévu" : "Autre"}</Badge>
            </div>
          </div>
          <AmountInput className="w-28" label={x.label} value={x.amount} onCommit={(c) => dispatch({ type: "upsert", collection: "plannedExpenses", item: { id: x.id, amount: c } })} />
          <Del label={x.label} onClick={() => dispatch({ type: "remove", collection: "plannedExpenses", id: x.id })} />
        </Row>
      ))}
      <AddForm label="Prévoir une dépense" valid={!!pl.label.trim() && !!parseEurosInput(pl.amount)}
        onSubmit={() => {
          dispatch({ type: "upsert", collection: "plannedExpenses", item: { id: uid(), month: pl.month, label: pl.label.trim(), amount: parseEurosInput(pl.amount)!, dayOfMonth: Math.min(31, Math.max(1, Number(pl.day) || state.profile.payDay)), kind: pl.kind, done: false } });
          if (pl.month !== month) toast(`Noté pour ${monthLabel(pl.month)} : visible dans l'aperçu du mois prochain.`);
          setPl({ label: "", amount: "", day: "", kind: pl.kind, month });
        }}>
        <input className={inputCls} placeholder="Ex. Facture EDF, pneus, cadeau…" value={pl.label} onChange={(e) => setPl({ ...pl, label: e.target.value })} aria-label="Libellé" />
        <div className="grid grid-cols-2 gap-2">
          <input className={inputCls} inputMode="decimal" placeholder="Montant €" value={pl.amount} onChange={(e) => setPl({ ...pl, amount: e.target.value })} aria-label="Montant" />
          <input className={inputCls} inputMode="numeric" placeholder="Jour (1-31)" value={pl.day} onChange={(e) => setPl({ ...pl, day: e.target.value })} aria-label="Jour" />
          <select className={inputCls} value={pl.kind} onChange={(e) => setPl({ ...pl, kind: e.target.value as typeof pl.kind })} aria-label="Type">
            <option value="facture">Facture en attente</option>
            <option value="achat">Achat prévu</option>
            <option value="autre">Autre</option>
          </select>
          <select className={inputCls} value={pl.month} onChange={(e) => setPl({ ...pl, month: e.target.value })} aria-label="Mois">
            {[0, 1, 2, 3].map((k) => { const m = addMonths(month, k); return <option key={m} value={m}>{k === 0 ? "Ce mois-ci" : k === 1 ? "Mois prochain" : monthLabel(m)}</option>; })}
          </select>
        </div>
      </AddForm>
    </Card>
  );
}

/* ================================================================== */
/* Suivi des dépenses : Date / Description / Catégorie / Montant         */
/* ================================================================== */
export function ExpenseTracker({ state, month, today, dispatch, title }: ViewProps & { title: string }) {
  const defaultDate = month === today.slice(0, 7) ? today : dateInMonth(month, 1);
  const [e, setE] = useState({ date: defaultDate, description: "", category: "Courses", amount: "" });
  const expenses = state.expenses.filter((x) => x.date.startsWith(month)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const cats = Array.from(new Set([...state.habits.map((h) => h.category), ...state.profile.envelopeNames, ...CATEGORY_SUGGESTIONS]));
  const tpl = "3.2rem minmax(0,1fr) 5.2rem 4.8rem";
  return (
    <Card title={<span className="etiquette">{title}</span>} right={<Money value={sum(expenses.map((x) => x.amount))} className="text-[15px] font-bold" />}>
      <THead cols={["Date", "Description", "Catégorie", "Montant"]} template={tpl} />
      {expenses.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Rien de noté ce mois-ci. Le bouton + est le plus rapide.</p>}
      {expenses.map((x) => (
        <div key={x.id} className="grid items-center gap-2 border-b border-menthe px-3 py-2 text-[13px] last:border-0" style={{ gridTemplateColumns: tpl }}>
          <span className="font-semibold text-doux">{dateLabel(x.date)}</span>
          <span className="truncate font-semibold">{x.description}</span>
          <span className="truncate text-right text-[12px] text-doux">{x.category}</span>
          <span className="flex items-center justify-end gap-1"><Money value={x.amount} className="font-bold" /><button aria-label={`Supprimer ${x.description}`} className="text-doux/50 hover:text-corail" onClick={() => dispatch({ type: "remove", collection: "expenses", id: x.id })}><Icon name="close" className="h-3.5 w-3.5" /></button></span>
        </div>
      ))}
      <AddForm label="Noter une dépense" valid={parseEurosInput(e.amount) != null && !!e.category}
        onSubmit={() => { dispatch({ type: "upsert", collection: "expenses", item: { id: uid(), date: e.date || defaultDate, description: e.description.trim() || e.category, category: e.category, amount: parseEurosInput(e.amount)! } }); setE({ ...e, description: "", amount: "" }); }}>
        <div className="grid grid-cols-2 gap-2">
          <input className={inputCls} type="date" value={e.date} onChange={(ev) => setE({ ...e, date: ev.target.value })} aria-label="Date" />
          <input className={inputCls} inputMode="decimal" placeholder="Montant €" value={e.amount} onChange={(ev) => setE({ ...e, amount: ev.target.value })} aria-label="Montant" />
        </div>
        <input className={inputCls} placeholder="Description" value={e.description} onChange={(ev) => setE({ ...e, description: ev.target.value })} aria-label="Description" />
        <select className={inputCls} value={e.category} onChange={(ev) => setE({ ...e, category: ev.target.value })} aria-label="Catégorie">
          {cats.map((c) => <option key={c}>{c}</option>)}
        </select>
      </AddForm>
    </Card>
  );
}

/* ================================================================== */
/* Répartir mon reste à vivre                                           */
/* ================================================================== */
export function AllocationPanel({ state, report: r, month, today, dispatch, toast }: ViewProps) {
  const al = r.allocations;
  const travel = r.travels.find((t) => t.kind !== "weekend");
  const weekend = r.travels.find((t) => t.kind === "weekend");
  const note = `Virement du mois ${month}`;
  const alreadyTransferred = state.emergencyFund.contributions.some((c) => c.note === note)
    || state.savingsProjects.some((p) => p.contributions.some((c) => c.note === note))
    || state.travelProjects.some((t) => t.contributions.some((c) => c.note === note));
  const transferTotal = al.emergency + sum(Object.values(al.projects)) + (travel ? al.travel : 0) + (weekend ? al.weekend ?? 0 : 0);
  const reste = r.forecast.isForecast ? r.forecast.resteARepartir : r.resteARepartir;
  const nonReparti = r.forecast.isForecast ? r.forecast.unallocated : r.unallocated;

  const applySuggested = () => {
    const acts: BudgetAction[] = r.projects.filter((p) => p.monthlyNeeded != null).map((p) => ({ type: "set_allocation", month, target: { kind: "project", id: p.id }, amount: p.monthlyNeeded! }));
    if (travel?.monthlyNeeded != null) acts.push({ type: "set_allocation", month, target: { kind: "travel" }, amount: travel.monthlyNeeded });
    if (weekend?.monthlyNeeded != null) acts.push({ type: "set_allocation", month, target: { kind: "weekend" }, amount: weekend.monthlyNeeded });
    dispatch(...acts);
    toast("Montants conseillés appliqués à tes projets.");
  };

  const transfer = () => {
    const date = month === today.slice(0, 7) ? today : dateInMonth(month, state.profile.payDay);
    const acts: BudgetAction[] = [];
    if (al.emergency > 0) acts.push({ type: "contribute", target: "emergency", amount: al.emergency, date, note });
    for (const p of r.projects) if (p.allocation > 0) acts.push({ type: "contribute", target: `project:${p.id}`, amount: p.allocation, date, note });
    if (al.travel > 0 && travel) acts.push({ type: "contribute", target: `travel:${travel.id}`, amount: al.travel, date, note });
    if ((al.weekend ?? 0) > 0 && weekend) acts.push({ type: "contribute", target: `travel:${weekend.id}`, amount: al.weekend!, date, note });
    dispatch(...acts);
    toast(`${formatEUR(transferTotal)} mis de côté. Un pas à la fois : tu avances déjà !`, "bravo");
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><p className="etiquette">Reste à répartir</p><Money value={reste} className="text-[16px] font-extrabold text-sauge-fonce" /></div>
          <div><p className="etiquette">Réparti</p><Money value={r.allocated} className="text-[16px] font-extrabold" /></div>
          <div><p className="etiquette">Non réparti</p><Money value={nonReparti} className={cx("text-[16px] font-extrabold", nonReparti < 0 ? "text-[#a8432b]" : nonReparti === 0 ? "text-sauge" : "text-corail")} /></div>
        </div>
        <p className="mt-3 text-center text-[12px] text-doux">Reste à répartir = Revenus − (Fixes + Dettes + Annuel ÷ 12 + Cadeaux ÷ 12 + Prévu + Habitudes)</p>
        {nonReparti > 0 && (
          <div className="mt-3 flex gap-2">
            <Button small variant="soft" className="flex-1" onClick={() => dispatch({ type: "set_allocation", month, target: { kind: "emergency" }, amount: al.emergency + nonReparti })}>Tout au coussin</Button>
            <Button small variant="soft" className="flex-1" onClick={() => dispatch({ type: "set_allocation", month, target: { kind: "envelope", name: "Imprévus" }, amount: (al.envelopes["Imprévus"] ?? 0) + nonReparti })}>Tout en Imprévus</Button>
          </div>
        )}
      </Card>

      <Card title={<span className="etiquette">Enveloppes libres</span>} subtitle="Les événements de la vie quotidienne : ce que tu t'autorises à dépenser.">
        {r.envelopes.map((e) => (
          <div key={e.name} className="border-b border-menthe py-2.5 last:border-0">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{e.name}</p>
                <p className="text-[11px] text-doux">dépensé {formatEUR(e.spent)} · reste <span className={e.remaining < 0 ? "font-bold text-[#a8432b]" : "font-semibold text-sauge-fonce"}>{formatEUR(e.remaining)}</span></p>
              </div>
              <AmountInput className="w-28" label={`Enveloppe ${e.name}`} value={e.budget} onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "envelope", name: e.name }, amount: c })} />
            </div>
            <div className="mt-1.5"><Bar value={e.spent} max={e.budget} tone={e.remaining < 0 ? "corail" : "eau"} /></div>
          </div>
        ))}
      </Card>

      <Card title={<span className="etiquette">Épargne & projets du mois</span>} right={<Button small variant="ghost" onClick={applySuggested}>Conseillé</Button>}>
        <AllocRow label="Mon fonds d'urgence" hint={`${r.emergency.percent} % de l'objectif`} value={al.emergency} onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "emergency" }, amount: c })} />
        {r.projects.map((p) => (
          <AllocRow key={p.id} label={p.name} hint={p.monthlyNeeded != null ? `conseillé : ${formatEUR(p.monthlyNeeded)} / mois` : `${p.percent} %`} value={p.allocation}
            onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "project", id: p.id }, amount: c })} />
        ))}
        {travel && <AllocRow label={`Voyage · ${travel.destination}`} hint={travel.monthlyNeeded != null ? `conseillé : ${formatEUR(travel.monthlyNeeded)} / mois` : ""} value={al.travel} onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "travel" }, amount: c })} />}
        {weekend && <AllocRow label={`Week-end · ${weekend.destination}`} hint={weekend.monthlyNeeded != null ? `conseillé : ${formatEUR(weekend.monthlyNeeded)} / mois` : ""} value={al.weekend ?? 0} onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "weekend" }, amount: c })} />}
        <AllocRow label="Défi des 100 cases" hint={`${formatEUR(r.challenge.caseValue)} la case`} value={al.challenge} onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "challenge" }, amount: c })} />
        <Button className="mt-3 w-full" disabled={alreadyTransferred || transferTotal === 0} onClick={transfer}>
          <Icon name="check" className="h-4 w-4" /> {alreadyTransferred ? "Virements du mois enregistrés" : `Valider les virements · ${formatEUR(transferTotal)}`}
        </Button>
      </Card>
    </div>
  );
}

function AllocRow({ label, hint, value, onCommit }: { label: string; hint?: string; value: Cents; onCommit: (c: Cents) => void }) {
  return (
    <Row>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold">{label}</p>
        {hint && <p className="text-[11px] text-doux">{hint}</p>}
      </div>
      <AmountInput className="w-28" label={label} value={value} onCommit={onCommit} />
    </Row>
  );
}
