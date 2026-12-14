"use client";
import { useMemo, useState, type ReactNode } from "react";
import { uid } from "@/lib/actions";
import { computeYear, dateLabel, formatEUR, formatEURShort, habitSuggestions, monthLabel, plural } from "@/lib/finance-engine";
const SHORT = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc"];
import { AddForm, Badge, Button, Card, Check, ConfirmButton, cx, Empty, Icon, inputCls, Money, Quote, Row, Tabs } from "../ui";
import type { ViewProps } from "./shared";
import { withBase } from "@/lib/base-path";
import { THEMES, usePageTheme, type ThemeName } from "@/lib/themes";

type Tab = "bilan" | "victoires" | "ia" | "compte";

export interface AccountProps {
  mode: "supabase" | "local";
  demo?: boolean;
  onOpenInstall: () => void;
  email: string | null;
  isAnonymous: boolean;
  onSignOut?: () => void;
  onLinkEmail?: (email: string, password: string) => Promise<string | null>;
  onDeleteAccount?: () => void;
  onLoadExample: () => void;
  onReset: () => void;
  onExport: () => void;
  notifications: "unsupported" | "default" | "granted" | "denied";
  onEnableNotifications: () => void;
}

export default function ReviewView(props: ViewProps & { account: AccountProps }) {
  const [tab, setTab] = useState<Tab>("bilan");
  const TAB_THEME: Record<Tab, ThemeName> = { bilan: "jaune", victoires: "orange", ia: "violet", compte: "vert" };
  usePageTheme(TAB_THEME[tab]);
  const dot = (t: Tab) => THEMES[TAB_THEME[t]].primary;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-extrabold text-foret">Bilan & Règles IA</h1>
        <p className="text-[13px] text-doux">Regarde le chemin parcouru : il compte autant que l&apos;arrivée.</p>
      </div>
      <Tabs<Tab> value={tab} onChange={setTab} options={[
        { value: "bilan", label: "Bilan 12 mois", color: dot("bilan") },
        { value: "victoires", label: "Victoires", color: dot("victoires") },
        { value: "ia", label: "Règles IA", color: dot("ia") },
        { value: "compte", label: "Compte", color: dot("compte") },
      ]} />
      {tab === "bilan" && <Year {...props} />}
      {tab === "victoires" && <Victories {...props} />}
      {tab === "ia" && <Rules {...props} />}
      {tab === "compte" && <Account {...props.account} />}
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Year({ state, month, today }: ViewProps) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const y = useMemo(() => computeYear(state, year, today), [state, year, today]);
  const max = Math.max(1, ...y.rows.map((r) => Math.max(r.revenus, r.depenses)));
  return (
    <div className="space-y-3">
      <Card title={`Bilan de l'année ${year}`} subtitle={`Taux d'épargne : ${y.tauxEpargne} % des revenus`}
        right={<div className="flex gap-1">
          <button className="grid h-8 w-8 place-items-center rounded-lg text-sauge hover:bg-menthe" aria-label="Année précédente" onClick={() => setYear(year - 1)}><Icon name="left" className="h-4 w-4" /></button>
          <button className="grid h-8 w-8 place-items-center rounded-lg text-sauge hover:bg-menthe" aria-label="Année suivante" onClick={() => setYear(year + 1)}><Icon name="right" className="h-4 w-4" /></button>
        </div>}>
        <div className="flex h-28 items-end gap-1" role="img" aria-label="Revenus, dépenses et épargne par mois">
          {y.rows.map((r) => (
            <div key={r.month} className="flex flex-1 flex-col items-center gap-0.5">
              <div className="flex h-24 w-full items-end justify-center gap-[2px]">
                <span className="w-1/3 rounded-t bg-sauge/80" style={{ height: `${(r.revenus / max) * 100}%` }} />
                <span className="w-1/3 rounded-t bg-corail/70" style={{ height: `${(r.depenses / max) * 100}%` }} />
                <span className="w-1/3 rounded-t bg-ardoise" style={{ height: `${(r.epargne / max) * 100}%` }} />
              </div>
              <span className="text-[9px] font-semibold text-doux">{SHORT[Number(r.month.slice(5)) - 1]}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-center gap-3 text-[11px] font-semibold text-doux">
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-sauge" />Revenus</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-corail" />Dépenses</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-ardoise" />Épargné</span>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden">
        <table className="num w-full text-[12px]">
          <thead className="bg-menthe/80 text-doux">
            <tr><th className="px-3 py-2 text-left font-semibold">Mois</th><th className="px-1 py-2 text-right font-semibold">Revenus</th><th className="px-1 py-2 text-right font-semibold">Dépenses</th><th className="px-1 py-2 text-right font-semibold">Épargné</th><th className="px-3 py-2 text-right font-semibold">Total</th></tr>
          </thead>
          <tbody>
            {y.rows.map((r) => (
              <tr key={r.month} className={cx("border-t border-menthe", r.month === month && "bg-eau/10", r.future && !r.hasData && "text-doux/60")}>
                <td className="px-3 py-2 font-semibold capitalize">{monthLabel(r.month, false)}</td>
                <td className="px-1 py-2 text-right">{r.revenus ? formatEURShort(r.revenus) : "—"}</td>
                <td className="px-1 py-2 text-right">{r.depenses ? formatEURShort(r.depenses) : "—"}</td>
                <td className="px-1 py-2 text-right font-semibold text-sauge">{r.epargne ? formatEURShort(r.epargne) : "—"}</td>
                <td className="px-3 py-2 text-right font-bold text-ardoise">{r.cumul ? formatEURShort(r.cumul) : "—"}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-ligne bg-menthe/50 font-bold">
              <td className="px-3 py-2">Année</td>
              <td className="px-1 py-2 text-right">{formatEURShort(y.totals.revenus)}</td>
              <td className="px-1 py-2 text-right">{formatEURShort(y.totals.depenses)}</td>
              <td className="px-1 py-2 text-right text-sauge">{formatEURShort(y.totals.epargne)}</td>
              <td className="px-3 py-2 text-right text-ardoise">{formatEURShort(y.totals.epargne)}</td>
            </tr>
          </tbody>
        </table>
      </Card>
      <p className="px-1 text-[11px] leading-snug text-doux">Dépenses = charges prioritaires du mois + dépenses libres notées. Épargné = versements (coussin, projets, voyage) + cases cochées du défi.</p>
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Victories({ state, month, today, dispatch, toast }: ViewProps) {
  const mb = state.months.find((m) => m.month === month);
  const [small, setSmall] = useState(mb?.smallVictory ?? "");
  const [title, setTitle] = useState("");
  const done = state.victories.filter((v) => v.done).length;
  return (
    <div className="space-y-3">
      <Card title={`Ma petite victoire de ${monthLabel(month, false)}`} subtitle="Même minuscule, elle compte.">
        <textarea className={cx(inputCls, "h-20 py-2")} value={small} onChange={(e) => setSmall(e.target.value)} onBlur={() => small !== (mb?.smallVictory ?? "") && dispatch({ type: "patch_month", month, patch: { smallVictory: small.trim() } })}
          placeholder="Ex. J'ai tenu mon budget courses 3 semaines sur 4" aria-label="Ma petite victoire du mois" />
      </Card>

      <Card title={<span className="flex items-center gap-2"><Icon name="trophy" className="h-4 w-4 text-corail" /> Mes victoires financières</span>} subtitle={plural(done, "victoire célébrée", "victoires célébrées")}>
        {state.victories.length === 0 && <Empty>Ta première victoire t&apos;attend : un abonnement résilié, un mois bouclé…</Empty>}
        {[...state.victories].sort((a, b) => Number(a.done) - Number(b.done) || (a.date < b.date ? 1 : -1)).map((v) => (
          <Row key={v.id}>
            <Check checked={v.done} label={v.title} onChange={() => { dispatch({ type: "upsert", collection: "victories", item: { id: v.id, done: !v.done, date: !v.done ? today : v.date } }); if (!v.done) toast(`Bravo ! « ${v.title} » : tu peux être fier·e de toi.`, "bravo"); }} />
            <div className="min-w-0 flex-1">
              <p className={cx("text-[14px] font-semibold leading-snug", v.done && "text-sauge-fonce")}>{v.title}</p>
              {v.done && <p className="text-[11px] text-doux">célébrée le {dateLabel(v.date, true)}</p>}
            </div>
            {v.done && <Badge tone="corail">Bravo !</Badge>}
            <button aria-label="Supprimer" className="text-doux/50 hover:text-corail" onClick={() => dispatch({ type: "remove", collection: "victories", id: v.id })}><Icon name="close" className="h-4 w-4" /></button>
          </Row>
        ))}
        <AddForm label="Ajouter une victoire à viser" valid={!!title.trim()} onSubmit={() => { dispatch({ type: "upsert", collection: "victories", item: { id: uid(), title: title.trim(), date: today, done: false } }); setTitle(""); }}>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Finir de rembourser le crédit auto" aria-label="Victoire" />
        </AddForm>
      </Card>
      <Quote>Célèbre chaque objectif atteint, même le plus petit.</Quote>
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Rules({ state, month, today, dispatch, toast }: ViewProps) {
  const suggestions = habitSuggestions(state, month);
  const [envName, setEnvName] = useState("");
  return (
    <div className="space-y-3">
      <Card title="Ce que l'IA a retenu" subtitle="Tes habitudes sont pré-réservées dès l'entrée du salaire.">
        {state.habits.length === 0 && <Empty>Dis « essence 50 € » dans la saisie rapide : je m&apos;en souviendrai.</Empty>}
        {state.habits.map((h) => (
          <div key={h.id} className="border-b border-menthe py-2.5 last:border-0">
            <div className="flex items-center justify-between">
              <p className="text-[14px] font-semibold">{h.name}</p>
              <p className="text-[14px] font-bold"><Money value={h.amount} /> <span className="text-[11px] font-semibold text-doux">/ {h.frequency === "weekly" ? "semaine" : "mois"}</span></p>
            </div>
            {h.history.length > 0 && (
              <p className="mt-1 text-[11px] text-doux">Mémoire : {h.history.slice(-4).map((o) => `${formatEUR(o.amount)} (${dateLabel(o.date)}${o.source === "ia" ? ", IA" : ""})`).join(" → ")}</p>
            )}
          </div>
        ))}
        {suggestions.map((s) => (
          <div key={s.habitId} className="mt-2 rounded-xl bg-ardoise/10 p-3 text-[13px]">
            <p className="text-foret">{s.message}</p>
            <Button small className="mt-2" onClick={() => { dispatch({ type: "remember_habit", name: s.name, amount: s.suggested, date: today, source: "ia" }); toast("Habitude ajustée, budget recalculé."); }}>Ajuster à {formatEUR(s.suggested)}</Button>
          </div>
        ))}
      </Card>

      <Card title="Les règles de calcul (automatiques)">
        <ol className="space-y-2 text-[13px] leading-snug text-foret">
          <Rule n={1}>Dès l&apos;entrée du salaire, je déduis les <b>dépenses fixes & abonnements</b>.</Rule>
          <Rule n={2}>Je déduis chaque <b>mensualité de crédit</b> tant que l&apos;échéancier n&apos;est pas terminé. À la dernière échéance, la somme est <b>libérée</b> automatiquement.</Rule>
          <Rule n={3}>Je mets de côté <b>Total annuel ÷ 12</b> pour tes dépenses annuelles et tes cadeaux, au centime près (le total de l&apos;année est exact).</Rule>
          <Rule n={4}>Je pré-réserve tes <b>habitudes</b> (essence, courses) : montant × nombre de fois dans le mois.</Rule>
          <Rule n={5}><b>Reste à répartir</b> = Revenus − (Fixes + Dettes + Provisions ÷ 12 + Habitudes). Tu le répartis entre enveloppes, coussin, projets, voyage et défi.</Rule>
          <Rule n={6}>Chaque envie passe <b>7 jours en pause</b>. Si tu renonces, le montant part en épargne et devient une victoire.</Rule>
        </ol>
        <p className="mt-3 rounded-xl bg-menthe/70 px-3 py-2 text-[12px] text-doux">L&apos;IA comprend tes phrases ; tous les calculs sont faits par un moteur déterministe, testé, en centimes entiers.</p>
      </Card>

      <Card title="Mes enveloppes libres">
        <div className="flex flex-wrap gap-2">
          {state.profile.envelopeNames.map((n) => (
            <span key={n} className="inline-flex items-center gap-1 rounded-full border border-ligne bg-white py-1 pl-3 pr-1.5 text-[13px] font-semibold">
              {n}
              <button aria-label={`Retirer ${n}`} className="grid h-5 w-5 place-items-center rounded-full text-doux hover:bg-corail/15 hover:text-corail" onClick={() => dispatch({ type: "patch_profile", patch: { envelopeNames: state.profile.envelopeNames.filter((x) => x !== n) } })}><Icon name="close" className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = envName.trim(); if (v && !state.profile.envelopeNames.includes(v)) { dispatch({ type: "patch_profile", patch: { envelopeNames: [...state.profile.envelopeNames, v] } }); setEnvName(""); } }}>
          <input className={inputCls} value={envName} onChange={(e) => setEnvName(e.target.value)} placeholder="Nouvelle enveloppe (ex. Enfants)" aria-label="Nouvelle enveloppe" />
          <Button type="submit" small variant="soft" className="shrink-0">Ajouter</Button>
        </form>
      </Card>
    </div>
  );
}

function Rule({ n, children }: { n: number; children: ReactNode }) {
  return <li className="flex gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-corail text-[12px] font-bold text-white">{n}</span><span>{children}</span></li>;
}

/* ---------------------------------------------------------------- */
function Account(a: AccountProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <Card title="Mon compte" subtitle={a.mode === "local" ? "Mode local : tes données restent sur cet appareil." : a.isAnonymous ? "Compte d'essai : tes données sont sauvegardées en ligne sur cet appareil." : `Connecté·e : ${a.email}`}>
        {a.mode === "supabase" && a.isAnonymous && a.onLinkEmail && (
          <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); setMsg(await a.onLinkEmail!(email.trim(), password)); }}>
            <p className="text-[13px] text-doux">Garde ton budget pour toujours et retrouve-le sur tous tes appareils :</p>
            <input className={inputCls} type="email" required placeholder="ton@email.fr" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail" />
            <input className={inputCls} type="password" required minLength={8} placeholder="Mot de passe (8 caractères min.)" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Mot de passe" />
            <Button type="submit" className="w-full">Sauvegarder mon compte</Button>
            {msg && <p className="text-[12px] text-ardoise">{msg}</p>}
          </form>
        )}
        {a.mode === "supabase" && a.onSignOut && <Button variant="soft" className="mt-3 w-full" onClick={a.onSignOut}>Se déconnecter</Button>}
      </Card>

      <Card title="Installer l'application" subtitle="Sur ton écran d'accueil, en plein écran, sans App Store. QR code et étapes détaillées pour iPhone et Android.">
        <Button className="w-full" onClick={a.onOpenInstall}><Icon name="plus" className="h-4 w-4" strokeWidth={2.4} /> Voir comment installer</Button>
        {!a.demo && <a href={withBase("/installer/")} className="mt-2 flex h-10 items-center justify-center rounded-xl text-[13px] font-semibold text-sauge-fonce hover:bg-menthe">Ouvrir l&apos;affiche à imprimer (QR code)</a>}
      </Card>

      <Card title="Notifications bienveillantes" subtitle="Fin de pause de 7 jours, jour de paie, dernière échéance d'un crédit.">
        {a.demo ? <p className="text-[13px] text-doux">Disponibles dans l&apos;application installée sur ton téléphone (PWA).</p>
          : a.notifications === "granted" ? <Badge tone="sauge">Activées ✓</Badge>
          : a.notifications === "unsupported" ? <p className="text-[13px] text-doux">Sur iPhone, installe d&apos;abord l&apos;app sur l&apos;écran d&apos;accueil (Partager → Sur l&apos;écran d&apos;accueil) pour recevoir des notifications.</p>
          : a.notifications === "denied" ? <p className="text-[13px] text-doux">Notifications refusées : tu peux les réactiver dans les réglages du navigateur.</p>
          : <Button className="w-full" onClick={a.onEnableNotifications}><Icon name="bell" className="h-4 w-4" /> Activer les rappels</Button>}
      </Card>

      <Card title="Mes données">
        <div className="grid gap-2">
          <Button variant="soft" onClick={a.onExport}>{a.demo ? "Copier mon budget (JSON)" : "Exporter mon budget (JSON)"}</Button>
          <ConfirmButton onConfirm={a.onLoadExample} confirmLabel="Remplacer par l'exemple ?">Charger le budget d&apos;exemple</ConfirmButton>
          <ConfirmButton onConfirm={a.onReset} confirmLabel="Tout effacer, sûr·e ?" danger>Repartir de zéro</ConfirmButton>
          {a.onDeleteAccount && <ConfirmButton onConfirm={a.onDeleteAccount} confirmLabel="Supprimer définitivement ?" danger>Supprimer mon compte et mes données</ConfirmButton>}
        </div>
      </Card>
      <p className="text-center text-[11px] text-doux">Petit Futé Budget · tes données t&apos;appartiennent. Aucune publicité, aucune revente.</p>
    </div>
  );
}
