"use client";
/**
 * Petit Futé Budget — Ton assistant budget & achats
 * Application complète : authentification publique (Supabase + test immédiat),
 * chargement / sauvegarde automatique, agent IA de saisie rapide.
 * Écran d'ouverture : le menu principal (6 cartes pastel). Chaque carte ouvre
 * sa page dans la même couleur. Barre du bas : Accueil · Calendrier ·
 * + (saisie IA) · Projets & Défis · Bilan & Règles IA.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { applyActions, createEmptyState, type BudgetAction } from "@/lib/actions";
import { runAgent, type AgentResult } from "@/lib/agent-client";
import { createExampleState } from "@/lib/demo-data";
import { computeMonth, monthOf, toISODate } from "@/lib/finance-engine";
import { notificationStatus, requestNotifications, sendDueReminders, type NotificationStatus } from "@/lib/notify";
import { LocalRepository, SupabaseRepository, type BudgetRepository } from "@/lib/repository";
import { getSupabase } from "@/lib/supabase";
import { withBase } from "@/lib/base-path";
import { agentEndpoint } from "@/lib/agent-client";
import { markBootReady } from "@/lib/boot-guard";
import { isUniverse, MENU, routeFromQuery, routeHash, routeTab, sameRoute, type Route } from "@/lib/routes";
import { PAGE_THEME, THEMES, usePageTheme, type Theme } from "@/lib/themes";
import type { BudgetState } from "@/lib/types";
import InstallBanner from "./InstallBanner";
import InstallGuide from "./InstallGuide";
import QuickEntrySheet from "./QuickEntrySheet";
import { Button, cx, Field, Icon, inputCls, parseEurosInput, Sheet } from "./ui";
import { ObjectifsPage } from "./views/CahierPages";
import { DepartPage } from "./views/HomeView";
import MainMenu from "./views/MainMenu";
import ReviewView from "./views/ReviewView";
import UniversePage, { defaultTab } from "./views/UniversePage";

type SaveStatus = "idle" | "saving" | "saved" | "error" | "local";

export default function PetitFuteBudgetApp({ demo = false }: { demo?: boolean }) {
  const supabase = useMemo<SupabaseClient | null>(() => (demo ? null : getSupabase()), [demo]);
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [repo, setRepo] = useState<BudgetRepository | null>(null);
  const [state, setState] = useState<BudgetState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const lastSynced = useRef<BudgetState | null>(null);
  const undoState = useRef<BudgetState | null>(null);

  /* ---------- Navigation : le menu principal d'abord, toujours ---------- */
  const [route, setRoute] = useState<Route>(MENU);
  const routeRef = useRef<Route>(MENU);
  const useHistory = !demo; // la démo intégrée (iframe) navigue sans toucher à l'historique

  const writeHistory = useCallback((r: Route, mode: "push" | "replace") => {
    if (!useHistory) return;
    try {
      const url = window.location.pathname + window.location.search + routeHash(r);
      const prev = (window.history.state ?? {}) as { fromMenu?: boolean };
      // On garde l'état interne de Next.js (sinon le bouton Retour rechargerait la page).
      // fromMenu : cette entrée est posée sur le menu → « ← Menu » peut simplement revenir en arrière.
      const st = { ...prev, pf: r, fromMenu: r.view !== "menu" && (mode === "push" || Boolean(prev.fromMenu)) };
      if (mode === "push") window.history.pushState(st, "", url);
      else window.history.replaceState(st, "", url);
    } catch { /* navigation sans historique */ }
  }, [useHistory]);

  /** Ouvre une page. Depuis le menu : nouvelle entrée (le bouton Retour ramène au menu).
   *  Ailleurs : remplace l'entrée, pour que Retour ramène toujours au menu. */
  const open = useCallback((r: Route) => {
    const from = routeRef.current;
    if (sameRoute(from, r)) return;
    if (r.view === "menu") { goMenuRef.current(); return; }
    const target: Route = isUniverse(r.view) && !routeTab(r) ? { view: r.view, tab: defaultTab(r.view) } : r;
    writeHistory(target, from.view === "menu" ? "push" : "replace");
    routeRef.current = target;
    setRoute(target);
    window.scrollTo({ top: 0 });
  }, [writeHistory]);

  /** Change d'onglet dans la page ouverte (l'adresse suit, sans empiler l'historique) */
  const setTab = useCallback((tab: string) => {
    const from = routeRef.current;
    if (from.view === "menu" || from.view === "depart" || from.view === "objectifs") return;
    const target = { ...from, tab } as Route;
    writeHistory(target, "replace");
    routeRef.current = target;
    setRoute(target);
  }, [writeHistory]);

  const goMenu = useCallback(() => {
    if (routeRef.current.view === "menu") { window.scrollTo({ top: 0 }); return; }
    const st = useHistory ? (window.history.state as { pf?: Route; fromMenu?: boolean } | null) : null;
    if (st?.pf && st.pf.view !== "menu" && st.fromMenu) { window.history.back(); return; } // popstate fera le reste
    writeHistory(MENU, "replace");
    routeRef.current = MENU;
    setRoute(MENU);
    window.scrollTo({ top: 0 });
  }, [useHistory, writeHistory]);
  const goMenuRef = useRef(goMenu);
  goMenuRef.current = goMenu;

  // Bouton Retour du téléphone / du navigateur
  useEffect(() => {
    if (!useHistory) return;
    const onPop = (e: PopStateEvent) => {
      const r = (e.state as { pf?: Route } | null)?.pf ?? MENU;
      routeRef.current = r;
      setRoute(r);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [useHistory]);
  const [month, setMonth] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: "bravo" | "info"; id: number } | null>(null);
  const [notif, setNotif] = useState<NotificationStatus>("unsupported");

  /* ---------- Démarrage (côté client uniquement) ---------- */
  useEffect(() => {
    const t = toISODate(new Date());
    setToday(t);
    setMonth(monthOf(t));
    setNotif(notificationStatus());
    setMounted(true);
    const q = new URLSearchParams(window.location.search);
    // À chaque ouverture : le menu principal. Un raccourci de l'icône ouvre sa page par-dessus le menu.
    // Le raccourci est consommé (retiré de l'adresse) pour ne pas se rejouer au retour.
    const clean = new URLSearchParams(q);
    ["view", "action", "reparation"].forEach((k) => clean.delete(k));
    const base = window.location.pathname + (clean.toString() ? `?${clean}` : "");
    const keep = () => (window.history.state ?? {}) as Record<string, unknown>;
    if (!demo) {
      try { window.history.replaceState({ ...keep(), pf: MENU, fromMenu: false }, "", base); } catch { /* */ }
    }
    const shortcut = routeFromQuery(q);
    if (shortcut) {
      const target: Route = isUniverse(shortcut.view) && !routeTab(shortcut) ? { view: shortcut.view, tab: defaultTab(shortcut.view) } : shortcut;
      if (!demo) {
        try { window.history.pushState({ ...keep(), pf: target, fromMenu: true }, "", base + routeHash(target)); } catch { /* */ }
      }
      routeRef.current = target;
      setRoute(target);
    }
    if (q.get("action") === "saisie") setQuickOpen(true);
    if (q.get("action") === "installer") setInstallOpen(true);
    if (!demo && "serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register(withBase("/sw.js"), { scope: withBase("/"), updateViaCache: "none" }).then((r) => r.update().catch(() => {})).catch(() => {});
  }, [demo]);

  /* ---------- Authentification ---------- */
  useEffect(() => {
    if (!supabase) { setRepo(new LocalRepository()); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!supabase) return;
    setLoaded(false); setState(null); lastSynced.current = null;
    setRepo(userId ? new SupabaseRepository(supabase, userId) : null);
  }, [supabase, userId]);

  /* ---------- Chargement ---------- */
  useEffect(() => {
    if (!repo || !today) return;
    let cancelled = false;
    setLoadError(null);
    repo.load().then((s) => {
      if (cancelled) return;
      if (!s && demo) {
        const ex = createExampleState(today);
        setState(ex);
        lastSynced.current = null;
      } else {
        setState(s);
        lastSynced.current = s;
      }
      setSaveStatus(repo.kind === "local" ? "local" : "saved");
      setLoaded(true);
    }).catch((e: Error) => !cancelled && setLoadError(e.message || "Impossible de charger ton budget."));
    return () => { cancelled = true; };
  }, [repo, today, demo]);

  /* ---------- Sauvegarde automatique (différentielle) ---------- */
  useEffect(() => {
    if (!repo || !loaded || !state || state === lastSynced.current) return;
    setSaveStatus(repo.kind === "local" ? "local" : "saving");
    const snapshot = state;
    let done = false;
    const flush = () => {
      if (done) return;
      done = true;
      repo.save(lastSynced.current, snapshot)
        .then(() => { lastSynced.current = snapshot; setSaveStatus(repo.kind === "local" ? "local" : "saved"); })
        .catch(() => setSaveStatus("error"));
    };
    // Local : immédiat. En ligne : regroupe les frappes rapides, mais envoie tout si l'app passe en arrière-plan.
    const timer = setTimeout(flush, repo.kind === "local" ? 0 : 600);
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [state, repo, loaded]);

  // Nouvelle tentative de sauvegarde au retour du réseau
  useEffect(() => {
    const retry = () => setState((s) => (s ? { ...s } : s));
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  /* ---------- Rappels ---------- */
  useEffect(() => { if (state && today && notif === "granted") sendDueReminders(state, today); }, [state, today, notif]);

  /* ---------- Actions ---------- */
  const dispatch = useCallback((...actions: BudgetAction[]) => {
    if (!actions.length) return;
    setState((s) => (s ? applyActions(s, actions) : s));
  }, []);

  const toast = useCallback((text: string, tone: "bravo" | "info" = "info") => setToastMsg({ text, tone, id: Date.now() }), []);
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3400);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const quickSubmit = useCallback(async (text: string): Promise<AgentResult> => {
    if (!state) return { source: "local", actions: [], reply: [] };
    const res = await runAgent(text, state, today, { endpoint: demo ? null : agentEndpoint(), accessToken: session?.access_token });
    if (res.actions.length) {
      undoState.current = state;
      setState((s) => (s ? applyActions(s, res.actions) : s));
    }
    return res;
  }, [state, today, demo, session]);

  const report = useMemo(() => (state && month ? computeMonth(state, month, today) : null), [state, month, today]);

  // Un vrai écran s'affiche (menu, accueil, connexion, message) : le garde-fou de démarrage se retire
  const bootReady = mounted && authReady && (Boolean(supabase && !session) || Boolean(loadError) || (loaded && (!state || Boolean(report))));
  useEffect(() => { if (bootReady) markBootReady(); }, [bootReady]);

  /* ---------- Écrans de démarrage ---------- */
  if (!mounted || !authReady) return <Splash />;
  if (supabase && !session) return <AuthScreen supabase={supabase} />;
  if (loadError) return <Splash message={loadError} onRetry={() => setRepo(repo && (repo.kind === "local" ? new LocalRepository() : new SupabaseRepository(supabase!, userId!)))} />;
  if (!loaded) return <Splash />;
  if (!state) return <Onboarding today={today} onDone={(s) => { lastSynced.current = null; setState(s); }} />;
  if (!report) return <Splash />;

  const viewProps = { state, report, month, setMonth, today, dispatch, toast };
  const isAnonymous = Boolean(session?.user.is_anonymous);
  const navActive = route.view === "reste" && routeTab(route) === "calendrier" ? "calendrier"
    : route.view === "epargne" ? "projets" : route.view === "bilan" ? "bilan" : "accueil";

  return (
    <div className="mx-auto min-h-dvh max-w-[480px] bg-menthe">
      <header className="safe-top sticky top-0 z-30 bg-menthe/90 backdrop-blur">
        <div className="flex h-14 items-center gap-2.5 px-4">
          <Logo />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[15px] font-extrabold text-foret">Petit Futé Budget</p>
            <p className="text-[11px] font-medium text-doux">Ton assistant budget & achats</p>
          </div>
          <SaveChip status={saveStatus} demo={demo} />
        </div>
      </header>

      <main className="px-4 pb-32 pt-1">
        {route.view === "menu" && (
          <MainMenu {...viewProps} open={open} footer={!demo ? <InstallBanner onOpen={() => setInstallOpen(true)} /> : undefined} />
        )}
        {isUniverse(route.view) && (
          <UniversePage key={route.view} {...viewProps} universe={route.view} tab={routeTab(route)} onTab={setTab} onBack={goMenu} open={open} />
        )}
        {(route.view === "depart" || route.view === "objectifs") && (
          <CahierPage theme={route.view === "depart" ? PAGE_THEME.depart : PAGE_THEME.objectifs} onBack={goMenu}>
            {route.view === "depart" ? <DepartPage {...viewProps} open={open} /> : <ObjectifsPage {...viewProps} />}
          </CahierPage>
        )}
        {route.view === "bilan" && (
          <ReviewView {...viewProps} initialTab={routeTab(route)} onTabChange={setTab} account={{
            mode: supabase ? "supabase" : "local",
            demo,
            onOpenInstall: () => setInstallOpen(true),
            email: session?.user.email ?? null,
            isAnonymous,
            onSignOut: supabase ? () => supabase.auth.signOut() : undefined,
            onLinkEmail: supabase && isAnonymous ? async (email, password) => {
              const { error } = await supabase.auth.updateUser({ email, password });
              return error ? `Oups : ${error.message}` : "Vérifie ta boîte mail pour confirmer ton adresse. Ton budget est conservé.";
            } : undefined,
            onDeleteAccount: supabase ? async () => { await supabase.rpc("delete_my_account"); await supabase.auth.signOut(); } : undefined,
            onLoadExample: () => { setState(createExampleState(today)); toast("Budget d'exemple chargé."); },
            onReset: async () => { await repo?.reset(); lastSynced.current = null; setState(null); },
            onExport: () => {
              if (demo) {
                navigator.clipboard?.writeText(JSON.stringify(state, null, 2)).then(() => toast("Budget copié dans le presse-papiers."), () => toast("Copie impossible ici."));
                return;
              }
              const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `petit-fute-budget-${today}.json`;
              a.click();
              URL.revokeObjectURL(a.href);
            },
            notifications: notif,
            onEnableNotifications: async () => setNotif(await requestNotifications()),
          }} />
        )}
      </main>

      {toastMsg && (
        <div key={toastMsg.id} role="status" className={cx("pop fixed inset-x-4 bottom-24 z-40 mx-auto max-w-[440px] rounded-2xl px-4 py-3 text-[14px] font-semibold shadow-lg",
          toastMsg.tone === "bravo" ? "bg-corail text-white" : "bg-foret text-white")}>
          {toastMsg.text}
        </div>
      )}

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t border-ligne bg-white/95 backdrop-blur" aria-label="Navigation principale">
        <div className="grid h-16 grid-cols-5 items-center">
          <NavItem icon="home" label="Accueil" color={THEMES.creme} active={navActive === "accueil"} onClick={goMenu} />
          <NavItem icon="calendar" label="Calendrier" color={THEMES.reste} active={navActive === "calendrier"} onClick={() => open({ view: "reste", tab: "calendrier" })} />
          <div className="flex justify-center">
            <button onClick={() => setQuickOpen(true)} aria-label="Saisie rapide IA"
              className="-mt-7 grid h-16 w-16 place-items-center rounded-full text-white shadow-[0_8px_22px_rgba(122,90,200,0.38)] ring-4 ring-white transition active:scale-95"
              style={{ background: `linear-gradient(135deg, ${THEMES.rose.strong}, ${THEMES.lavande.strong} 50%, ${THEMES.turquoise.strong})` }}>
              <Icon name="plus" className="h-8 w-8" strokeWidth={2.4} />
            </button>
          </div>
          <NavItem icon="target" label="Projets & Défis" color={THEMES.epargne} active={navActive === "projets"} onClick={() => open({ view: "epargne" })} />
          <NavItem icon="chart" label="Bilan & Règles IA" color={THEMES.pervenche} active={navActive === "bilan"} onClick={() => open({ view: "bilan" })} />
        </div>
      </nav>

      <Sheet open={installOpen} onClose={() => setInstallOpen(false)} title="Installer l'app">
        <InstallGuide printLink={!demo} />
      </Sheet>

      <QuickEntrySheet dictation={!demo} open={quickOpen} onClose={() => setQuickOpen(false)} onSubmit={quickSubmit}
        onUndo={() => { if (undoState.current) { setState(undoState.current); undoState.current = null; toast("Saisie annulée."); } }} />
    </div>
  );
}

/* ================================================================== */

/** Pages du cahier hors des 6 cartes (point de départ, objectifs) : leur couleur + retour au menu */
function CahierPage({ theme, onBack, children }: { theme: keyof typeof THEMES; onBack: () => void; children: ReactNode }) {
  usePageTheme(theme);
  return (
    <div className="space-y-3">
      <button onClick={onBack} className="inline-flex h-9 items-center gap-1 rounded-full border border-ligne bg-white pl-2 pr-3.5 text-[13px] font-bold text-sauge-fonce active:scale-95">
        <Icon name="left" className="h-4 w-4" strokeWidth={2.4} /> Menu
      </button>
      {children}
    </div>
  );
}

function NavItem({ icon, label, active, onClick, color }: { icon: string; label: string; active: boolean; onClick: () => void; color: Theme }) {
  return (
    <button onClick={onClick} aria-current={active ? "page" : undefined}
      className={cx("flex h-full flex-col items-center justify-center gap-0.5 px-0.5", active ? "font-bold" : "text-doux")}
      style={active ? { color: color.strong } : undefined}>
      <span className="grid h-8 w-12 place-items-center rounded-full transition" style={{ background: active ? color.panel : "transparent" }}>
        <Icon name={icon} className="h-[22px] w-[22px]" strokeWidth={active ? 2.3 : 1.8} />
      </span>
      <span className={cx("text-center text-[10px] leading-[1.1]", active ? "font-bold" : "font-medium")}>{label}</span>
      {!active && <i className="mt-0.5 h-1 w-1 rounded-full" style={{ background: color.accent }} />}
    </button>
  );
}

function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" className="shrink-0">
      {/* Le logo prend la couleur de la page ouverte */}
      <rect width="512" height="512" rx="112" style={{ fill: "var(--color-sauge)" }} />
      <circle cx="256" cy="300" r="132" fill="#FFFFFF" />
      <circle cx="256" cy="300" r="104" fill="none" strokeWidth="14" style={{ stroke: "var(--color-eau)" }} />
      <text x="256" y="345" fontFamily="Arial, sans-serif" fontSize="128" fontWeight="700" textAnchor="middle" style={{ fill: "var(--color-sauge-fonce)" }}>€</text>
      <path d="M256 170 C 256 130, 256 110, 256 92" stroke="#FFFFFF" strokeWidth="16" strokeLinecap="round" fill="none" />
      <path d="M256 128 C 222 126, 196 104, 190 72 C 226 72, 252 94, 256 128 Z" style={{ fill: "var(--color-eau)" }} />
      <path d="M256 112 C 288 110, 316 88, 322 58 C 286 58, 260 80, 256 112 Z" fill="#E07A5F" />
    </svg>
  );
}

function SaveChip({ status, demo }: { status: SaveStatus; demo: boolean }) {
  const map = {
    idle: ["", ""],
    saving: ["Sauvegarde…", "bg-white text-doux"],
    saved: ["Sauvegardé ✓", "bg-sauge/10 text-sauge-fonce"],
    error: ["Hors-ligne · réessai auto", "bg-corail/15 text-[#8f3a24]"],
    local: [demo ? "Démo · sur cet appareil" : "Sur cet appareil", "bg-ardoise/10 text-[#3149b0]"],
  } as const;
  const [label, cls] = map[status];
  if (!label) return null;
  return <span className={cx("rounded-full px-2.5 py-1 text-[11px] font-bold", cls)}>{label}</span>;
}

function Splash({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  usePageTheme("creme");
  return (
    <div className="grid min-h-dvh place-items-center bg-menthe px-8 text-center">
      <div>
        <div className="mx-auto w-fit animate-pulse"><Logo size={72} /></div>
        <p className="mt-4 text-[17px] font-extrabold text-foret">Petit Futé Budget</p>
        <p className="mt-1 text-[13px] text-doux">{message ?? "Un budget n'est pas une prison, c'est une carte pour aller où tu veux."}</p>
        {onRetry && <Button className="mt-4" onClick={onRetry}>Réessayer</Button>}
      </div>
    </div>
  );
}

/* ---------------- Connexion publique ---------------- */
function AuthScreen({ supabase }: { supabase: SupabaseClient }) {
  usePageTheme("lavande");
  const [mode, setMode] = useState<"choice" | "signin" | "signup">("choice");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const tryNow = async () => {
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInAnonymously();
    if (error) setMsg(`Le test immédiat n'est pas activé sur ce serveur (${error.message}). Crée un compte avec ton e-mail.`);
    setBusy(false);
  };
  const submit = async () => {
    setBusy(true); setMsg(null);
    const res = mode === "signup"
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + withBase("/") } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (res.error) setMsg(res.error.message === "Invalid login credentials" ? "E-mail ou mot de passe incorrect." : res.error.message);
    else if (mode === "signup" && !res.data.session) setMsg("Presque fini : clique sur le lien reçu par e-mail pour activer ton compte.");
    setBusy(false);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-between bg-menthe px-6 pb-10 pt-16">
      <div>
        <Logo size={64} />
        <h1 className="mt-6 text-[30px] font-extrabold leading-[1.1] text-foret">Petit Futé Budget</h1>
        <p className="mt-1 text-[15px] font-semibold text-sauge">Ton assistant budget & achats</p>
        <p className="mt-5 text-[15px] leading-relaxed text-doux">Pas de jugement : juste une photo de ta situation aujourd&apos;hui. Entre ton salaire, et tout le reste se calcule tout seul.</p>
        <ul className="mt-5 space-y-2 text-[14px] text-foret">
          {["Fixes, crédits et dépenses annuelles déduits automatiquement", "Saisie en une phrase, par la voix ou au clavier", "Pause de 7 jours avant chaque achat impulsif", "Projets, voyage, coussin de sécurité et défi des 100 cases"].map((t) => (
            <li key={t} className="flex gap-2"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sauge text-white"><Icon name="check" className="h-3 w-3" strokeWidth={3} /></span>{t}</li>
          ))}
        </ul>
      </div>

      <div className="mt-8 space-y-3">
        {mode === "choice" ? (
          <>
            <Button className="w-full" onClick={tryNow} disabled={busy}>Tester tout de suite</Button>
            <Button variant="soft" className="w-full" onClick={() => setMode("signup")}>Créer mon compte</Button>
            <button className="w-full text-[14px] font-semibold text-sauge-fonce" onClick={() => setMode("signin")}>J&apos;ai déjà un compte</button>
          </>
        ) : (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <input className={inputCls} type="email" required autoComplete="email" placeholder="ton@email.fr" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail" />
            <input className={inputCls} type="password" required minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Mot de passe" />
            <Button type="submit" className="w-full" disabled={busy}>{mode === "signup" ? "Créer mon compte" : "Me connecter"}</Button>
            <button type="button" className="w-full text-[14px] font-semibold text-doux" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>{mode === "signup" ? "J'ai déjà un compte" : "Créer un compte"}</button>
            <button type="button" className="w-full text-[13px] text-doux" onClick={() => setMode("choice")}>← Retour</button>
          </form>
        )}
        {msg && <p className="rounded-xl bg-white px-3 py-2 text-[13px] text-foret">{msg}</p>}
        <a href={withBase("/installer/")} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-ligne bg-white text-[14px] font-semibold text-sauge-fonce">
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.4} /> Installer l&apos;app sur mon téléphone
        </a>
        <p className="text-center text-[11px] text-doux">Tes données sont privées et isolées (Row Level Security).</p>
      </div>
    </div>
  );
}

/* ---------------- Photo de départ ---------------- */
function Onboarding({ today, onDone }: { today: string; onDone: (s: BudgetState) => void }) {
  usePageTheme("lavande");
  const [salary, setSalary] = useState("");
  const [payDay, setPayDay] = useState("1");
  const [goal, setGoal] = useState("");
  const [why, setWhy] = useState("");

  const start = () => {
    let s = createEmptyState();
    const month = monthOf(today);
    const actions: BudgetAction[] = [{ type: "patch_profile", patch: { payDay: Math.min(31, Math.max(1, Number(payDay) || 1)), annualGoal: goal.trim(), annualGoalWhy: why.trim(), onboarded: true, startMonth: month } }];
    const c = parseEurosInput(salary);
    if (c) actions.push({ type: "record_income", month, label: "Salaire", amount: c });
    s = applyActions(s, actions);
    onDone(s);
  };

  return (
    <div className="mx-auto min-h-dvh max-w-[480px] bg-menthe px-6 pb-10 pt-12">
      <Logo size={52} />
      <h1 className="mt-5 text-[26px] font-bold leading-tight text-foret">Mon point de départ</h1>
      <p className="mt-1 text-[14px] text-doux">Pas de jugement : juste une photo de ta situation aujourd&apos;hui. Tu pourras tout compléter ensuite, ou le dire en une phrase avec le bouton +.</p>
      <div className="mt-6 space-y-3 rounded-2xl border border-ligne bg-white p-4">
        <div className="grid grid-cols-[1fr_6.5rem] gap-2">
          <Field label="Revenus de ce mois (salaire net)"><input className={inputCls} inputMode="decimal" placeholder="2 600" value={salary} onChange={(e) => setSalary(e.target.value)} /></Field>
          <Field label="Jour de paie"><input className={inputCls} inputMode="numeric" value={payDay} onChange={(e) => setPayDay(e.target.value)} /></Field>
        </div>
        <Field label="Mon objectif financier de l'année"><input className={inputCls} placeholder="Ex. 3 mois de coussin de sécurité" value={goal} onChange={(e) => setGoal(e.target.value)} /></Field>
        <Field label="Pourquoi c'est important pour moi"><textarea className={cx(inputCls, "h-20 py-2")} placeholder="Ex. Dormir tranquille" value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
        <Button className="w-full" onClick={start}>Créer mon budget</Button>
      </div>
      <div className="mt-4 rounded-2xl bg-white/70 p-4 text-center">
        <p className="text-[13px] text-doux">Tu préfères d&apos;abord voir à quoi ça ressemble ?</p>
        <Button variant="soft" className="mt-2 w-full" onClick={() => onDone(createExampleState(today))}>Explorer avec un budget d&apos;exemple</Button>
      </div>
    </div>
  );
}
