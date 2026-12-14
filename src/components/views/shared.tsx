"use client";
import type { BudgetAction } from "@/lib/actions";
import type { MonthReport } from "@/lib/finance-engine";
import { addMonths, monthLabel } from "@/lib/finance-engine";
import type { BudgetState, ISODate, MonthKey } from "@/lib/types";
import { Icon } from "../ui";

export interface ViewProps {
  state: BudgetState;
  report: MonthReport;
  month: MonthKey;
  setMonth: (m: MonthKey) => void;
  today: ISODate;
  dispatch: (...actions: BudgetAction[]) => void;
  toast: (message: string, tone?: "bravo" | "info") => void;
}

export function MonthSwitcher({ month, setMonth, today }: { month: MonthKey; setMonth: (m: MonthKey) => void; today: ISODate }) {
  const current = today.slice(0, 7);
  return (
    <div className="flex items-center justify-between rounded-2xl border border-ligne bg-white px-1.5 py-1">
      <button className="grid h-9 w-9 place-items-center rounded-xl text-sauge hover:bg-menthe" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mois précédent"><Icon name="left" /></button>
      <button className="text-[15px] font-bold capitalize text-foret" onClick={() => setMonth(current)}>
        {monthLabel(month)}{month !== current && <span className="ml-2 text-[11px] font-semibold normal-case text-ardoise">revenir à aujourd&apos;hui</span>}
      </button>
      <button className="grid h-9 w-9 place-items-center rounded-xl text-sauge hover:bg-menthe" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mois suivant"><Icon name="right" /></button>
    </div>
  );
}

export const CATEGORY_SUGGESTIONS = ["Courses", "Essence", "Loisirs", "Shopping", "Maison", "Santé", "Imprévus", "Transport", "Enfants", "Animaux"];
