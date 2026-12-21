"use client";
/**
 * Projets & Défis — pages du cahier : Mon projet voyage (et week-end),
 * Mon projet d'épargne (×4, une couleur chacun), Mon fonds d'urgence,
 * Défi des 100 cases, Avant d'acheter…
 */
import { useEffect, useState } from "react";
import { uid } from "@/lib/actions";
import { daysBetween, dateLabel, evaluateWish, formatEUR } from "@/lib/finance-engine";
import { PAGE_THEME, usePageTheme, type ThemeName } from "@/lib/themes";
import { MAX_SAVINGS_PROJECTS, type Cents, type Contribution, type TripKind } from "@/lib/types";
import { AddForm, AmountInput, Button, Card, ConfirmButton, ConfirmIcon, cx, Empty, Field, Gauge, Icon, inputCls, Money, PageHeader, parseEurosInput, Quote, THead, TotalLine } from "../ui";
import { CahierTabs, type ViewProps } from "./shared";

type Tab = "voyage" | "epargne" | "urgence" | "defi" | "envies";

const PAGES: { key: Tab; label: string; theme: ThemeName }[] = [
  { key: "epargne", label: "Mon projet d'épargne", theme: PAGE_THEME.epargne },
  { key: "urgence", label: "Mon fonds d'urgence", theme: PAGE_THEME.urgence },
  { key: "voyage", label: "Voyage & week-end", theme: PAGE_THEME.voyage },
  { key: "defi", label: "Défi des 100 cases", theme: PAGE_THEME.defi },
  { key: "envies", label: "Avant d'acheter…", theme: PAGE_THEME.envies },
];

export default function ProjectsView(props: ViewProps & { initialTab?: Tab | "projets" | "coussin" | "weekend"; onTabChange?: (t: Tab) => void }) {
  const init = props.initialTab === "projets" ? "epargne" : props.initialTab === "coussin" ? "urgence" : props.initialTab === "weekend" ? "voyage" : props.initialTab;
  const [tab, setTabState] = useState<Tab>(init && PAGES.some((p) => p.key === init) ? init : "epargne");
  const setTab = (t: Tab) => { setTabState(t); props.onTabChange?.(t); };
  // L'onglet suit l'adresse (raccourcis, barre du bas, bouton Retour)
  useEffect(() => { if (init && PAGES.some((p) => p.key === init)) setTabState(init); }, [init]);
  const [trip, setTrip] = useState<TripKind>(props.initialTab === "weekend" ? "weekend" : "voyage");
  const [slot, setSlot] = useState(0);
  // Toute l'épargne (projets, fonds d'urgence, voyage, défi, envies) garde la couleur de la carte « Épargne actuelle »
  usePageTheme(PAGES.find((p) => p.key === tab)!.theme);
  const pending = props.state.wishlist.filter((w) => w.decision === "pending").length;
  return (
    <div className="space-y-4">
      <CahierTabs value={tab} onChange={(t) => { setTab(t); window.scrollTo({ top: 0 }); }}
        pages={PAGES.map((p) => (p.key === "envies" && pending ? { ...p, label: `${p.label} · ${pending}` } : p))} />
      {tab === "voyage" && <TripPage key={trip} kind={trip} setKind={setTrip} {...props} />}
      {tab === "epargne" && <EpargnePage slot={slot} setSlot={setSlot} {...props} />}
      {tab === "urgence" && <UrgencePage {...props} />}
      {tab === "defi" && <DefiPage {...props} />}
      {tab === "envies" && <EnviesPage {...props} />}
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Contribute({ onSave, label = "Verser" }: { onSave: (c: Cents) => void; label?: string }) {
  const [v, setV] = useState("");
  const c = parseEurosInput(v);
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (c) { onSave(c); setV(""); } }}>
      <input className={inputCls} inputMode="decimal" placeholder="Versement €" value={v} onChange={(e) => setV(e.target.value)} aria-label="Montant à verser" />
      <Button type="submit" small disabled={!c} className="shrink-0 px-4">{label}</Button>
    </form>
  );
}

/** Tableau du cahier : Date / Versement / Total épargné (total cumulé) */
function VersementsTable({ contributions, onRemove }: { contributions: Contribution[]; onRemove: (id: string) => void }) {
  const rows = [...contributions].sort((a, b) => (a.date < b.date ? -1 : 1));
  let total = 0;
  const tpl = "4.2rem minmax(0,1fr) 6rem 1.2rem";
  return (
    <div className="mt-3">
      <THead cols={["Date", "Versement", "Total épargné", ""]} template={tpl} />
      {rows.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Le premier versement est le plus important.</p>}
      {rows.map((c) => {
        total += c.amount;
        return (
          <div key={c.id} className="grid items-center gap-2 border-b border-menthe px-3 py-1.5 text-[13px] last:border-0" style={{ gridTemplateColumns: tpl }}>
            <span className="font-semibold text-doux">{dateLabel(c.date)}</span>
            <span className="truncate"><Money value={c.amount} className="font-semibold" />{c.note && <span className="ml-1 text-[11px] text-doux">· {c.note}</span>}</span>
            <Money value={total} className="text-right font-bold text-sauge-fonce" />
            <button aria-label="Supprimer le versement" className="text-doux/50 hover:text-corail" onClick={() => onRemove(c.id)}><Icon name="close" className="h-3.5 w-3.5" /></button>
          </div>
        );
      })}
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><p className="etiquette mb-1">{label}</p>{children}</div>;
}

/* ================================================================== */
/* Mon projet voyage (et week-end)                                      */
/* ================================================================== */
const TRIP = {
  voyage: { noun: "voyage", days: 7, lines: ["Transport", "Logement", "Repas", "Activités", "Souvenirs"] },
  weekend: { noun: "week-end", days: 2, lines: ["Transport", "Hébergement", "Repas", "Activités"] },
} as const;

function TripPage({ state, report: r, today, dispatch, toast, kind, setKind }: ViewProps & { kind: TripKind; setKind: (k: TripKind) => void }) {
  const cfg = TRIP[kind];
  const t = state.travelProjects.find((x) => (x.kind ?? "voyage") === kind);
  const tr = t ? r.travels.find((x) => x.id === t.id) : undefined;
  const [wish, setWish] = useState("");
  const [line, setLine] = useState({ label: "", planned: "" });
  const tpl = "minmax(0,1fr) 6rem 6rem";
  const patch = (item: Record<string, unknown>) => t && dispatch({ type: "upsert", collection: "travelProjects", item: { id: t.id, ...item } });

  return (
    <div className="space-y-4">
      <PageHeader title={kind === "weekend" ? "Mon projet week-end" : "Mon projet voyage"} subtitle="Je rêve, je calcule, je pars" />
      <div className="mx-auto grid max-w-[280px] grid-cols-2 gap-1 rounded-full border border-ligne bg-white p-1" role="tablist">
        {(["voyage", "weekend"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
            className={cx("h-9 rounded-full text-[13px] font-bold", kind === k ? "bg-sauge text-white" : "text-sauge-fonce")}>{k === "weekend" ? "Week-end" : "Voyage"}</button>
        ))}
      </div>

      {!t || !tr ? (
        <Card subtitle={kind === "weekend" ? "Une escapade de 2 ou 3 jours : mêmes détails que pour un voyage." : "Destination, budget poste par poste, épargne jusqu'au départ."}>
          <Button className="w-full" onClick={() => dispatch({ type: "upsert", collection: "travelProjects", item: { id: uid(), kind, destination: kind === "weekend" ? "Mon week-end" : "Ma destination", departureDate: null, durationDays: cfg.days, travelers: 1, wishes: [], contributions: [], lines: cfg.lines.map((label) => ({ id: uid(), label, planned: 0, actual: 0 })) } })}>
            <Icon name="plane" className="h-4 w-4" /> Créer {kind === "weekend" ? "mon projet week-end" : "mon projet voyage"}
          </Button>
        </Card>
      ) : (
        <>
          <Card>
            <div className="grid grid-cols-2 gap-3">
              <Labeled label="Destination"><input className={inputCls} defaultValue={t.destination} onBlur={(e) => e.target.value.trim() && patch({ destination: e.target.value.trim() })} aria-label="Destination" /></Labeled>
              <Labeled label="Départ"><input className={inputCls} type="date" defaultValue={t.departureDate ?? ""} onChange={(e) => patch({ departureDate: e.target.value || null })} aria-label="Départ" /></Labeled>
              <Labeled label="Durée (jours)"><input className={inputCls} inputMode="numeric" defaultValue={t.durationDays} onBlur={(e) => patch({ durationDays: Math.max(1, Number(e.target.value) || 1) })} aria-label="Durée" /></Labeled>
              <Labeled label="Voyageurs"><input className={inputCls} inputMode="numeric" defaultValue={t.travelers} onBlur={(e) => patch({ travelers: Math.max(1, Number(e.target.value) || 1) })} aria-label="Voyageurs" /></Labeled>
            </div>
          </Card>

          <Card>
            <THead cols={["Poste de dépense", "Prévu", "Réel"]} template={tpl} />
            {tr.lines.map((l) => (
              <div key={l.id} className="grid items-center gap-2 border-b border-menthe px-1 py-1.5 last:border-0" style={{ gridTemplateColumns: tpl }}>
                <span className="flex min-w-0 items-center gap-1 pl-2"><span className="hyphens-auto text-[13.5px] font-semibold leading-tight" lang="fr">{l.label}</span><ConfirmIcon label={l.label} onConfirm={() => patch({ lines: t.lines.filter((x) => x.id !== l.id) })} /></span>
                <AmountInput label={`${l.label} prévu`} value={l.planned} onCommit={(c) => patch({ lines: t.lines.map((x) => (x.id === l.id ? { ...x, planned: c } : x)) })} />
                <AmountInput label={`${l.label} réel`} value={l.actual} onCommit={(c) => patch({ lines: t.lines.map((x) => (x.id === l.id ? { ...x, actual: c } : x)) })} />
              </div>
            ))}
            <div className="mt-2 grid gap-2 px-3 text-[13px] font-bold" style={{ gridTemplateColumns: tpl }}><span>Total</span><Money value={tr.budget} className="text-right" /><Money value={tr.actual} className="text-right" /></div>
            <AddForm label="Ajouter un poste" valid={!!line.label.trim()} onSubmit={() => { patch({ lines: [...t.lines, { id: uid(), label: line.label.trim(), planned: parseEurosInput(line.planned) ?? 0, actual: 0 }] }); setLine({ label: "", planned: "" }); }}>
              <div className="grid grid-cols-2 gap-2">
                <input className={inputCls} placeholder="Poste" value={line.label} onChange={(e) => setLine({ ...line, label: e.target.value })} aria-label="Poste" />
                <input className={inputCls} inputMode="decimal" placeholder="Prévu €" value={line.planned} onChange={(e) => setLine({ ...line, planned: e.target.value })} aria-label="Prévu" />
              </div>
            </AddForm>
          </Card>

          <div className="rounded-2xl border border-ligne bg-panel p-4">
            <p className="etiquette">Combien mettre de côté ?</p>
            <p className="mt-2 text-[15px] text-foret">
              Budget total <b className="num">{formatEUR(tr.budget)}</b> ÷ <b className="num">{tr.monthsLeft ?? "—"}</b> mois = <b className="num text-sauge-fonce">{tr.monthlyNeeded != null ? formatEUR(tr.monthlyNeeded) : "—"}</b> par mois
            </p>
            <p className="mt-1 text-[12px] text-doux">Reste à épargner : {formatEUR(tr.remaining)} · {formatEUR(tr.perTraveler)} par voyageur · {formatEUR(tr.perDay)} par jour</p>
          </div>

          <Card title={<span className="etiquette">Ma jauge d&apos;épargne</span>} right={<span className="num text-[15px] font-extrabold text-sauge-fonce">{tr.percent} %</span>}>
            <Gauge percent={tr.percent} label={`Épargne ${cfg.noun}`} />
            <div className="mt-3"><Contribute onSave={(c) => { dispatch({ type: "contribute", target: `travel:${t.id}`, amount: c, date: today }); toast(`+${formatEUR(c)} pour ${t.destination} !`, "bravo"); }} /></div>
            <VersementsTable contributions={t.contributions} onRemove={(id) => dispatch({ type: "remove_contribution", target: `travel:${t.id}`, id })} />
          </Card>

          <Card title={<span className="etiquette">Mes envies sur place</span>}>
            {t.wishes.length === 0 && <Empty>Ce que tu rêves de faire là-bas.</Empty>}
            <ul className="space-y-1.5">
              {t.wishes.map((w, i) => (
                <li key={i} className="flex items-center gap-2 text-[14px]"><Icon name="heart" className="h-4 w-4 text-sauge" /><span className="flex-1">{w}</span>
                  <button aria-label="Retirer" className="text-doux/60" onClick={() => patch({ wishes: t.wishes.filter((_, k) => k !== i) })}><Icon name="close" className="h-4 w-4" /></button></li>
              ))}
            </ul>
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (wish.trim()) { patch({ wishes: [...t.wishes, wish.trim()] }); setWish(""); } }}>
              <input className={inputCls} placeholder="Ajouter une envie" value={wish} onChange={(e) => setWish(e.target.value)} aria-label="Envie sur place" />
              <Button type="submit" small variant="soft" className="shrink-0">Ajouter</Button>
            </form>
          </Card>
          <ConfirmButton small danger className="w-full" confirmLabel="Supprimer définitivement ?" onConfirm={() => dispatch({ type: "remove", collection: "travelProjects", id: t.id })}>Supprimer ce projet</ConfirmButton>
        </>
      )}
    </div>
  );
}

/* ================================================================== */
/* Mon projet d'épargne : autant de projets qu'on veut, bouton +        */
/* ================================================================== */
function EpargnePage({ state, report: r, today, dispatch, toast, slot, setSlot }: ViewProps & { slot: number; setSlot: (n: number) => void }) {
  const p = state.savingsProjects[slot];
  const pr = p ? r.projects.find((x) => x.id === p.id) : undefined;
  const [n, setN] = useState({ name: "", target: "", date: "", why: "" });
  const patch = (item: Record<string, unknown>) => p && dispatch({ type: "upsert", collection: "savingsProjects", item: { id: p.id, ...item } });
  return (
    <div className="space-y-4">
      <PageHeader title="Mon projet d'épargne" subtitle="Un rêve + une date + un petit montant régulier" />
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Mes projets d'épargne">
        {state.savingsProjects.map((proj, i) => {
          const pct = r.projects.find((x) => x.id === proj.id)?.percent ?? 0;
          return (
            <button key={proj.id} onClick={() => setSlot(i)} aria-pressed={slot === i}
              className={cx("rounded-2xl border-2 bg-panel px-1.5 py-2 text-center text-sauge-fonce transition", slot === i ? "border-sauge shadow-sm" : "border-ligne opacity-80")}>
              <span className="titre block text-[12px] font-bold">Projet {i + 1}</span>
              <span className="block truncate text-[10.5px]">{proj.name}</span>
              <span className="num block text-[10px] font-bold">{pct} %</span>
            </button>
          );
        })}
        {state.savingsProjects.length < MAX_SAVINGS_PROJECTS && (
          <button onClick={() => setSlot(state.savingsProjects.length)} aria-pressed={!p} aria-label="Ajouter un projet"
            className={cx("flex min-h-[64px] flex-col items-center justify-center rounded-2xl border-2 border-dashed px-1.5 py-2 text-sauge-fonce transition", !p ? "border-sauge bg-panel" : "border-ligne bg-white")}>
            <span className="text-[24px] font-bold leading-none">+</span>
            <span className="mt-0.5 text-[10.5px] font-semibold">Ajouter un projet</span>
          </button>
        )}
      </div>

      {!p || !pr ? (
        state.savingsProjects.length >= MAX_SAVINGS_PROJECTS ? <Empty>Tu as déjà {MAX_SAVINGS_PROJECTS} projets : termine ou supprime-en un pour en créer un nouveau.</Empty> : (
          <Card title={<span className="etiquette">Nouveau projet</span>}>
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); const tgt = parseEurosInput(n.target); if (n.name.trim() && tgt) { dispatch({ type: "upsert", collection: "savingsProjects", item: { id: uid(), name: n.name.trim(), target: tgt, targetDate: n.date || null, why: n.why.trim(), contributions: [] } }); setSlot(state.savingsProjects.length); setN({ name: "", target: "", date: "", why: "" }); } }}>
              <Labeled label="Mon projet"><input className={inputCls} placeholder="Ex. Vélo électrique" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} aria-label="Mon projet" /></Labeled>
              <div className="grid grid-cols-2 gap-2">
                <Labeled label="Objectif"><input className={inputCls} inputMode="decimal" placeholder="€" value={n.target} onChange={(e) => setN({ ...n, target: e.target.value })} aria-label="Objectif" /></Labeled>
                <Labeled label="Pour le"><input className={inputCls} type="date" value={n.date} onChange={(e) => setN({ ...n, date: e.target.value })} aria-label="Pour le" /></Labeled>
              </div>
              <Labeled label="Pourquoi ce projet compte pour moi"><textarea className={cx(inputCls, "h-20 py-2")} value={n.why} onChange={(e) => setN({ ...n, why: e.target.value })} aria-label="Pourquoi ce projet compte pour moi" /></Labeled>
              <Button type="submit" className="w-full" disabled={!n.name.trim() || !parseEurosInput(n.target)}>Créer le projet {state.savingsProjects.length + 1}</Button>
            </form>
          </Card>
        )
      ) : (
        <>
          <Card>
            <Labeled label="Mon projet"><input className={cx(inputCls, "font-semibold")} defaultValue={p.name} key={p.id + "n"} onBlur={(e) => e.target.value.trim() && patch({ name: e.target.value.trim() })} aria-label="Mon projet" /></Labeled>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Labeled label="Objectif"><AmountInput label="Objectif" value={p.target} onCommit={(c) => c > 0 && patch({ target: c })} /></Labeled>
              <Labeled label="Pour le"><input className={inputCls} type="date" key={p.id + "d"} defaultValue={p.targetDate ?? ""} onChange={(e) => patch({ targetDate: e.target.value || null })} aria-label="Pour le" /></Labeled>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-panel px-3 py-2.5">
              <span className="etiquette">À mettre de côté par mois</span>
              <span className="num text-[17px] font-extrabold text-sauge-fonce">{pr.monthlyNeeded != null ? formatEUR(pr.monthlyNeeded) : "—"}</span>
            </div>
            {pr.monthsLeft != null && pr.monthsLeft > 0 && <p className="mt-1 text-right text-[11px] text-doux">{formatEUR(pr.remaining)} ÷ {pr.monthsLeft} mois</p>}
            {pr.late && <p className="mt-1 text-[12px] font-semibold text-[#a8432b]">La date est passée : choisis une nouvelle date, sans culpabilité.</p>}
          </Card>

          <Card title={<span className="etiquette">Ma jauge</span>} right={<span className="num text-[15px] font-extrabold text-sauge-fonce">{pr.percent} %</span>}>
            <Gauge percent={pr.percent} label={p.name} />
            <div className="mt-3"><Contribute onSave={(c) => { dispatch({ type: "contribute", target: `project:${p.id}`, amount: c, date: today }); toast(`+${formatEUR(c)} pour « ${p.name} ». Chaque euro est une promesse tenue.`, "bravo"); }} /></div>
            <VersementsTable contributions={p.contributions} onRemove={(id) => dispatch({ type: "remove_contribution", target: `project:${p.id}`, id })} />
          </Card>

          <Card title={<span className="etiquette">Pourquoi ce projet compte pour moi</span>}>
            <textarea className={cx(inputCls, "h-24 py-2")} key={p.id + "w"} defaultValue={p.why} onBlur={(e) => e.target.value !== p.why && patch({ why: e.target.value.trim() })} aria-label="Pourquoi ce projet compte pour moi" />
          </Card>
          <ConfirmButton small danger className="w-full" confirmLabel="Supprimer définitivement ?" onConfirm={() => { dispatch({ type: "remove", collection: "savingsProjects", id: p.id }); setSlot(Math.max(0, slot - 1)); }}>Supprimer ce projet</ConfirmButton>
        </>
      )}
    </div>
  );
}

/* ================================================================== */
/* Mon fonds d'urgence                                                  */
/* ================================================================== */
function UrgencePage({ state, report: r, today, dispatch, toast }: ViewProps) {
  const e = r.emergency;
  return (
    <div className="space-y-4">
      <PageHeader title="Mon fonds d'urgence" subtitle="Mon coussin de sécurité pour les imprévus" />
      <Card>
        <p className="text-[13px] italic text-doux">Repère courant : mettre de côté l&apos;équivalent de 3 à 6 mois de dépenses essentielles. Commence petit, chaque euro compte.</p>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-2">
          <Labeled label="Dépenses essentielles par mois"><AmountInput label="Dépenses essentielles par mois" value={e.essentials} onCommit={(c) => dispatch({ type: "patch_emergency", patch: { essentialsOverride: c } })} /></Labeled>
          <span className="pb-2.5 text-[18px] font-bold text-doux">×</span>
          <Labeled label="Mois">
            <select className="h-10 rounded-xl border border-ligne bg-white px-2 text-[15px] font-bold" value={e.targetMonths} onChange={(ev) => dispatch({ type: "patch_emergency", patch: { targetMonths: Number(ev.target.value) } })} aria-label="Nombre de mois">
              {[3, 4, 5, 6].map((m) => <option key={m} value={m}>{m} mois</option>)}
            </select>
          </Labeled>
        </div>
        {state.emergencyFund.essentialsOverride == null
          ? <p className="mt-1 text-[11px] text-doux">Calcul automatique : fixes + crédits + habitudes + annuel ÷ 12</p>
          : <button className="mt-1 text-[11px] font-semibold text-sauge-fonce" onClick={() => dispatch({ type: "patch_emergency", patch: { essentialsOverride: null } })}>Revenir au calcul automatique</button>}
        <TotalLine label="Mon objectif de sécurité" value={e.target}>
          <p className="mt-0.5 text-right text-[11px] text-doux">{String(e.monthsCovered).replace(".", ",")} mois déjà couverts{e.monthsToGoal != null ? ` · objectif dans ${e.monthsToGoal} mois au rythme actuel` : ""}</p>
        </TotalLine>
      </Card>
      <Card title={<span className="etiquette">Ma jauge</span>} right={<span className="num text-[15px] font-extrabold text-sauge-fonce">{e.percent} %</span>}>
        <Gauge percent={e.percent} label="Fonds d'urgence" />
        <div className="mt-3"><Contribute onSave={(c) => { dispatch({ type: "contribute", target: "emergency", amount: c, date: today }); toast(`+${formatEUR(c)} dans ton coussin de sécurité.`, "bravo"); }} /></div>
        <VersementsTable contributions={state.emergencyFund.contributions} onRemove={(id) => dispatch({ type: "remove_contribution", target: "emergency", id })} />
      </Card>
    </div>
  );
}

/* ================================================================== */
/* Défi des 100 cases                                                   */
/* ================================================================== */
function DefiPage({ report: r, today, dispatch, toast }: ViewProps) {
  const c = r.challenge;
  return (
    <div className="space-y-4">
      <PageHeader title="Défi des 100 cases" subtitle="Je choisis un montant, je coche une case à chaque versement" />
      <Card>
        <div className="flex items-center justify-between gap-3">
          <span className="etiquette">Chaque case vaut</span>
          <AmountInput className="w-28" label="Chaque case vaut" value={c.caseValue} onCommit={(v) => v > 0 && dispatch({ type: "patch_challenge", patch: { caseValue: v } })} />
        </div>
        <div className="mt-4 grid grid-cols-10 gap-1">
          {Array.from({ length: 100 }, (_, i) => i + 1).map((n) => {
            const on = c.checked.has(n);
            return (
              <button key={n} aria-pressed={on} aria-label={`Case ${n}`}
                onClick={() => { dispatch({ type: "toggle_challenge_case", n, date: today }); if (!on && [25, 50, 75, 100].includes(c.count + 1)) toast(`${c.count + 1} cases cochées : ${formatEUR((c.count + 1) * c.caseValue)} ! Célèbre ça.`, "bravo"); }}
                className={cx("num aspect-square rounded-md border text-[11px] font-bold transition", on ? "pop border-sauge bg-sauge text-white" : "border-ligne bg-white text-doux hover:bg-panel")}>
                {n}
              </button>
            );
          })}
        </div>
        <TotalLine label="Total à la dernière case" value={c.total}>
          <p className="mt-0.5 text-right text-[12px] text-foret">100 × {formatEUR(c.caseValue)} = {formatEUR(c.total)}</p>
          <p className="text-right text-[11px] text-doux">{c.count} case{c.count > 1 ? "s" : ""} cochée{c.count > 1 ? "s" : ""} · {formatEUR(c.saved)} épargnés</p>
        </TotalLine>
      </Card>
      <Quote>Célèbre chaque objectif atteint, même le plus petit.</Quote>
    </div>
  );
}

/* ================================================================== */
/* Avant d'acheter…                                                     */
/* ================================================================== */
function EnviesPage({ state, today, dispatch, toast }: ViewProps) {
  const [w, setW] = useState({ item: "", price: "" });
  const [open, setOpen] = useState<string | null>(null);
  const [target, setTarget] = useState<string>("emergency");
  const all = [...state.wishlist].sort((a, b) => (a.decision === "pending" ? 0 : 1) - (b.decision === "pending" ? 0 : 1) || (a.reviewOn < b.reviewOn ? -1 : 1));
  const targets = [{ v: "emergency", l: "Mon fonds d'urgence" }, ...state.savingsProjects.map((p) => ({ v: `project:${p.id}`, l: p.name })), ...state.travelProjects.map((t) => ({ v: `travel:${t.id}`, l: `${t.kind === "weekend" ? "Week-end" : "Voyage"} · ${t.destination}` }))];
  const tpl = "minmax(0,1fr) 4.2rem 3.8rem 4.8rem";
  const saved = state.wishlist.filter((x) => x.decision === "renounce").reduce((s, x) => s + x.price, 0);
  return (
    <div className="space-y-4">
      <PageHeader title="Avant d'acheter…" subtitle="Mes envies passent 7 jours en pause avant décision" />
      <Card>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); const p = parseEurosInput(w.price); if (w.item.trim() && p) { dispatch({ type: "add_wish", item: w.item.trim(), price: p, date: today }); setW({ item: "", price: "" }); toast("En pause pour 7 jours. Je te le rappelle le moment venu."); } }}>
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <input className={inputCls} placeholder="Mon envie" value={w.item} onChange={(e) => setW({ ...w, item: e.target.value })} aria-label="Mon envie" />
            <input className={inputCls} inputMode="decimal" placeholder="Prix €" value={w.price} onChange={(e) => setW({ ...w, price: e.target.value })} aria-label="Prix" />
          </div>
          <Button type="submit" className="w-full" disabled={!w.item.trim() || !parseEurosInput(w.price)}>Mettre en pause 7 jours</Button>
        </form>
      </Card>

      <Card>
        <THead cols={["Mon envie", "Prix", "J'y repense le", "Décision"]} template={tpl} />
        {all.length === 0 && <p className="py-3 text-center text-[13px] text-doux">Aucune envie en pause. Ton futur toi te dit merci.</p>}
        {all.map((x) => {
          const left = daysBetween(today, x.reviewOn);
          const ready = x.decision === "pending" && left <= 0;
          const ev = x.decision === "pending" && open === x.id ? evaluateWish(state, x, today) : null;
          return (
            <div key={x.id} className="border-b border-menthe last:border-0">
              <button className="grid w-full items-center gap-2 px-3 py-2 text-left text-[13px]" style={{ gridTemplateColumns: tpl }} onClick={() => setOpen(open === x.id ? null : x.id)} aria-expanded={open === x.id}>
                <span className="hyphens-auto font-semibold leading-tight" lang="fr">{x.item}</span>
                <Money value={x.price} className="text-right" />
                <span className="text-right text-doux">{dateLabel(x.reviewOn)}</span>
                <span className={cx("text-right text-[12px] font-bold", x.decision === "renounce" ? "text-sauge-fonce" : x.decision === "buy" ? "text-doux" : ready ? "text-corail" : "text-sauge-fonce")}>
                  {x.decision === "renounce" ? "Renoncé ✓" : x.decision === "buy" ? "Acheté" : ready ? "À décider" : `J−${left}`}
                </span>
              </button>
              {open === x.id && x.decision === "pending" && ev && (
                <div className="mx-2 mb-2 rounded-xl bg-panel px-3 py-2.5 text-[13px]">
                  <p className="mb-1 flex items-center gap-1.5 font-bold text-foret"><Icon name="spark" className="h-4 w-4" /> L&apos;avis de l&apos;agent</p>
                  {ev.lines.map((l, i) => <p key={i} className="text-doux">{l}</p>)}
                  <p className="mt-1 font-semibold text-foret">{ev.message}</p>
                  {ready ? (
                    <div className="mt-2 space-y-2">
                      <Field label="Si je renonce, j'épargne vers :">
                        <select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}>
                          {targets.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
                        </select>
                      </Field>
                      <div className="grid grid-cols-2 gap-2">
                        <Button small variant="soft" onClick={() => { dispatch({ type: "decide_wish", id: x.id, decision: "buy", date: today }); toast("Achat noté dans ton enveloppe Shopping. Profite-en sans culpabilité !"); }}>Acheter</Button>
                        <Button small onClick={() => { dispatch({ type: "decide_wish", id: x.id, decision: "renounce", date: today, transferTo: target }); toast(`Bravo ! ${formatEUR(x.price)} transférés vers ton épargne.`, "bravo"); }}>Renoncer & épargner</Button>
                      </div>
                    </div>
                  ) : (
                    <button className="mt-2 text-[12px] font-semibold text-doux hover:text-corail" onClick={() => dispatch({ type: "remove", collection: "wishlist", id: x.id })}>L&apos;envie est déjà passée : retirer</button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {saved > 0 && <p className="mt-2 rounded-xl bg-panel px-3 py-2 text-center text-[13px] font-semibold text-sauge-fonce">{formatEUR(saved)} épargnés en renonçant. Bravo !</p>}
      </Card>
    </div>
  );
}
