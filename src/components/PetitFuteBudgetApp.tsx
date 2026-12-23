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
import { claimAdminKey, clearAdminKey, clearPendingCode, getMyAccess, normalizeAdminKey, normalizeCode, pendingAdminKey, pendingCode, redeemCode, rememberAdminKey, rememberPendingCode, supabaseGeranteApi, type MyAccess } from "@/lib/access";
import { activateCode, cachedLicence, claimManagerKey, fetchLicence, hadBudgetBefore, LICENCE_URL, licenceGeranteApi, saveLicence, type Licence } from "@/lib/licence";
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
  /* Codes d'accès uniques (comptes en ligne uniquement) */
  const [access, setAccess] = useState<MyAccess | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessNonce, setAccessNonce] = useState(0);
  const [recovery, setRecovery] = useState(false);
  const toastRef = useRef<((text: string, tone?: "bravo" | "info") => void) | null>(null);
  /* QR codes uniques par téléphone (sans compte) : actif dès que le serveur de codes est configuré */
  const licenceMode = Boolean(LICENCE_URL) && !supabase && !demo;
  const [licence, setLicence] = useState<Licence | null>(null);
  const [licenceChecked, setLicenceChecked] = useState(false);
  const [licenceMsg, setLicenceMsg] = useState<string | null>(null);
  const [licenceBusy, setLicenceBusy] = useState(false);
  const [licenceNonce, setLicenceNonce] = useState(0);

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
    // QR code personnel : ?code=PFB-XXXX-XXXX → gardé jusqu'à son activation sur le compte
    const scanned = normalizeCode(q.get("code"));
    if (scanned) rememberPendingCode(scanned);
    // Lien « clé gérante » (donné une fois à la gérante) → espace gérante ouvert à sa connexion
    const adminKey = normalizeAdminKey(q.get("gerante"));
    if (adminKey) rememberAdminKey(adminKey);
    ["view", "action", "reparation", "code", "gerante"].forEach((k) => clean.delete(k));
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
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => { setSession(s); if (e === "PASSWORD_RECOVERY") setRecovery(true); });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const userId = session?.user.id ?? null;

  /* ---------- Accès : code unique activé (ou gérante) ---------- */
  useEffect(() => {
    if (!supabase || !userId) { setAccess(null); setAccessError(null); return; }
    let alive = true;
    (async () => {
      try {
        let a = await getMyAccess(supabase);
        const ak = pendingAdminKey();
        if (ak && !a.isAdmin) {
          const r = await claimAdminKey(supabase, ak);
          clearAdminKey();
          if (r.ok) { a = await getMyAccess(supabase); toastRef.current?.("Espace gérante activé : tu peux créer les QR codes uniques.", "bravo"); }
          else setAccessError(r.message);
        } else if (ak) clearAdminKey();
        const pc = pendingCode();
        if (!a.hasAccess && pc) {
          const r = await redeemCode(supabase, pc);
          clearPendingCode();
          if (r.ok) { a = await getMyAccess(supabase); toastRef.current?.(`Accès activé avec le code ${r.code}. Bienvenue !`, "bravo"); }
          else setAccessError(r.message);
        } else if (pc && a.hasAccess) clearPendingCode();
        if (alive) setAccess(a);
      } catch (e) {
        if (alive) setAccessError(`Impossible de vérifier ton accès (${(e as Error).message}).`);
      }
    })();
    return () => { alive = false; };
  }, [supabase, userId, accessNonce]);

  /* ---------- QR codes uniques par téléphone ---------- */
  useEffect(() => {
    if (!mounted || !licenceMode) return;
    let alive = true;
    let current = cachedLicence();
    // Téléphone qui utilisait déjà l'app avant les QR codes : il garde son accès
    if (!current && hadBudgetBefore()) {
      current = { acces: true, gerante: false, code: null, statut: null, source: "ancien", verifie: "" };
      saveLicence(current);
    }
    setLicence(current);
    setLicenceChecked(true);
    (async () => {
      const ak = pendingAdminKey();
      const pc = pendingCode();
      if (ak || (pc && !current?.acces)) setLicenceBusy(true);
      if (ak) {
        const r = await claimManagerKey(ak);
        clearAdminKey();
        if (r.ok) toastRef.current?.("Espace gérante activé : tu peux créer les QR codes uniques.", "bravo");
        else setLicenceMsg(r.message);
      }
      if (pc) {
        clearPendingCode();
        if (current?.acces) {
          toastRef.current?.(`Ce téléphone a déjà accès : le code ${pc} n'a pas été utilisé, garde-le pour la personne.`);
        } else {
          const r = await activateCode(pc);
          if (r.ok) toastRef.current?.(`Accès activé avec le code ${pc}. Bienvenue !`, "bravo");
          else setLicenceMsg(r.message);
        }
      }
      try {
        const fresh = await fetchLicence(current);
        if (!alive) return;
        saveLicence(fresh);
        setLicence(fresh);
        if (!fresh.acces && fresh.statut === "revoked") setLicenceMsg("Ton code d'accès a été désactivé. Contacte Justine pour le réactiver.");
      } catch { /* hors ligne : on garde le dernier état connu */ }
      if (alive) setLicenceBusy(false);
    })();
    return () => { alive = false; };
  }, [mounted, licenceMode, licenceNonce]);

  const isAdmin = Boolean(access?.isAdmin || licence?.gerante);
  const geranteApi = useMemo(() => (supabase ? supabaseGeranteApi(supabase) : licenceMode ? { mode: "telephone" as const, ...licenceGeranteApi } : null), [supabase, licenceMode]);
  const claimKey = useCallback(async (key: string): Promise<string | null> => {
    const k = normalizeAdminKey(key);
    if (!k) return "La clé ressemble à GERANTE-XXXX-XXXX-XXXX-XXXX.";
    const r = await claimManagerKey(k);
    if (!r.ok) return r.message;
    toastRef.current?.("Espace gérante activé : tu peux créer les QR codes uniques.", "bravo");
    setLicenceNonce((n) => n + 1);
    return null;
  }, []);

  const hasAccess = Boolean(access?.hasAccess);
  useEffect(() => {
    if (!supabase) return;
    setLoaded(false); setState(null); lastSynced.current = null;
    setRepo(userId && hasAccess ? new SupabaseRepository(supabase, userId) : null);
  }, [supabase, userId, hasAccess]);

  /* ---------- Chargement ---------- */
  useEffect(() => {
    if (!repo || !today) return;
    let cancelled = false;
    setLoadError(null);
    repo.load().then(async (s) => {
      if (cancelled) return;
      // Première connexion à un compte vide : on y transfère le budget déjà saisi sur ce téléphone
      if (!s && repo.kind === "supabase") {
        const local = await new LocalRepository().load().catch(() => null);
        if (cancelled) return;
        if (local) {
          setState(local);
          lastSynced.current = null; // la sauvegarde automatique l'envoie dans le compte
          setSaveStatus("saving");
          setLoaded(true);
          toastRef.current?.("Ton budget de ce téléphone a été transféré dans ton compte.", "bravo");
          return;
        }
      }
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
  toastRef.current = toast;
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
  const bootReady = mounted && authReady && (Boolean(supabase && !session) || recovery || Boolean(loadError) || Boolean(accessError)
    || Boolean(access && !access.hasAccess) || (licenceMode && licenceChecked && !licence?.acces) || (loaded && (!state || Boolean(report))));
  useEffect(() => { if (bootReady) markBootReady(); }, [bootReady]);

  /* ---------- Écrans de démarrage ---------- */
  if (!mounted || !authReady) return <Splash />;
  if (supabase && recovery && session) return <NewPasswordScreen supabase={supabase} onDone={() => setRecovery(false)} />;
  if (supabase && !session) return <AuthScreen supabase={supabase} />;
  if (supabase && !access) {
    return accessError ? <Splash message={accessError} onRetry={() => { setAccessError(null); setAccessNonce((n) => n + 1); }} /> : <Splash />;
  }
  if (supabase && access && !access.hasAccess) {
    return <AccessGate supabase={supabase} email={session?.user.email ?? null}
      message={accessError ?? (access.codeStatus === "revoked" ? "Ton code d'accès a été désactivé. Contacte Justine pour le réactiver." : null)}
      onActivated={() => { setAccessError(null); setAccessNonce((n) => n + 1); }} onSignOut={() => supabase.auth.signOut()} />;
  }
  if (licenceMode && !licenceChecked) return <Splash />;
  if (licenceMode && !licence?.acces) {
    return <LicenceGate busy={licenceBusy} message={licenceMsg}
      onSubmit={async (value) => {
        const key = normalizeAdminKey(value);
        const code = key ? null : normalizeCode(value);
        if (!key && !code) return "Le code ressemble à PFB-XXXX-XXXX (8 lettres ou chiffres après PFB).";
        const r = key ? await claimManagerKey(key) : await activateCode(code!);
        if (!r.ok) return r.message;
        setLicenceMsg(null);
        try { const fresh = await fetchLicence(licence); saveLicence(fresh); setLicence(fresh); } catch { return "Activé, mais la connexion a coupé : rouvre l'app."; }
        toast(key ? "Espace gérante activé." : "Accès activé. Bienvenue !", "bravo");
        return null;
      }} />;
  }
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
          <MainMenu {...viewProps} open={open} isAdmin={isAdmin} footer={!demo ? <InstallBanner onOpen={() => setInstallOpen(true)} /> : undefined} />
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
          <ReviewView {...viewProps} initialTab={routeTab(route)} onTabChange={setTab}
            gerante={{ api: geranteApi, isAdmin, onClaimKey: licenceMode ? claimKey : undefined }} account={{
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
            // Gérante : toujours ; en mode local (comptes pas encore branchés) : pour présenter l'espace
            onOpenGerante: isAdmin || licenceMode ? () => open({ view: "bilan", tab: "gerante" }) : undefined,
            geranteActive: isAdmin,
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
/** Compte d'essai anonyme : désactivé, car l'accès se fait avec un code unique rattaché à un e-mail */
const SHOW_TRY_NOW = false;

/** Écran « Active ton accès » : compte connecté mais sans code activé */
function AccessGate({ supabase, email, message, onActivated, onSignOut }: { supabase: SupabaseClient; email: string | null; message: string | null; onActivated: () => void; onSignOut: () => void }) {
  usePageTheme("lavande");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(message);
  const submit = async () => {
    const key = normalizeAdminKey(code);
    const c = key ? null : normalizeCode(code);
    if (!key && !c) { setMsg("Le code ressemble à PFB-XXXX-XXXX (8 lettres ou chiffres après PFB)."); return; }
    setBusy(true); setMsg(null);
    const r = key ? await claimAdminKey(supabase, key) : await redeemCode(supabase, c!);
    setBusy(false);
    if (r.ok) onActivated(); else setMsg(r.message);
  };
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center bg-menthe px-6 py-10">
      <Logo size={56} />
      <h1 className="titre mt-5 text-[26px] font-semibold leading-tight text-foret">Active ton accès</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-doux">Scanne le QR code personnel que tu as reçu avec l&apos;appareil photo du téléphone, ou tape ton code ci-dessous.</p>
      <form className="mt-6 space-y-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input className={cx(inputCls, "num h-14 text-center text-[20px] font-bold uppercase tracking-[0.08em]")} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="PFB-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={32} aria-label="Code d'accès" />
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Vérification…" : "Activer mon accès"}</Button>
      </form>
      {msg && <p className="mt-3 rounded-xl bg-white px-3 py-2 text-[13px] leading-snug text-foret" role="alert">{msg}</p>}
      <p className="mt-6 text-[12px] text-doux">Chaque code ne s&apos;active qu&apos;une seule fois, sur un seul compte. Pas de code ? Demande-le à Justine. Gérante : tape ici ta clé gérante.</p>
      <button onClick={onSignOut} className="mt-4 text-left text-[13px] font-semibold text-sauge-fonce">Connecté avec {email ?? "ce compte"} · changer de compte</button>
    </div>
  );
}

/** Écran « Active ton accès » : QR codes par téléphone, sans compte */
function LicenceGate({ busy, message, onSubmit }: { busy: boolean; message: string | null; onSubmit: (value: string) => Promise<string | null> }) {
  usePageTheme("lavande");
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<string | null>(message);
  useEffect(() => setMsg(message), [message]);
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center bg-menthe px-6 py-10">
      <Logo size={56} />
      <h1 className="titre mt-5 text-[26px] font-semibold leading-tight text-foret">Bienvenue dans Petit Futé Budget</h1>
      {busy ? (
        <p className="mt-3 rounded-xl bg-white px-3 py-3 text-[15px] font-semibold text-sauge-fonce">Activation de ton code en cours…</p>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-doux">Pour ouvrir l&apos;app, scanne le <b>QR code personnel</b> que tu as reçu avec l&apos;appareil photo du téléphone, ou tape ton code ci-dessous.</p>
          <form className="mt-6 space-y-2" onSubmit={async (e) => { e.preventDefault(); setSending(true); setMsg(await onSubmit(value)); setSending(false); }}>
            <input className={cx(inputCls, "num h-14 text-center text-[20px] font-bold uppercase tracking-[0.08em]")} value={value} onChange={(e) => setValue(e.target.value.toUpperCase())}
              placeholder="PFB-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={32} aria-label="Code d'accès" />
            <Button type="submit" className="w-full" disabled={sending || value.trim().length < 8}>{sending ? "Vérification…" : "Activer mon accès"}</Button>
          </form>
        </>
      )}
      {msg && !busy && <p className="mt-3 rounded-xl bg-white px-3 py-2 text-[13px] leading-snug text-foret" role="alert">{msg}</p>}
      <p className="mt-6 text-[12px] leading-relaxed text-doux">Chaque code ne s&apos;active qu&apos;une seule fois, sur un seul téléphone. Pas de code ? Demande-le à Justine. Gérante : tape ici ta clé gérante.</p>
    </div>
  );
}

/** Lien « mot de passe oublié » ouvert : choisir un nouveau mot de passe */
function NewPasswordScreen({ supabase, onDone }: { supabase: SupabaseClient; onDone: () => void }) {
  usePageTheme("lavande");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center bg-menthe px-6 py-10">
      <Logo size={56} />
      <h1 className="titre mt-5 text-[26px] font-semibold text-foret">Nouveau mot de passe</h1>
      <form className="mt-5 space-y-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        const { error } = await supabase.auth.updateUser({ password });
        setBusy(false);
        if (error) setMsg(error.message); else onDone();
      }}>
        <input className={inputCls} type="password" required minLength={8} autoComplete="new-password" placeholder="Nouveau mot de passe (8 caractères min.)" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Nouveau mot de passe" />
        <Button type="submit" className="w-full" disabled={busy}>Enregistrer</Button>
      </form>
      {msg && <p className="mt-3 rounded-xl bg-white px-3 py-2 text-[13px] text-foret">{msg}</p>}
    </div>
  );
}
function AuthScreen({ supabase }: { supabase: SupabaseClient }) {
  usePageTheme("lavande");
  const code = pendingCode();
  const adminKey = pendingAdminKey();
  const [mode, setMode] = useState<"choice" | "signin" | "signup" | "reset">(code ? "signup" : adminKey ? "signin" : "choice");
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
    if (mode === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + withBase("/") });
      setMsg(error ? error.message : "Si un compte existe avec cet e-mail, tu vas recevoir un lien pour choisir un nouveau mot de passe.");
      setBusy(false);
      return;
    }
    const res = mode === "signup"
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + withBase("/") } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (res.error) setMsg(res.error.message === "Invalid login credentials" ? "E-mail ou mot de passe incorrect." : res.error.message);
    else if (mode === "signup" && !res.data.session) setMsg(`Presque fini : clique sur le lien reçu par e-mail pour confirmer ton compte${code ? ", puis reconnecte-toi : ton code sera activé automatiquement" : ""}.`);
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
        {adminKey && !code && (
          <div className="rounded-2xl border-2 border-sauge bg-white px-4 py-3">
            <p className="etiquette">Clé gérante reçue ✓</p>
            <p className="mt-1 text-[13px] text-doux">Connecte-toi (ou crée ton compte) : ton espace gérante s&apos;ouvrira pour créer les QR codes uniques. Ton budget de ce téléphone est conservé.</p>
          </div>
        )}
        {code && (
          <div className="rounded-2xl border-2 border-sauge bg-white px-4 py-3">
            <p className="etiquette">Ton code d&apos;accès personnel</p>
            <p className="num mt-0.5 text-[20px] font-bold tracking-[0.06em] text-foret">{code} ✓</p>
            <p className="mt-1 text-[13px] text-doux">Crée ton compte (ou connecte-toi) : le code s&apos;active sur ton compte, une seule fois.</p>
          </div>
        )}
        {mode === "choice" ? (
          <>
            <Button className="w-full" onClick={() => setMode("signup")}>Créer mon compte</Button>
            <Button variant="soft" className="w-full" onClick={() => setMode("signin")}>J&apos;ai déjà un compte</Button>
            {SHOW_TRY_NOW && <button className="w-full text-[14px] font-semibold text-sauge-fonce" onClick={tryNow} disabled={busy}>Tester tout de suite</button>}
          </>
        ) : mode === "reset" ? (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <p className="text-[14px] text-foret">Mot de passe oublié ? Entre ton e-mail, on t&apos;envoie un lien.</p>
            <input className={inputCls} type="email" required autoComplete="email" placeholder="ton@email.fr" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail" />
            <Button type="submit" className="w-full" disabled={busy}>Recevoir le lien</Button>
            <button type="button" className="w-full text-[13px] text-doux" onClick={() => setMode("signin")}>← Retour</button>
          </form>
        ) : (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <input className={inputCls} type="email" required autoComplete="email" placeholder="ton@email.fr" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail" />
            <input className={inputCls} type="password" required minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Mot de passe" />
            <Button type="submit" className="w-full" disabled={busy}>{mode === "signup" ? "Créer mon compte" : "Me connecter"}</Button>
            <button type="button" className="w-full text-[14px] font-semibold text-doux" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>{mode === "signup" ? "J'ai déjà un compte" : "Créer un compte"}</button>
            {mode === "signin" && <button type="button" className="w-full text-[13px] font-semibold text-sauge-fonce" onClick={() => setMode("reset")}>Mot de passe oublié ?</button>}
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
