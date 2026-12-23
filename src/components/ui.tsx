"use client";
/**
 * Composants d'interface partagés — palette Petit Futé Budget.
 */
import { useEffect, useState, type ReactNode } from "react";
import { formatEUR } from "@/lib/finance-engine";
import type { Cents } from "@/lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ */
/* Icônes (traits simples, 24 × 24)                                     */
/* ------------------------------------------------------------------ */
const PATHS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  calendar: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
  plus: "M12 5v14M5 12h14",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  check: "M5 12.5 10 17 19 7",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm6-3a6 6 0 0 1-12 0M12 18v3",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  left: "M15 18 9 12l6-6",
  right: "m9 18 6-6-6-6",
  close: "M6 6l12 12M18 6 6 18",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6",
  pause: "M9 5v14M15 5v14",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  plane: "M2 16l20-8-6 12-3-5-5 3 1-5z",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  undo: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  send: "M4 12l16-8-6 16-2-7z",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  file: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  trophy: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 20h8",
  print: "M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z",
};
export function Icon({ name, className = "h-5 w-5", strokeWidth = 1.9 }: { name: keyof typeof PATHS | string; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.spark} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Blocs                                                                */
/* ------------------------------------------------------------------ */
export function Card({ title, subtitle, right, children, className, id }: { title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("rounded-2xl border border-ligne bg-white p-4 shadow-[0_1px_2px_rgba(31,58,48,0.04)]", className)}>
      {(title || right) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-bold leading-tight text-foret">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-doux">{subtitle}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Money({ value, className, signed }: { value: Cents; className?: string; signed?: boolean }) {
  const s = formatEUR(Math.abs(value));
  return <span className={cx("num whitespace-nowrap", className)}>{signed ? (value < 0 ? "− " : "+ ") : value < 0 ? "− " : ""}{s}</span>;
}

/** « Ma jauge » du cahier : une rangée de 20 ronds, repères 25 / 50 / 75 / 100 % */
export function Gauge({ percent, label, compact }: { percent: number; tone?: string; label?: string; compact?: boolean }) {
  const p = Math.max(0, Math.min(100, percent));
  const filled = Math.floor(p / 5);
  return (
    <div role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="flex justify-between gap-[3px]">
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} className={cx("aspect-square max-w-[16px] flex-1 rounded-full border-[1.5px] transition", i < filled ? "border-sauge bg-sauge" : "border-ligne bg-white")} />
        ))}
      </div>
      {!compact && (
        <div className="mt-1.5 grid grid-cols-4 text-[11px] font-semibold">
          {[25, 50, 75, 100].map((m) => (
            <span key={m} className={cx("text-right num", p >= m ? "text-sauge-fonce" : "text-doux/60")}>{p >= m ? "✓ " : ""}{m}%</span>
          ))}
        </div>
      )}
    </div>
  );
}

/** En-tête de page façon cahier : titre Poppins centré + sous-titre */
export function PageHeader({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pt-1 text-center">
      <h1 className="text-[23px] font-bold leading-tight text-foret">{title}</h1>
      {subtitle && <p className="mx-auto mt-1 max-w-[34ch] text-[13px] italic text-doux">{subtitle}</p>}
      {children}
    </header>
  );
}

/** En-tête de tableau façon cahier (bandeau pastel, libellés en capitales) */
export function THead({ cols, template }: { cols: string[]; template: string }) {
  return (
    <div className="etiquette grid gap-2 rounded-xl bg-eau px-3 py-2 !text-foret" style={{ gridTemplateColumns: template }}>
      {cols.map((c, i) => <span key={c} className={i === 0 ? "" : "text-right"}>{c}</span>)}
    </div>
  );
}

/** Ligne « TOTAL … € » encadrée, comme au bas des tableaux du cahier */
export function TotalLine({ label, value, children }: { label: string; value: Cents; children?: ReactNode }) {
  return (
    <div className="mt-3 rounded-xl border border-ligne bg-panel px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="etiquette">{label}</span>
        <Money value={value} className="text-[16px] font-extrabold text-foret" />
      </div>
      {children}
    </div>
  );
}

export function Bar({ value, max, tone = "eau" }: { value: number; max: number; tone?: "sauge" | "eau" | "ardoise" | "corail" }) {
  const p = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const bar = { sauge: "bg-sauge", eau: "bg-eau", ardoise: "bg-ardoise", corail: "bg-corail" }[tone];
  return (
    <div className="h-2 overflow-hidden rounded-full bg-menthe">
      <div className={cx("h-full rounded-full transition-[width] duration-500", bar)} style={{ width: `${p}%` }} />
    </div>
  );
}

export function Badge({ children, tone = "corail" }: { children: ReactNode; tone?: "corail" | "sauge" | "ardoise" | "doux" }) {
  const cls = {
    corail: "bg-corail/15 text-[#9a3f27]",
    sauge: "bg-sauge/12 text-sauge-fonce",
    ardoise: "bg-ardoise/12 text-[#3149b0]",
    doux: "bg-menthe text-doux",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold", cls)}>{children}</span>;
}

export function Button({ children, onClick, variant = "primary", className, type = "button", disabled, small }: { children: ReactNode; onClick?: () => void; variant?: "primary" | "soft" | "ghost" | "coral" | "danger"; className?: string; type?: "button" | "submit"; disabled?: boolean; small?: boolean }) {
  const v = {
    primary: "bg-sauge text-white hover:bg-sauge-fonce active:bg-sauge-fonce",
    soft: "bg-menthe text-sauge-fonce hover:bg-ligne/70 border border-ligne",
    ghost: "text-sauge-fonce hover:bg-menthe",
    coral: "bg-corail text-white hover:brightness-95",
    danger: "text-[#a8432b] hover:bg-corail/10",
  }[variant];
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className={cx("inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition disabled:opacity-40", small ? "h-9 px-3 text-[13px]" : "h-11 px-4 text-[15px]", v, className)}>
      {children}
    </button>
  );
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; color?: string }[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition",
            value === o.value ? "bg-sauge text-white" : "border border-ligne bg-white text-doux")}>
          {o.color && <i className="h-2.5 w-2.5 rounded-full ring-2 ring-white/70" style={{ background: o.color }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Quote({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-white/60 px-4 py-3 text-[13px] italic leading-snug text-doux">« {children} »</p>;
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onChange}
      className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 transition",
        checked ? "border-sauge bg-sauge text-white" : "border-ligne bg-white text-transparent")}>
      <Icon name="check" className="h-4 w-4" strokeWidth={3} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Champs                                                               */
/* ------------------------------------------------------------------ */
export function parseEurosInput(s: string): Cents | null {
  const clean = s.replace(/[€\s  ]/g, "").replace(",", ".");
  if (!clean) return null;
  const n = Number(clean);
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null;
  return Math.round(n * 100);
}
const toInput = (c: Cents) => (c / 100).toFixed(2).replace(".", ",").replace(/,00$/, "");

/** Champ montant : saisie libre en euros, validé à la sortie du champ */
export function AmountInput({ value, onCommit, label, className, placeholder = "0" }: { value: Cents; onCommit: (c: Cents) => void; label: string; className?: string; placeholder?: string }) {
  const [draft, setDraft] = useState(value ? toInput(value) : "");
  useEffect(() => setDraft(value ? toInput(value) : ""), [value]);
  const commit = () => {
    const c = parseEurosInput(draft);
    if (c == null) { setDraft(value ? toInput(value) : ""); return; }
    if (c !== value) onCommit(c);
  };
  return (
    <label className={cx("relative block", className)}>
      <span className="sr-only">{label}</span>
      <input inputMode="decimal" value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        className="num h-10 w-full rounded-xl border border-ligne bg-white pl-3 pr-7 text-right font-semibold text-foret outline-none focus:border-sauge focus:ring-2 focus:ring-eau/40" />
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-doux">€</span>
    </label>
  );
}

export function TextInput({ value, onChange, placeholder, label, className, type = "text" }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string; className?: string; type?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="sr-only">{label}</span>
      <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-xl border border-ligne bg-white px-3 text-foret outline-none placeholder:text-doux/60 focus:border-sauge focus:ring-2 focus:ring-eau/40" />
    </label>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1 block text-[12px] font-semibold text-doux">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = "h-10 w-full rounded-xl border border-ligne bg-white px-3 text-foret outline-none placeholder:text-doux/60 focus:border-sauge focus:ring-2 focus:ring-eau/40";

/** Formulaire d'ajout repliable */
export function AddForm({ label, children, onSubmit, valid = true }: { label: string; children: ReactNode; onSubmit: () => void; valid?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-eau text-[13px] font-semibold text-sauge-fonce hover:bg-menthe">
        <Icon name="plus" className="h-4 w-4" /> {label}
      </button>
    );
  return (
    <form className="mt-3 space-y-2 rounded-xl bg-menthe/70 p-3" onSubmit={(e) => { e.preventDefault(); if (valid) { onSubmit(); setOpen(false); } }}>
      {children}
      <div className="flex gap-2 pt-1">
        <Button type="submit" small disabled={!valid} className="flex-1">Ajouter</Button>
        <Button variant="ghost" small onClick={() => setOpen(false)}>Annuler</Button>
      </div>
    </form>
  );
}

export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex items-center gap-3 border-b border-menthe py-2.5 last:border-0", className)}>{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-menthe/60 px-3 py-3 text-center text-[13px] text-doux">{children}</p>;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foret/30 backdrop-blur-[2px]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="sheet-in safe-bottom max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-4 pt-3 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ligne" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-foret">{title}</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-doux hover:bg-menthe" aria-label="Fermer"><Icon name="close" /></button>
        </div>
        {children}
        <div className="h-4" />
      </div>
    </div>
  );
}

/** Bouton à double appui (pas de boîte de dialogue bloquante : compatible PWA et aperçus intégrés) */
export function ConfirmButton({ children, onConfirm, confirmLabel = "Confirmer ?", danger, small, className }: { children: ReactNode; onConfirm: () => void; confirmLabel?: string; danger?: boolean; small?: boolean; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button small={small} className={className} variant={armed ? (danger ? "coral" : "primary") : danger ? "danger" : "soft"}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirmLabel : children}
    </Button>
  );
}

export function ConfirmIcon({ onConfirm, label }: { onConfirm: () => void; label: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" aria-label={armed ? `Confirmer la suppression de ${label}` : `Supprimer ${label}`}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}
      className={cx("inline-flex h-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold transition", armed ? "bg-corail px-2 text-white" : "w-7 text-doux/60 hover:bg-corail/10 hover:text-corail")}>
      {armed ? "Sûr ?" : <Icon name="trash" className="h-4 w-4" />}
    </button>
  );
}
