"use client";
import { useState } from "react";
import { uid } from "@/lib/actions";
import { daysBetween, dateLabel, evaluateWish, formatEUR, monthLabel, monthOf, plural } from "@/lib/finance-engine";
import { MAX_SAVINGS_PROJECTS, type Cents } from "@/lib/types";
import { AddForm, AmountInput, Badge, Bar, Button, Card, ConfirmButton, ConfirmIcon, cx, Empty, Field, Gauge, Icon, inputCls, Money, parseEurosInput, Quote, Row, Tabs } from "../ui";
import type { ViewProps } from "./shared";
import { THEMES, usePageTheme, type ThemeName } from "@/lib/themes";
import type { TripKind } from "@/lib/types";

type Tab = "projets" | "voyage" | "weekend" | "coussin" | "defi" | "envies";

/** Chaque onglet de Projets & Défis a sa propre couleur */
const TAB_THEME: Record<Tab, ThemeName> = { projets: "violet", voyage: "bleu", weekend: "orange", coussin: "vert", defi: "jaune", envies: "rose" };

export default function ProjectsView(props: ViewProps & { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(props.initialTab ?? "projets");
  usePageTheme(TAB_THEME[tab]);
  const pending = props.state.wishlist.filter((w) => w.decision === "pending").length;
  const dot = (t: Tab) => THEMES[TAB_THEME[t]].primary;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-extrabold text-foret">Projets & Défis</h1>
        <p className="text-[13px] text-doux">Célèbre chaque objectif atteint, même le plus petit.</p>
      </div>
      <Tabs<Tab> value={tab} onChange={setTab} options={[
        { value: "projets", label: "Mes projets", color: dot("projets") },
        { value: "voyage", label: "Voyage", color: dot("voyage") },
        { value: "weekend", label: "Week-end", color: dot("weekend") },
        { value: "coussin", label: "Coussin", color: dot("coussin") },
        { value: "defi", label: "100 cases", color: dot("defi") },
        { value: "envies", label: `Avant d'acheter${pending ? ` · ${pending}` : ""}`, color: dot("envies") },
      ]} />
      {tab === "projets" && <SavingsProjects {...props} />}
      {tab === "voyage" && <Travel key="voyage" kind="voyage" {...props} />}
      {tab === "weekend" && <Travel key="weekend" kind="weekend" {...props} />}
      {tab === "coussin" && <Emergency {...props} />}
      {tab === "defi" && <Challenge {...props} />}
      {tab === "envies" && <Wishlist {...props} />}
    </div>
  );
}

function Contribute({ onSave, label = "Verser" }: { onSave: (c: Cents) => void; label?: string }) {
  const [v, setV] = useState("");
  const c = parseEurosInput(v);
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (c) { onSave(c); setV(""); } }}>
      <input className={inputCls} inputMode="decimal" placeholder="Montant €" value={v} onChange={(e) => setV(e.target.value)} aria-label="Montant à verser" />
      <Button type="submit" small disabled={!c} className="shrink-0 px-4">{label}</Button>
    </form>
  );
}

/* ---------------------------------------------------------------- */
function SavingsProjects({ state, report: r, today, dispatch, toast }: ViewProps) {
  const [n, setN] = useState({ name: "", target: "", date: "", why: "" });
  return (
    <div className="space-y-3">
      {r.projects.length === 0 && <Empty>Jusqu&apos;à 4 projets en même temps : un vélo, un permis, un ordinateur…</Empty>}
      {r.projects.map((p) => (
        <Card key={p.id} title={p.name} subtitle={p.targetDate ? `Objectif ${formatEUR(p.target)} pour le ${dateLabel(p.targetDate, true)}` : `Objectif ${formatEUR(p.target)}`}
          right={p.percent >= 100 ? <Badge tone="corail">Atteint !</Badge> : <Badge tone="sauge">{p.percent} %</Badge>}>
          <Gauge percent={p.percent} label={p.name} />
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Stat label="Épargné" value={p.saved} tone="text-sauge" />
            <Stat label="Reste" value={p.remaining} />
            <Stat label="Par mois" value={p.monthlyNeeded ?? 0} tone="text-ardoise" hint={p.monthsLeft != null && p.monthsLeft > 0 ? `${p.monthsLeft} mois` : p.late ? "date dépassée" : "sans date"} />
          </div>
          {p.why && <p className="mt-3 rounded-xl bg-menthe/70 px-3 py-2 text-[13px] text-doux"><span className="font-semibold text-sauge-fonce">Pourquoi ce projet compte : </span>{p.why}</p>}
          <div className="mt-3"><Contribute onSave={(c) => { dispatch({ type: "contribute", target: `project:${p.id}`, amount: c, date: today }); toast(`+${formatEUR(c)} pour « ${p.name} ». Chaque euro est une promesse tenue.`, "bravo"); }} /></div>
          <ConfirmButton small danger className="mt-2" confirmLabel="Supprimer définitivement ?" onConfirm={() => dispatch({ type: "remove", collection: "savingsProjects", id: p.id })}>Supprimer ce projet</ConfirmButton>
        </Card>
      ))}
      {state.savingsProjects.length < MAX_SAVINGS_PROJECTS ? (
        <AddForm label={`Nouveau projet (${state.savingsProjects.length}/${MAX_SAVINGS_PROJECTS})`} valid={!!n.name.trim() && !!parseEurosInput(n.target)}
          onSubmit={() => { dispatch({ type: "upsert", collection: "savingsProjects", item: { id: uid(), name: n.name.trim(), target: parseEurosInput(n.target)!, targetDate: n.date || null, why: n.why.trim(), contributions: [] } }); setN({ name: "", target: "", date: "", why: "" }); }}>
          <input className={inputCls} placeholder="Mon projet" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} aria-label="Nom du projet" />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Objectif €"><input className={inputCls} inputMode="decimal" value={n.target} onChange={(e) => setN({ ...n, target: e.target.value })} /></Field>
            <Field label="Date cible"><input className={inputCls} type="date" value={n.date} onChange={(e) => setN({ ...n, date: e.target.value })} /></Field>
          </div>
          <textarea className={cx(inputCls, "h-20 py-2")} placeholder="Pourquoi ce projet compte pour moi" value={n.why} onChange={(e) => setN({ ...n, why: e.target.value })} aria-label="Pourquoi" />
        </AddForm>
      ) : <p className="text-center text-[12px] text-doux">4 projets en cours : c&apos;est le maximum pour rester concentré.</p>}
    </div>
  );
}

function Stat({ label, value, tone, hint }: { label: string; value: Cents; tone?: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-menthe/70 px-2 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-doux">{label}</p>
      <Money value={value} className={cx("text-[14px] font-bold", tone)} />
      {hint && <p className="text-[10px] text-doux">{hint}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
const TRIP = {
  voyage: { title: "Mon projet voyage", noun: "voyage", days: 7, lines: ["Transport", "Logement", "Repas", "Activités"], intro: "Destination, budget poste par poste, épargne automatique jusqu'au départ." },
  weekend: { title: "Mon projet week-end", noun: "week-end", days: 2, lines: ["Transport", "Hébergement", "Repas", "Activités"], intro: "Une escapade de 2 ou 3 jours : mêmes détails que pour un voyage, budget ÷ mois jusqu'au départ." },
} as const;

function Travel({ state, report: r, today, dispatch, toast, kind }: ViewProps & { kind: TripKind }) {
  const cfg = TRIP[kind];
  const t = state.travelProjects.find((x) => (x.kind ?? "voyage") === kind);
  const tr = t ? r.travels.find((x) => x.id === t.id) : undefined;
  const [wish, setWish] = useState("");
  const [line, setLine] = useState({ label: "", planned: "" });
  if (!t || !tr)
    return (
      <Card title={cfg.title} subtitle={cfg.intro}>
        <Button className="w-full" onClick={() => dispatch({ type: "upsert", collection: "travelProjects", item: { id: uid(), kind, destination: kind === "weekend" ? "Mon week-end" : "Ma destination", departureDate: null, durationDays: cfg.days, travelers: 1, wishes: [], contributions: [], lines: cfg.lines.map((label) => ({ id: uid(), label, planned: 0, actual: 0 })) } })}>
          <Icon name="plane" className="h-4 w-4" /> Créer {kind === "weekend" ? "mon projet week-end" : "mon projet voyage"}
        </Button>
      </Card>
    );
  const patch = (item: Record<string, unknown>) => dispatch({ type: "upsert", collection: "travelProjects", item: { id: t.id, ...item } });
  return (
    <div className="space-y-3">
      <Card title={<span className="flex items-center gap-2"><Icon name="plane" className="h-4 w-4 text-sauge" /> {kind === "weekend" ? "Week-end · " : ""}{t.destination}</span>}
        subtitle={t.departureDate ? `Départ le ${dateLabel(t.departureDate, true)} · ${plural(t.durationDays, "jour")} · ${plural(t.travelers, "voyageur")}` : "Choisis une date de départ"}
        right={<Badge tone="sauge">{tr.percent} %</Badge>}>
        <Gauge percent={tr.percent} label={`Épargne ${cfg.noun}`} />
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat label="Budget total" value={tr.budget} />
          <Stat label="Épargné" value={tr.saved} tone="text-sauge" />
          <Stat label="Par mois" value={tr.monthlyNeeded ?? 0} tone="text-sauge-fonce" hint={tr.monthsLeft != null ? `${tr.monthsLeft} mois avant le départ` : ""} />
        </div>
        <p className="mt-2 text-center text-[12px] text-doux">Budget total ÷ mois restants · {formatEUR(tr.perTraveler)} par voyageur · {formatEUR(tr.perDay)} par jour</p>
        <div className="mt-3"><Contribute onSave={(c) => { dispatch({ type: "contribute", target: `travel:${t.id}`, amount: c, date: today }); toast(`+${formatEUR(c)} pour ${t.destination} !`, "bravo"); }} /></div>
      </Card>

      <Card title={`Infos du ${cfg.noun}`}>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Destination"><input className={inputCls} defaultValue={t.destination} onBlur={(e) => e.target.value.trim() && patch({ destination: e.target.value.trim() })} /></Field>
          <Field label="Départ"><input className={inputCls} type="date" defaultValue={t.departureDate ?? ""} onChange={(e) => patch({ departureDate: e.target.value || null })} /></Field>
          <Field label="Durée (jours)"><input className={inputCls} inputMode="numeric" defaultValue={t.durationDays} onBlur={(e) => patch({ durationDays: Math.max(1, Number(e.target.value) || 1) })} /></Field>
          <Field label="Voyageurs"><input className={inputCls} inputMode="numeric" defaultValue={t.travelers} onBlur={(e) => patch({ travelers: Math.max(1, Number(e.target.value) || 1) })} /></Field>
        </div>
      </Card>

      <Card title="Postes de dépenses" subtitle="Prévu vs réel">
        <div className="grid grid-cols-[1fr_6rem_6rem] gap-2 pb-1 text-[11px] font-semibold text-doux"><span>Poste</span><span className="text-right">Prévu</span><span className="text-right">Réel</span></div>
        {tr.lines.map((l) => (
          <div key={l.id} className="grid grid-cols-[1fr_6rem_6rem] items-center gap-2 border-b border-menthe py-1.5 last:border-0">
            <span className="flex min-w-0 items-center gap-1"><span className="truncate text-[14px] font-semibold">{l.label}</span><ConfirmIcon label={l.label} onConfirm={() => patch({ lines: t.lines.filter((x) => x.id !== l.id) })} /></span>
            <AmountInput label={`${l.label} prévu`} value={l.planned} onCommit={(c) => patch({ lines: t.lines.map((x) => (x.id === l.id ? { ...x, planned: c } : x)) })} />
            <AmountInput label={`${l.label} réel`} value={l.actual} onCommit={(c) => patch({ lines: t.lines.map((x) => (x.id === l.id ? { ...x, actual: c } : x)) })} />
          </div>
        ))}
        <div className="mt-2 grid grid-cols-[1fr_6rem_6rem] gap-2 text-[13px] font-bold"><span>Total</span><Money value={tr.budget} className="text-right" /><Money value={tr.actual} className="text-right" /></div>
        <AddForm label="Ajouter un poste" valid={!!line.label.trim()} onSubmit={() => { patch({ lines: [...t.lines, { id: uid(), label: line.label.trim(), planned: parseEurosInput(line.planned) ?? 0, actual: 0 }] }); setLine({ label: "", planned: "" }); }}>
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Poste" value={line.label} onChange={(e) => setLine({ ...line, label: e.target.value })} aria-label="Poste" />
            <input className={inputCls} inputMode="decimal" placeholder="Prévu €" value={line.planned} onChange={(e) => setLine({ ...line, planned: e.target.value })} aria-label="Prévu" />
          </div>
        </AddForm>
      </Card>

      <Card title="Mes envies sur place">
        {t.wishes.length === 0 && <Empty>Ce que tu rêves de faire là-bas.</Empty>}
        <ul className="space-y-1.5">
          {t.wishes.map((w, i) => (
            <li key={i} className="flex items-center gap-2 text-[14px]"><Icon name="heart" className="h-4 w-4 text-corail" /><span className="flex-1">{w}</span>
              <button aria-label="Retirer" className="text-doux/60" onClick={() => patch({ wishes: t.wishes.filter((_, k) => k !== i) })}><Icon name="close" className="h-4 w-4" /></button></li>
          ))}
        </ul>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (wish.trim()) { patch({ wishes: [...t.wishes, wish.trim()] }); setWish(""); } }}>
          <input className={inputCls} placeholder="Ajouter une envie" value={wish} onChange={(e) => setWish(e.target.value)} aria-label="Envie sur place" />
          <Button type="submit" small variant="soft" className="shrink-0">Ajouter</Button>
        </form>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Emergency({ state, report: r, today, dispatch, toast }: ViewProps) {
  const e = r.emergency;
  return (
    <div className="space-y-3">
      <Card title={<span className="flex items-center gap-2"><Icon name="shield" className="h-4 w-4 text-sauge" /> Fonds d&apos;urgence</span>}
        subtitle={`Dépenses essentielles ${formatEUR(e.essentials)} × ${e.targetMonths} mois = ${formatEUR(e.target)}`}
        right={<Badge tone={e.percent >= 100 ? "corail" : "sauge"}>{e.percent} %</Badge>}>
        <Gauge percent={e.percent} label="Fonds d'urgence" />
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat label="Épargné" value={e.saved} tone="text-sauge" />
          <Stat label="Reste" value={e.remaining} />
          <div className="rounded-xl bg-menthe/70 px-2 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-doux">Couvert</p><p className="num text-[14px] font-bold text-ardoise">{String(e.monthsCovered).replace(".", ",")} mois</p>{e.monthsToGoal != null && <p className="text-[10px] text-doux">objectif dans {e.monthsToGoal} mois</p>}</div>
        </div>
        <div className="mt-3"><Contribute onSave={(c) => { dispatch({ type: "contribute", target: "emergency", amount: c, date: today }); toast(`+${formatEUR(c)} dans ton coussin de sécurité.`, "bravo"); }} /></div>
      </Card>

      <Card title="Mon calcul guidé">
        <p className="mb-2 text-[13px] font-semibold text-doux">Combien de mois veux-tu pouvoir tenir ?</p>
        <div className="grid grid-cols-4 gap-2">
          {[3, 4, 5, 6].map((m) => (
            <button key={m} onClick={() => dispatch({ type: "patch_emergency", patch: { targetMonths: m } })}
              className={cx("h-11 rounded-xl text-[15px] font-bold", e.targetMonths === m ? "bg-sauge text-white" : "border border-ligne bg-white text-doux")}>{m} mois</button>
          ))}
        </div>
        <Row className="mt-2">
          <div className="flex-1"><p className="text-[14px] font-semibold">Dépenses essentielles / mois</p><p className="text-[11px] text-doux">{state.emergencyFund.essentialsOverride == null ? "Calcul auto : fixes + crédits + habitudes + annuel ÷ 12" : "Montant saisi à la main"}</p></div>
          <AmountInput className="w-28" label="Dépenses essentielles" value={e.essentials} onCommit={(c) => dispatch({ type: "patch_emergency", patch: { essentialsOverride: c } })} />
        </Row>
        {state.emergencyFund.essentialsOverride != null && <button className="text-[12px] font-semibold text-ardoise" onClick={() => dispatch({ type: "patch_emergency", patch: { essentialsOverride: null } })}>Revenir au calcul automatique</button>}
      </Card>

      <Card title="Historique des versements" subtitle={plural(e.history.length, "versement")}>
        {e.history.length === 0 && <Empty>Le premier euro est le plus important.</Empty>}
        {e.history.slice(0, 12).map((c) => (
          <Row key={c.id}>
            <span className="w-16 text-[12px] font-semibold text-doux">{dateLabel(c.date)}</span>
            <span className="flex-1 truncate text-[13px] text-doux">{c.note || "Versement"}</span>
            <Money value={c.amount} className="text-[14px] font-bold text-sauge" />
            <button aria-label="Supprimer le versement" className="text-doux/50 hover:text-corail" onClick={() => dispatch({ type: "remove_contribution", target: "emergency", id: c.id })}><Icon name="close" className="h-4 w-4" /></button>
          </Row>
        ))}
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Challenge({ state, report: r, today, dispatch, toast }: ViewProps) {
  const c = r.challenge;
  return (
    <div className="space-y-3">
      <Card title={<span className="flex items-center gap-2"><Icon name="grid" className="h-4 w-4 text-corail" /> Défi des 100 cases</span>}
        subtitle={`${c.count} / 100 cases · ${formatEUR(c.saved)} sur ${formatEUR(c.total)}`}
        right={<div className="w-28"><p className="mb-0.5 text-right text-[10px] text-doux">Chaque case vaut</p><AmountInput label="Valeur d'une case" value={c.caseValue} onCommit={(v) => v > 0 && dispatch({ type: "patch_challenge", patch: { caseValue: v } })} /></div>}>
        <Gauge percent={c.percent} tone="corail" label="Défi des 100 cases" />
        <div className="mt-4 grid grid-cols-10 gap-1">
          {Array.from({ length: 100 }, (_, i) => i + 1).map((n) => {
            const on = c.checked.has(n);
            return (
              <button key={n} aria-pressed={on} aria-label={`Case ${n}`}
                onClick={() => { dispatch({ type: "toggle_challenge_case", n, date: today }); if (!on && [25, 50, 75, 100].includes(c.count + 1)) toast(`${c.count + 1} cases cochées : ${formatEUR((c.count + 1) * c.caseValue)} ! Célèbre ça.`, "bravo"); }}
                className={cx("num aspect-square rounded-md text-[11px] font-bold transition", on ? "pop bg-sauge text-white" : "bg-menthe text-doux hover:bg-ligne")}>
                {n}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-[12px] text-doux">Coche une case à chaque versement de {formatEUR(c.caseValue)}. Total à la fin : 100 × {formatEUR(c.caseValue)} = {formatEUR(c.total)}.</p>
      </Card>
      <Quote>Célèbre chaque objectif atteint, même le plus petit.</Quote>
      {state.challenge.checks.length > 0 && <p className="text-center text-[12px] text-doux">Dernière case cochée le {dateLabel([...state.challenge.checks].sort((a, b) => (a.date < b.date ? 1 : -1))[0].date, true)}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Wishlist({ state, today, dispatch, toast }: ViewProps) {
  const [w, setW] = useState({ item: "", price: "" });
  const [target, setTarget] = useState<string>("emergency");
  const pending = state.wishlist.filter((x) => x.decision === "pending").sort((a, b) => (a.reviewOn < b.reviewOn ? -1 : 1));
  const decided = state.wishlist.filter((x) => x.decision !== "pending").sort((a, b) => ((a.decidedOn ?? "") < (b.decidedOn ?? "") ? 1 : -1));
  const savedByRenouncing = decided.filter((x) => x.decision === "renounce").reduce((s, x) => s + x.price, 0);
  const targets = [{ v: "emergency", l: "Fonds d'urgence" }, ...state.savingsProjects.map((p) => ({ v: `project:${p.id}`, l: p.name })), ...state.travelProjects.map((t) => ({ v: `travel:${t.id}`, l: `${t.kind === "weekend" ? "Week-end" : "Voyage"} · ${t.destination}` }))];

  return (
    <div className="space-y-3">
      <Card title={<span className="flex items-center gap-2"><Icon name="pause" className="h-4 w-4 text-ardoise" /> Avant d&apos;acheter…</span>} subtitle="Note ton envie : elle passe 7 jours en pause. Si elle est toujours là, tu décides en conscience.">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); const p = parseEurosInput(w.price); if (w.item.trim() && p) { dispatch({ type: "add_wish", item: w.item.trim(), price: p, date: today }); setW({ item: "", price: "" }); toast("En pause pour 7 jours. Je te le rappelle le moment venu."); } }}>
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <input className={inputCls} placeholder="Mon envie" value={w.item} onChange={(e) => setW({ ...w, item: e.target.value })} aria-label="Mon envie" />
            <input className={inputCls} inputMode="decimal" placeholder="Prix €" value={w.price} onChange={(e) => setW({ ...w, price: e.target.value })} aria-label="Prix" />
          </div>
          <Button type="submit" className="w-full" disabled={!w.item.trim() || !parseEurosInput(w.price)}>Mettre en pause 7 jours</Button>
        </form>
      </Card>

      {pending.length === 0 && <Empty>Aucune envie en pause. Ton futur toi te dit merci.</Empty>}
      {pending.map((x) => {
        const left = daysBetween(today, x.reviewOn);
        const ready = left <= 0;
        const ev = evaluateWish(state, x, today);
        return (
          <Card key={x.id} title={x.item} subtitle={`Ajoutée le ${dateLabel(x.addedOn)} · j'y repense le ${dateLabel(x.reviewOn)}`}
            right={<div className="text-right"><Money value={x.price} className="block text-[16px] font-extrabold" />{ready ? <Badge tone="corail">Prêt à décider</Badge> : <Badge tone="ardoise">J−{left}</Badge>}</div>}>
            {!ready && <Bar value={7 - left} max={7} tone="ardoise" />}
            <div className={cx("mt-3 rounded-xl px-3 py-2.5 text-[13px]", ev.verdict === "serein" ? "bg-sauge/10" : ev.verdict === "a-reflechir" ? "bg-ardoise/10" : "bg-corail/10")}>
              <p className="mb-1 flex items-center gap-1.5 font-bold text-foret"><Icon name="spark" className="h-4 w-4" /> L&apos;avis de l&apos;agent</p>
              {ev.lines.map((l, i) => <p key={i} className="text-doux">{l}</p>)}
              <p className="mt-1 font-semibold text-foret">{ev.message}</p>
            </div>
            {ready ? (
              <div className="mt-3 space-y-2">
                <label className="block text-[12px] font-semibold text-doux">Si je renonce, j&apos;épargne vers :
                  <select className={cx(inputCls, "mt-1")} value={target} onChange={(e) => setTarget(e.target.value)}>
                    {targets.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="soft" onClick={() => { dispatch({ type: "decide_wish", id: x.id, decision: "buy", date: today }); toast("Achat noté dans ton enveloppe Shopping. Profite-en sans culpabilité !"); }}>Acheter</Button>
                  <Button onClick={() => { dispatch({ type: "decide_wish", id: x.id, decision: "renounce", date: today, transferTo: target }); toast(`Bravo ! ${formatEUR(x.price)} transférés vers ton épargne.`, "bravo"); }}>Renoncer & épargner</Button>
                </div>
              </div>
            ) : (
              <button className="mt-3 text-[12px] font-semibold text-doux hover:text-corail" onClick={() => dispatch({ type: "remove", collection: "wishlist", id: x.id })}>L&apos;envie est déjà passée : retirer</button>
            )}
          </Card>
        );
      })}

      {decided.length > 0 && (
        <Card title="Mes décisions" subtitle={savedByRenouncing > 0 ? `${formatEUR(savedByRenouncing)} épargnés en renonçant` : undefined}>
          {decided.slice(0, 10).map((x) => (
            <Row key={x.id}>
              <span className="flex-1 truncate text-[14px]">{x.item}</span>
              <Badge tone={x.decision === "renounce" ? "sauge" : "doux"}>{x.decision === "renounce" ? "Renoncé → épargne" : "Acheté"}</Badge>
              <Money value={x.price} className="text-[13px] font-bold" />
            </Row>
          ))}
        </Card>
      )}
      <p className="text-center text-[11px] text-doux">Mois en cours : {monthLabel(monthOf(today))}</p>
    </div>
  );
}
