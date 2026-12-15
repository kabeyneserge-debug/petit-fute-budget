"use client";
import { useMemo, useState } from "react";
import { computeCalendar, dateLabel, formatEUR, formatEURShort } from "@/lib/finance-engine";
import { AmountInput, Badge, Card, cx, Empty, Money, PageHeader, Quote } from "../ui";
import { MonthSwitcher, type ViewProps } from "./shared";
import { PAGE_THEME, usePageTheme } from "@/lib/themes";

const DOT = { income: "#348364", debit: "#C44E4E", event: "#935EBD" } as const; // menthe, corail, lavande du cahier
const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

export default function CalendarView({ state, month, setMonth, today, dispatch }: ViewProps) {
  usePageTheme(PAGE_THEME.calendrier);
  const cal = useMemo(() => computeCalendar(state, month, today), [state, month, today]);
  const defaultDay = month === today.slice(0, 7) ? Number(today.slice(8)) : 1;
  const [selected, setSelected] = useState<number>(defaultDay);
  const sel = cal.days[Math.min(selected, cal.days.length) - 1];
  const opening = state.months.find((m) => m.month === month)?.openingBalance ?? 0;

  // Courbe du solde prévisionnel
  const W = 320, H = 110, P = 6;
  const values = cal.days.map((d) => d.balance);
  const min = Math.min(0, ...values), max = Math.max(1, ...values, opening);
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, values.length - 1);
  const y = (v: number) => H - P - ((v - min) * (H - 2 * P)) / Math.max(1, max - min);
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");

  return (
    <div className="space-y-4">
      <MonthSwitcher month={month} setMonth={(m) => { setMonth(m); setSelected(1); }} today={today} />

      <PageHeader title="Calendrier financier" subtitle="Ce qui entre, ce qui sort, jour après jour" />
      <div className="flex flex-wrap justify-center gap-3 text-[12px] font-semibold text-doux">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: DOT.income }} /> Revenus</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: DOT.debit }} /> Prélèvements, crédits & prévus</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: DOT.event }} /> Événements de vie</span>
      </div>

      <Card className="p-3">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-doux">
          {WEEKDAYS.map((d, i) => <div key={i} className="py-1">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: cal.firstWeekday }, (_, i) => <div key={`e${i}`} />)}
          {cal.days.map((d) => {
            const kinds = Array.from(new Set(d.events.map((e) => e.kind)));
            return (
              <button key={d.day} onClick={() => setSelected(d.day)} aria-label={`${d.day}, solde prévu ${formatEUR(d.balance)}`}
                className={cx("flex aspect-square flex-col items-center justify-start rounded-xl pt-1 text-[13px] font-semibold transition",
                  selected === d.day ? "bg-sauge text-white" : d.isToday ? "bg-eau/25 text-foret" : "bg-menthe/50 text-foret hover:bg-menthe",
                  d.isPast && selected !== d.day && "opacity-60")}>
                <span className="num">{d.day}</span>
                <span className="mt-0.5 flex gap-0.5">
                  {kinds.map((k) => <i key={k} className={cx("h-1.5 w-1.5 rounded-full", selected === d.day && "ring-1 ring-white")} style={{ background: DOT[k] }} />)}
                </span>
                <span className={cx("num mt-auto mb-0.5 text-[8.5px] font-bold leading-none", selected === d.day ? "text-white/90" : d.balance < 0 ? "text-[#a8432b]" : "text-doux")}>{Math.round(d.balance / 100)}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {sel && (
        <Card title={dateLabel(sel.date, true)} right={<div className="text-right"><p className="text-[11px] text-doux">Solde prévu le soir</p><Money value={sel.balance} className={cx("text-[16px] font-extrabold", sel.balance < 0 ? "text-[#a8432b]" : "text-ardoise")} /></div>}>
          {sel.events.length === 0 ? <Empty>Journée calme : aucun mouvement prévu.</Empty> : (
            <ul className="space-y-2">
              {sel.events.map((e, i) => (
                <li key={i} className="flex items-center gap-2.5">
                  <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOT[e.kind] }} />
                  <span className="min-w-0 flex-1 truncate text-[14px]">{e.label}{e.projected && <span className="ml-1.5"><Badge tone="ardoise">prévu</Badge></span>}</span>
                  {e.amount !== 0 && <Money value={e.amount} signed className={cx("text-[14px] font-bold", e.amount > 0 ? "text-sauge" : "text-foret")} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card title="Solde prévisionnel jour par jour" subtitle={`Fin de mois : ${formatEUR(cal.endBalance)} · point le plus bas : ${formatEUR(cal.lowest.balance)} le ${dateLabel(cal.lowest.date)}`}>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full" role="img" aria-label="Courbe du solde prévisionnel">
          {min < 0 && <line x1={P} x2={W - P} y1={y(0)} y2={y(0)} stroke="#E07A5F" strokeDasharray="4 4" strokeWidth="1" />}
          <path d={`${path} L${x(values.length - 1)},${H - P} L${x(0)},${H - P} Z`} fill="var(--color-sauge)" opacity="0.10" />
          <path d={path} fill="none" stroke="var(--color-sauge)" strokeWidth="2.2" strokeLinejoin="round" />
          {selected <= values.length && <circle cx={x(selected - 1)} cy={y(values[selected - 1])} r="4" fill="var(--color-sauge)" stroke="#fff" strokeWidth="2" />}
        </svg>
        <div className="mt-1 flex justify-between text-[11px] text-doux"><span>1er</span><span>{formatEURShort(max)} max</span><span>{cal.days.length}</span></div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-menthe pt-3">
          <div><p className="text-[13px] font-semibold">Solde du compte au 1er du mois</p><p className="text-[11px] text-doux">Sert de point de départ à la projection.</p></div>
          <AmountInput className="w-28" label="Solde d'ouverture" value={opening} onCommit={(c) => dispatch({ type: "patch_month", month, patch: { openingBalance: c } })} />
        </div>
        <p className="mt-2 text-[11px] leading-snug text-doux">Inclut salaire, mises de côté du jour de paie, prélèvements, crédits, habitudes prévues et dépenses libres déjà notées.</p>
      </Card>

      <Quote>Un pas à la fois : tu avances déjà.</Quote>
    </div>
  );
}
