"use client";
import type { BudgetAction } from "@/lib/actions";
import type { MonthReport } from "@/lib/finance-engine";
import { addMonths, monthLabel } from "@/lib/finance-engine";
import { THEMES, useThemeLock, type ThemeName } from "@/lib/themes";
import type { BudgetState, ISODate, MonthKey } from "@/lib/types";
import { cx, Icon } from "../ui";

export interface ViewProps {
  state: BudgetState;
  report: MonthReport;
  month: MonthKey;
  setMonth: (m: MonthKey) => void;
  today: ISODate;
  dispatch: (...actions: BudgetAction[]) => void;
  toast: (message: string, tone?: "bravo" | "info") => void;
}

export function MonthSwitcher({ month, setMonth, today, label }: { month: MonthKey; setMonth: (m: MonthKey) => void; today: ISODate; label?: string }) {
  const current = today.slice(0, 7);
  return (
    <div className="flex items-center justify-between rounded-2xl border border-ligne bg-white px-1.5 py-1">
      <button className="grid h-9 w-9 place-items-center rounded-xl text-sauge hover:bg-menthe" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mois précédent"><Icon name="left" /></button>
      <button className="text-[15px] font-bold capitalize text-foret" onClick={() => setMonth(current)}>
        {label ?? monthLabel(month)}{month !== current && <span className="ml-2 text-[11px] font-semibold normal-case text-sauge-fonce">revenir à aujourd&apos;hui</span>}
      </button>
      <button className="grid h-9 w-9 place-items-center rounded-xl text-sauge hover:bg-menthe" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mois suivant"><Icon name="right" /></button>
    </div>
  );
}

/** Sommaire des pages du cahier : une pastille par page, chacune dans sa couleur */
export function CahierTabs<T extends string>({ value, onChange, pages }: { value: T; onChange: (v: T) => void; pages: { key: T; label: string; theme: ThemeName }[] }) {
  const lock = useThemeLock(); // dans un univers du menu : toutes les pastilles prennent la couleur de la carte
  return (
    <nav aria-label="Pages du cahier" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {pages.map((p) => {
        const t = THEMES[lock ?? p.theme];
        const active = p.key === value;
        return (
          <button key={p.key} onClick={() => onChange(p.key)} aria-current={active ? "page" : undefined}
            className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition", active ? "shadow-sm" : "bg-white text-doux")}
            style={active ? { background: t.panel, borderColor: t.accent, color: t.dark } : { borderColor: t.accent }}>
            <i className="h-2.5 w-2.5 rounded-full" style={{ background: t.accent }} />
            {p.label}
          </button>
        );
      })}
    </nav>
  );
}

export const CATEGORY_SUGGESTIONS = ["Courses", "Essence", "Loisirs", "Shopping", "Maison", "Santé", "Imprévus", "Transport", "Enfants", "Animaux"];
