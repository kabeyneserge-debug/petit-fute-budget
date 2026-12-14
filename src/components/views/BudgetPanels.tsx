"use client";
import { useState } from "react";
import { uid, type BudgetAction } from "@/lib/actions";
import { addMonths, dateInMonth, dateLabel, formatEUR, monthLabel, plural, sum } from "@/lib/finance-engine";
import type { Cents } from "@/lib/types";
import { AddForm, AmountInput, Badge, Bar, Button, Card, Check, cx, Empty, Field, Icon, inputCls, Money, parseEurosInput, Row } from "../ui";
import { CATEGORY_SUGGESTIONS, type ViewProps } from "./shared";

const Del = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button onClick={onClick} aria-label={`Supprimer ${label}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-doux/70 hover:bg-corail/10 hover:text-corail">
    <Icon name="trash" className="h-4 w-4" />
  </button>
);

/* ================================================================== */
/* Revenus & charges prioritaires                                       */
/* ================================================================== */
export function ChargesPanel({ state, report: r, month, dispatch, toast }: ViewProps) {
  const mb = state.months.find((m) => m.month === month);
  const [f, setF] = useState({ name: "", amount: "", day: "", sub: false });
  const [d, setD] = useState({ name: "", monthly: "", total: "", paid: "", initial: "", day: "" });
  const [p, setP] = useState({ name: "", amount: "", due: "" });
  const [g, setG] = useState({ occasion: "", person: "", date: "", planned: "" });
  const [h, setH] = useState({ name: "", amount: "", weekly: true });
  const [inc, setInc] = useState({ label: "Prime", amount: "" });
  const [pl, setPl] = useState({ label: "", amount: "", day: "", kind: "facture" as "facture" | "achat" | "autre", month });

  return (
    <div className="space-y-4">
      {/* ---------------- Revenus ---------------- */}
      <Card title={`Revenus de ${monthLabel(month, false)}`} subtitle="Salaire, primes, autres revenus. Tout se recalcule dès la saisie."
        right={<Money value={r.income} className="text-[17px] font-extrabold text-sauge" />}>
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
            <AmountInput className="w-36" label="Salaire" value={0} placeholder="2 600" onCommit={(c) => { dispatch({ type: "record_income", month, label: "Salaire", amount: c }); toast("Salaire enregistré : la cascade est recalculée.", "bravo"); }} />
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

      {/* ---------------- Fixes & abonnements ---------------- */}
      <Card title="Dépenses fixes & abonnements" subtitle="Déduites automatiquement. Coche quand c'est prélevé ; « garder ? » repère les abonnements à résilier."
        right={<Money value={r.fixed} className="text-[15px] font-bold" />}>
        {r.fixedLines.length === 0 && <Empty>Loyer, box, forfait, assurance… ajoute tes prélèvements du mois.</Empty>}
        {r.fixedLines.map((x) => (
          <Row key={x.id}>
            <Check checked={x.paid} label={`${x.name} payé`} onChange={() => dispatch({ type: "toggle_paid", month, id: x.id })} />
            <div className="min-w-0 flex-1">
              <p className={cx("truncate text-[14px] font-semibold", x.paid && "text-doux line-through decoration-eau")}>{x.name}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-doux">
                <span>le {x.dayOfMonth}</span>
                {x.isSubscription && <Badge tone="doux">Abonnement</Badge>}
                <button onClick={() => dispatch({ type: "upsert", collection: "fixedExpenses", item: { id: x.id, keep: !x.keep } })}>
                  {x.keep ? <Badge tone="sauge">Garder ✓</Badge> : <Badge tone="corail">À résilier</Badge>}
                </button>
              </div>
            </div>
            <AmountInput className="w-28" label={x.name} value={x.amount} onCommit={(c) => dispatch({ type: "upsert", collection: "fixedExpenses", item: { id: x.id, amount: c } })} />
            <Del label={x.name} onClick={() => dispatch({ type: "remove", collection: "fixedExpenses", id: x.id })} />
          </Row>
        ))}
        <AddForm label="Ajouter une dépense fixe" valid={!!f.name.trim() && parseEurosInput(f.amount) != null}
          onSubmit={() => { dispatch({ type: "upsert", collection: "fixedExpenses", item: { id: uid(), name: f.name.trim(), amount: parseEurosInput(f.amount)!, dayOfMonth: Math.min(31, Math.max(1, Number(f.day) || state.profile.payDay)), isSubscription: f.sub, keep: true } }); setF({ name: "", amount: "", day: "", sub: false }); }}>
          <input className={inputCls} placeholder="Nom (ex. Loyer)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Nom" />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} inputMode="decimal" placeholder="Montant €" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} aria-label="Montant" />
            <input className={inputCls} inputMode="numeric" placeholder="Jour (1-31)" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} aria-label="Jour du mois" />
          </div>
          <label className="flex items-center gap-2 text-[13px] text-doux"><input type="checkbox" checked={f.sub} onChange={(e) => setF({ ...f, sub: e.target.checked })} /> C&apos;est un abonnement</label>
        </AddForm>
      </Card>

      {/* ---------------- À prévoir (factures en attente, achats) ---------------- */}
      <Card title={`À prévoir en ${monthLabel(month, false)}`} subtitle="Factures en attente, achats que tu prévois : déduits de ce mois et visibles dans le calendrier. Tu peux aussi les noter pour le mois prochain."
        right={<Money value={r.planned} className="text-[15px] font-bold" />}>
        {r.plannedLines.length === 0 && <Empty>Une facture qui arrive, un achat prévu ? Note-le ici pour ne pas être surpris.</Empty>}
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

      {/* ---------------- Dettes ---------------- */}
      <Card title="Dettes & crédits en cours" subtitle="Tant que l'échéancier court, la mensualité est déduite. À la fin, elle se libère toute seule."
        right={<Money value={r.debts} className="text-[15px] font-bold" />}>
        {r.debtLines.length === 0 && <Empty>Aucun crédit en cours. C&apos;est une belle liberté !</Empty>}
        {r.debtLines.map((x) => (
          <div key={x.id} className="border-b border-menthe py-3 last:border-0">
            <div className="flex items-center gap-3">
              {x.active ? <Check checked={x.paid} label={`${x.name} payé`} onChange={() => dispatch({ type: "toggle_paid", month, id: x.id })} /> : <span className="grid h-7 w-7 place-items-center rounded-lg bg-sauge/15 text-sauge"><Icon name="trophy" className="h-4 w-4" /></span>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">{x.name}</p>
                <p className="text-[11px] text-doux">
                  {x.active ? <>Mensualité {x.installmentIndex}{x.totalMonths ? `/${x.totalMonths}` : ""} · le {x.dayOfMonth}</> : x.finished ? "Terminé, mensualité libérée" : "Pas encore commencé"}
                  {x.endMonth && x.active && <> · fin {monthLabel(x.endMonth)}</>}
                </p>
              </div>
              <div className="text-right">
                <Money value={x.installment} className="block text-[14px] font-bold" />
                {x.remainingAfter > 0 && <span className="text-[11px] text-doux">reste {formatEUR(x.remainingAfter)}</span>}
              </div>
              <Del label={x.name} onClick={() => dispatch({ type: "remove", collection: "debts", id: x.id })} />
            </div>
            <div className="mt-2 pl-10"><Bar value={x.progressPct} max={100} tone={x.closesThisMonth || x.finished ? "sauge" : "eau"} /></div>
            {x.closesThisMonth && <p className="mt-1.5 pl-10 text-[12px] font-semibold text-corail">Dernière échéance ce mois-ci : {formatEUR(x.monthlyPayment)} libérés dès le mois prochain !</p>}
          </div>
        ))}
        <AddForm label="Ajouter un crédit" valid={!!d.name.trim() && !!parseEurosInput(d.monthly)}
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
          <input className={inputCls} placeholder="Nom (ex. Crédit auto)" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} aria-label="Nom" />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Mensualité €"><input className={inputCls} inputMode="decimal" value={d.monthly} onChange={(e) => setD({ ...d, monthly: e.target.value })} /></Field>
            <Field label="Durée totale (mois)"><input className={inputCls} inputMode="numeric" value={d.total} onChange={(e) => setD({ ...d, total: e.target.value })} /></Field>
            <Field label="Mois déjà payés"><input className={inputCls} inputMode="numeric" value={d.paid} onChange={(e) => setD({ ...d, paid: e.target.value })} /></Field>
            <Field label="Jour du prélèvement"><input className={inputCls} inputMode="numeric" value={d.day} onChange={(e) => setD({ ...d, day: e.target.value })} /></Field>
          </div>
          <Field label="Total emprunté € (facultatif)"><input className={inputCls} inputMode="decimal" value={d.initial} onChange={(e) => setD({ ...d, initial: e.target.value })} /></Field>
        </AddForm>
      </Card>

      {/* ---------------- Provisions annuelles ---------------- */}
      <Card title="Dépenses annuelles lissées" subtitle={`Total ${formatEUR(r.provisionsAnnual)} ÷ 12 = ${formatEUR(r.provisions)} mis de côté ce mois-ci.`}
        right={<Money value={r.provisions} className="text-[15px] font-bold" />}>
        {state.annualProvisions.length === 0 && <Empty>Impôts, assurances, entretien auto, rentrée, santé… plus de mauvaise surprise.</Empty>}
        {state.annualProvisions.map((x) => (
          <Row key={x.id}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{x.name}</p>
              <p className="text-[11px] text-doux">≈ {formatEUR(Math.round(x.annualAmount / 12))} / mois{x.dueMonth ? ` · échéance en ${monthLabel(`2000-${String(x.dueMonth).padStart(2, "0")}`, false)}` : ""}</p>
            </div>
            <AmountInput className="w-28" label={x.name} value={x.annualAmount} onCommit={(c) => dispatch({ type: "upsert", collection: "annualProvisions", item: { id: x.id, annualAmount: c } })} />
            <Del label={x.name} onClick={() => dispatch({ type: "remove", collection: "annualProvisions", id: x.id })} />
          </Row>
        ))}
        <AddForm label="Ajouter une dépense annuelle" valid={!!p.name.trim() && !!parseEurosInput(p.amount)}
          onSubmit={() => { dispatch({ type: "upsert", collection: "annualProvisions", item: { id: uid(), name: p.name.trim(), annualAmount: parseEurosInput(p.amount)!, dueMonth: Number(p.due) || null } }); setP({ name: "", amount: "", due: "" }); }}>
          <input className={inputCls} placeholder="Nom (ex. Assurance auto)" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} aria-label="Nom" />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} inputMode="decimal" placeholder="Montant annuel €" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} aria-label="Montant annuel" />
            <select className={inputCls} value={p.due} onChange={(e) => setP({ ...p, due: e.target.value })} aria-label="Mois d'échéance">
              <option value="">Échéance ?</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthLabel(`2000-${String(i + 1).padStart(2, "0")}`, false)}</option>)}
            </select>
          </div>
        </AddForm>
      </Card>

      {/* ---------------- Cadeaux & fêtes ---------------- */}
      <Card title="Budget cadeaux & fêtes" subtitle={`Total de l'année ${formatEUR(r.giftsAnnual)} ÷ 12 = ${formatEUR(r.gifts)} / mois · dépensé ${formatEUR(r.giftsSpent)}`}
        right={<Money value={r.gifts} className="text-[15px] font-bold" />}>
        {state.giftBudgets.length === 0 && <Empty>Noël, anniversaires, mariages : prévois-les sans stress.</Empty>}
        {[...state.giftBudgets].sort((a, b) => (a.date ?? "9") < (b.date ?? "9") ? -1 : 1).map((x) => (
          <Row key={x.id}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{x.occasion}{x.person && <span className="font-normal text-doux"> – {x.person}</span>}</p>
              <p className="text-[11px] text-doux">{x.date ? dateLabel(x.date, true) : "date libre"} · prévu {formatEUR(x.planned)}</p>
              <div className="mt-1 w-full max-w-[160px]"><Bar value={x.spent} max={x.planned} tone={x.spent > x.planned ? "corail" : "eau"} /></div>
            </div>
            <div className="w-24"><p className="mb-0.5 text-right text-[10px] text-doux">Dépensé</p><AmountInput label={`Dépensé ${x.occasion}`} value={x.spent} onCommit={(c) => dispatch({ type: "upsert", collection: "giftBudgets", item: { id: x.id, spent: c } })} /></div>
            <Del label={x.occasion} onClick={() => dispatch({ type: "remove", collection: "giftBudgets", id: x.id })} />
          </Row>
        ))}
        <AddForm label="Ajouter une occasion" valid={!!g.occasion.trim() && parseEurosInput(g.planned) != null}
          onSubmit={() => { dispatch({ type: "upsert", collection: "giftBudgets", item: { id: uid(), occasion: g.occasion.trim(), person: g.person.trim(), date: g.date || null, planned: parseEurosInput(g.planned)!, spent: 0 } }); setG({ occasion: "", person: "", date: "", planned: "" }); }}>
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Occasion" value={g.occasion} onChange={(e) => setG({ ...g, occasion: e.target.value })} aria-label="Occasion" />
            <input className={inputCls} placeholder="Pour qui" value={g.person} onChange={(e) => setG({ ...g, person: e.target.value })} aria-label="Personne" />
            <input className={inputCls} type="date" value={g.date} onChange={(e) => setG({ ...g, date: e.target.value })} aria-label="Date" />
            <input className={inputCls} inputMode="decimal" placeholder="Budget prévu €" value={g.planned} onChange={(e) => setG({ ...g, planned: e.target.value })} aria-label="Budget prévu" />
          </div>
        </AddForm>
      </Card>

      {/* ---------------- Habitudes mémorisées ---------------- */}
      <Card title="Habitudes mémorisées par l'IA" subtitle="Pré-réservées dès le salaire. Change un montant : je retiens la nouvelle habitude."
        right={<Money value={r.habits} className="text-[15px] font-bold" />}>
        {r.habitLines.length === 0 && <Empty>Essence, courses… dis-moi tes montants habituels.</Empty>}
        {r.habitLines.map((x) => {
          const habit = state.habits.find((hh) => hh.id === x.id)!;
          return (
            <div key={x.id} className="border-b border-menthe py-3 last:border-0">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold">{x.name}</p>
                  <button className="text-[11px] font-semibold text-ardoise" onClick={() => dispatch({ type: "upsert", collection: "habits", item: { id: x.id, frequency: habit.frequency === "weekly" ? "monthly" : "weekly" } })}>
                    {x.frequency === "weekly" ? `par semaine · ${x.occurrences.length} fois ce mois` : "par mois"} ⇄
                  </button>
                </div>
                <AmountInput className="w-28" label={x.name} value={x.amount} onCommit={(c) => { dispatch({ type: "remember_habit", name: x.name, amount: c, date: dateInMonth(month, 1), source: "user" }); toast(`C'est noté : ${x.name} = ${formatEUR(c)}. Tout est recalculé.`); }} />
                <Del label={x.name} onClick={() => dispatch({ type: "remove", collection: "habits", id: x.id })} />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <Mini label="Prévu" value={x.planned} />
                <Mini label="Dépensé" value={x.spent} />
                <Mini label="Écart" value={x.gap} tone={x.gap >= 0 ? "text-sauge" : "text-[#a8432b]"} signed />
              </div>
              {x.frequency === "weekly" && (
                <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[10px]">
                  {x.weeks.map((w) => (
                    <div key={w.label} className={cx("rounded-lg px-1 py-1", w.planned === 0 ? "bg-menthe/50 text-doux/60" : w.gap >= 0 ? "bg-sauge/10" : "bg-corail/12")}>
                      <p className="font-semibold text-doux">{w.label}</p>
                      <p className="num font-bold">{Math.round(w.spent / 100)}/{Math.round(w.planned / 100)}</p>
                    </div>
                  ))}
                </div>
              )}
              {/course/i.test(x.name) && x.gap < 0 && <p className="mt-2 text-[12px] text-doux">Astuce : fais une liste avant de partir, et fais tes courses après avoir mangé.</p>}
            </div>
          );
        })}
        <AddForm label="Ajouter une habitude" valid={!!h.name.trim() && !!parseEurosInput(h.amount)}
          onSubmit={() => { dispatch({ type: "remember_habit", name: h.name.trim(), amount: parseEurosInput(h.amount)!, frequency: h.weekly ? "weekly" : "monthly", date: dateInMonth(month, 1), source: "user" }); setH({ name: "", amount: "", weekly: true }); }}>
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Ex. Courses" value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} aria-label="Nom" />
            <input className={inputCls} inputMode="decimal" placeholder="Montant €" value={h.amount} onChange={(e) => setH({ ...h, amount: e.target.value })} aria-label="Montant" />
          </div>
          <div className="flex gap-2 text-[13px]">
            {[true, false].map((wk) => (
              <button type="button" key={String(wk)} onClick={() => setH({ ...h, weekly: wk })} className={cx("h-9 flex-1 rounded-lg font-semibold", h.weekly === wk ? "bg-sauge text-white" : "bg-white text-doux")}>{wk ? "Par semaine" : "Par mois"}</button>
            ))}
          </div>
        </AddForm>
      </Card>
    </div>
  );
}

function Mini({ label, value, tone, signed }: { label: string; value: Cents; tone?: string; signed?: boolean }) {
  return (
    <div className="rounded-xl bg-menthe/70 px-2 py-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-doux">{label}</p>
      <Money value={value} signed={signed} className={cx("text-[13px] font-bold", tone)} />
    </div>
  );
}

/* ================================================================== */
/* Répartition du reste à vivre                                         */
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
          <div><p className="text-[11px] font-semibold text-doux">Reste à répartir</p><Money value={r.resteARepartir} className="text-[16px] font-extrabold text-sauge-fonce" /></div>
          <div><p className="text-[11px] font-semibold text-doux">Réparti</p><Money value={r.allocated} className="text-[16px] font-extrabold" /></div>
          <div><p className="text-[11px] font-semibold text-doux">Non réparti</p><Money value={r.unallocated} className={cx("text-[16px] font-extrabold", r.unallocated < 0 ? "text-[#a8432b]" : r.unallocated === 0 ? "text-sauge" : "text-corail")} /></div>
        </div>
        <p className="mt-3 text-center text-[12px] text-doux">Reste à répartir = Revenus − (Fixes + Dettes + Provisions ÷ 12 + Dépenses prévues + Habitudes)</p>
        {r.unallocated > 0 && (
          <div className="mt-3 flex gap-2">
            <Button small variant="soft" className="flex-1" onClick={() => dispatch({ type: "set_allocation", month, target: { kind: "emergency" }, amount: al.emergency + r.unallocated })}>Tout au coussin</Button>
            <Button small variant="soft" className="flex-1" onClick={() => dispatch({ type: "set_allocation", month, target: { kind: "envelope", name: "Imprévus" }, amount: (al.envelopes["Imprévus"] ?? 0) + r.unallocated })}>Tout en Imprévus</Button>
          </div>
        )}
      </Card>

      <Card title="Enveloppes libres" subtitle="Événements de la vie quotidienne : ce que tu t'autorises à dépenser.">
        {r.envelopes.map((e) => (
          <div key={e.name} className="border-b border-menthe py-2.5 last:border-0">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{e.name}</p>
                <p className="text-[11px] text-doux">dépensé {formatEUR(e.spent)} · reste <span className={e.remaining < 0 ? "font-bold text-[#a8432b]" : "font-semibold text-sauge"}>{formatEUR(e.remaining)}</span></p>
              </div>
              <AmountInput className="w-28" label={`Enveloppe ${e.name}`} value={e.budget} onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "envelope", name: e.name }, amount: c })} />
            </div>
            <div className="mt-1.5"><Bar value={e.spent} max={e.budget} tone={e.remaining < 0 ? "corail" : "eau"} /></div>
          </div>
        ))}
      </Card>

      <Card title="Épargne & projets du mois" right={<Button small variant="ghost" onClick={applySuggested}>Conseillé</Button>}>
        <AllocRow label="Fonds d'urgence" hint={`${r.emergency.percent} % de l'objectif`} value={al.emergency} onCommit={(c) => dispatch({ type: "set_allocation", month, target: { kind: "emergency" }, amount: c })} />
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

/* ================================================================== */
/* Journal des dépenses                                                 */
/* ================================================================== */
export function JournalPanel({ state, report: r, month, today, dispatch }: ViewProps) {
  const defaultDate = month === today.slice(0, 7) ? today : dateInMonth(month, 1);
  const [e, setE] = useState({ date: defaultDate, description: "", category: "Courses", amount: "" });
  const expenses = state.expenses.filter((x) => x.date.startsWith(month)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const cats = Array.from(new Set([...state.habits.map((h) => h.category), ...state.profile.envelopeNames, ...CATEGORY_SUGGESTIONS]));
  const byCat = Object.entries(expenses.reduce<Record<string, number>>((acc, x) => ({ ...acc, [x.category]: (acc[x.category] ?? 0) + x.amount }), {})).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-4">
      <Card title="Journal des dépenses" subtitle={`${plural(expenses.length, "dépense")} · ${formatEUR(r.variableSpent)} ce mois-ci`}>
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
        <div className="mt-2">
          {expenses.length === 0 && <Empty>Rien de noté ce mois-ci. Le bouton + au centre est le plus rapide.</Empty>}
          {expenses.map((x) => (
            <Row key={x.id}>
              <span className="w-12 shrink-0 text-[11px] font-semibold text-doux">{dateLabel(x.date)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">{x.description}</p>
                <Badge tone="doux">{x.category}</Badge>
              </div>
              <Money value={x.amount} className="text-[14px] font-bold" />
              <Del label={x.description} onClick={() => dispatch({ type: "remove", collection: "expenses", id: x.id })} />
            </Row>
          ))}
        </div>
      </Card>
      {byCat.length > 0 && (
        <Card title="Par catégorie">
          {byCat.map(([cat, total]) => (
            <div key={cat} className="py-1.5">
              <div className="flex justify-between text-[13px]"><span className="font-semibold">{cat}</span><Money value={total} className="font-bold" /></div>
              <div className="mt-1"><Bar value={total} max={byCat[0][1]} tone="ardoise" /></div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
