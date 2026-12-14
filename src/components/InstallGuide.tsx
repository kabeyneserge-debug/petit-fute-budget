"use client";
/**
 * Guide d'installation détaillé : QR code (adresse réelle de l'app), étapes
 * illustrées iPhone / Android, bouton d'installation native quand le navigateur
 * le permet, version imprimable (affiche A4).
 */
import { useEffect, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { appUrl, useInstall, type Platform } from "@/lib/install";
import { withBase } from "@/lib/base-path";
import { Button, cx, Icon } from "./ui";

/* ------------------------------------------------------------------ */
/* QR code                                                              */
/* ------------------------------------------------------------------ */
export function QrCode({ value, size = 220, className }: { value: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", errorCorrectionLevel: "H", margin: 1, color: { dark: "#1F3A30", light: "#FFFFFF" } })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(""));
    return () => { alive = false; };
  }, [value]);
  return (
    <div className={cx("relative rounded-2xl bg-white p-2", className)} style={{ width: size, height: size }} role="img" aria-label={`QR code vers ${value}`}>
      {svg ? <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="h-full w-full animate-pulse rounded-xl bg-menthe" />}
      {svg && (
        <div className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xl bg-white p-1" style={{ width: size * 0.24, height: size * 0.24 }}>
          <AppIcon className="h-full w-full" />
        </div>
      )}
    </div>
  );
}

export function AppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#3B8C6E" />
      <circle cx="256" cy="300" r="132" fill="#EEF7F2" />
      <circle cx="256" cy="300" r="104" fill="none" stroke="#7AB89E" strokeWidth="14" />
      <text x="256" y="345" fontFamily="Arial, sans-serif" fontSize="128" fontWeight="700" fill="#2D6E56" textAnchor="middle">€</text>
      <path d="M256 170 C 256 130, 256 110, 256 92" stroke="#EEF7F2" strokeWidth="16" strokeLinecap="round" fill="none" />
      <path d="M256 128 C 222 126, 196 104, 190 72 C 226 72, 252 94, 256 128 Z" fill="#7AB89E" />
      <path d="M256 112 C 288 110, 316 88, 322 58 C 286 58, 260 80, 256 112 Z" fill="#E07A5F" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Petites maquettes des boutons du téléphone                           */
/* ------------------------------------------------------------------ */
const ShareGlyph = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#0A84FF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>
);
const AddSquareGlyph = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></svg>
);
const InstallGlyph = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M12 7v7M9 11l3 3 3-3" /></svg>
);

function Mock({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return <div className={cx("mt-2 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold shadow-sm", dark ? "border-transparent bg-[#1c1c1e] text-white" : "border-ligne bg-white text-foret")}>{children}</div>;
}

function Toggle() {
  return <span className="relative inline-block h-5 w-9 rounded-full bg-[#34C759]"><span className="absolute right-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow" /></span>;
}

interface Step { title: string; text: ReactNode; mock?: ReactNode }

const IOS_STEPS: Step[] = [
  { title: "Ouvre le lien dans Safari", text: <>Vise le QR code avec l&apos;<b>appareil photo</b>, puis touche la bannière qui apparaît. Si une autre app s&apos;ouvre, copie le lien et colle-le dans <b>Safari</b>.</> },
  { title: "Touche le bouton Partager", text: <>En bas de l&apos;écran (en haut sur iPad), touche <b>Partager</b>. Sur iOS 26, touche d&apos;abord les <b>trois points « ••• »</b> à côté de la barre d&apos;adresse, puis <b>Partager</b>.</>,
    mock: <span className="flex flex-wrap gap-2"><Mock><span className="tracking-[2px]">•••</span></Mock><Mock><ShareGlyph /> Partager</Mock></span> },
  { title: "Choisis « Sur l'écran d'accueil »", text: <>Fais défiler la liste vers le bas et touche <b>Sur l&apos;écran d&apos;accueil</b>. Absent ? Touche <b>Modifier les actions</b> tout en bas pour l&apos;ajouter.</>,
    mock: <Mock>Sur l&apos;écran d&apos;accueil <AddSquareGlyph /></Mock> },
  { title: "Garde l'option app web, puis Ajouter", text: <>Laisse activée l&apos;option qui ouvre le site <b>comme une app web</b> (iOS 26), garde le nom « Petit Futé » et touche <b>Ajouter</b> en haut à droite.</>,
    mock: <span className="flex flex-wrap items-center gap-2"><Mock>App web <Toggle /></Mock><Mock><span className="text-[#0A84FF]">Ajouter</span></Mock></span> },
  { title: "Ouvre l'app depuis ton écran d'accueil", text: <>L&apos;icône verte <b>Petit Futé</b> apparaît. Ouvre-la toujours depuis cette icône : plein écran, sans barre de Safari, comme une vraie app.</>,
    mock: <Mock><AppIcon className="h-7 w-7" /> Petit Futé</Mock> },
];

const ANDROID_STEPS: Step[] = [
  { title: "Ouvre le lien dans Chrome", text: <>Vise le QR code avec l&apos;<b>appareil photo</b> (ou Google Lens) et touche le lien. Il doit s&apos;ouvrir dans <b>Chrome</b>.</> },
  { title: "Touche « Installer »", text: <>Une bannière <b>Installer l&apos;application</b> s&apos;affiche souvent en bas de l&apos;écran : touche-la. Sinon, passe à l&apos;étape suivante.</>,
    mock: <Mock dark><InstallGlyphLight /> Installer l&apos;application</Mock> },
  { title: "Sinon, via le menu ⋮", text: <>Touche les <b>trois points ⋮</b> en haut à droite, puis <b>Installer l&apos;application</b> (ou <b>Ajouter à l&apos;écran d&apos;accueil</b> → <b>Installer</b>).</>,
    mock: <span className="flex flex-wrap gap-2"><Mock><span className="text-lg leading-none">⋮</span></Mock><Mock><InstallGlyph /> Installer l&apos;application</Mock></span> },
  { title: "Confirme « Installer »", text: <>Une fenêtre montre l&apos;icône et des captures de l&apos;app : touche <b>Installer</b>. L&apos;app s&apos;ajoute à ton écran d&apos;accueil et à la liste de tes applications.</>,
    mock: <Mock><span className="rounded-full bg-[#1a73e8] px-3 py-1 text-white">Installer</span></Mock> },
  { title: "Ouvre l'app depuis ton écran d'accueil", text: <>Touche l&apos;icône <b>Petit Futé</b>. Astuce : un <b>appui long</b> sur l&apos;icône ouvre les raccourcis « Saisie rapide », « Avant d&apos;acheter… » et « Calendrier ».</>,
    mock: <Mock><AppIcon className="h-7 w-7" /> Petit Futé</Mock> },
];

const DESKTOP_STEPS: Step[] = [
  { title: "Ouvre l'adresse dans Chrome ou Edge", text: <>Sur Windows, Mac ou Linux, ouvre l&apos;adresse de l&apos;app dans <b>Google Chrome</b> ou <b>Microsoft Edge</b>. Sur Mac, Safari fonctionne aussi (étape 4).</> },
  { title: "Clique sur l'icône Installer", text: <>À droite de la barre d&apos;adresse, clique sur la petite icône <b>Installer</b> (un écran avec une flèche), puis sur <b>Installer</b>.</>,
    mock: <span className="flex flex-wrap gap-2"><Mock><span className="text-doux">…/petit-fute-budget</span> <DesktopInstallGlyph /></Mock><Mock><span className="rounded-full bg-[#1a73e8] px-3 py-1 text-white">Installer</span></Mock></span> },
  { title: "Pas d'icône ? Passe par le menu", text: <><b>Chrome</b> : menu <b>⋮</b> → <b>Caster, enregistrer et partager</b> → <b>Installer…</b>. <b>Edge</b> : menu <b>…</b> → <b>Applications</b> → <b>Installer ce site en tant qu&apos;application</b>.</>,
    mock: <Mock><span className="text-lg leading-none">⋮</span> Caster, enregistrer et partager → Installer…</Mock> },
  { title: "Sur Mac avec Safari", text: <>Menu <b>Fichier</b> → <b>Ajouter au Dock</b> (macOS Sonoma ou plus récent), puis <b>Ajouter</b>.</>,
    mock: <Mock>Fichier → Ajouter au Dock</Mock> },
  { title: "Retrouve l'app comme les autres", text: <>Elle s&apos;ouvre dans sa propre fenêtre. Tu la retrouves dans le <b>menu Démarrer</b> (Windows), le <b>Dock</b> ou le <b>Launchpad</b> (Mac). Firefox ne sait pas installer d&apos;app : utilise Chrome ou Edge.</>,
    mock: <Mock><AppIcon className="h-7 w-7" /> Petit Futé Budget</Mock> },
];

function DesktopInstallGlyph() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 7v6M9.5 10.5 12 13l2.5-2.5" /></svg>;
}

function InstallGlyphLight() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M12 7v7M9 11l3 3 3-3" /></svg>;
}

function Steps({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol className="space-y-3" aria-label={label}>
      {steps.map((s, i) => (
        <li key={s.title} className="flex gap-3 break-inside-avoid">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-corail text-[15px] font-extrabold text-white">{i + 1}</span>
          <div className="min-w-0 pt-0.5">
            <p className="text-[15px] font-bold leading-snug text-foret">{s.title}</p>
            <p className="mt-0.5 text-[13.5px] leading-snug text-doux">{s.text}</p>
            {s.mock}
          </div>
        </li>
      ))}
    </ol>
  );
}

const SUMMARY: { key: Platform; label: string; line: ReactNode }[] = [
  { key: "ios", label: "iPhone / iPad", line: <>Ouvre dans <b>Safari</b> → <b>Partager</b> (ou « ••• » puis Partager) → <b>Sur l&apos;écran d&apos;accueil</b> → <b>Ajouter</b>.</> },
  { key: "android", label: "Téléphone Android", line: <>Ouvre dans <b>Chrome</b> → <b>Installer l&apos;application</b> (ou menu <b>⋮</b> → Installer l&apos;application) → <b>Installer</b>.</> },
  { key: "desktop", label: "Ordinateur", line: <>Ouvre dans <b>Chrome</b> ou <b>Edge</b> → icône <b>Installer</b> à droite de la barre d&apos;adresse → <b>Installer</b>. Mac + Safari : Fichier → Ajouter au Dock.</> },
];

function HowToSummary({ current }: { current: Platform }) {
  return (
    <div className="rounded-3xl border border-ligne bg-white p-4 break-inside-avoid">
      <p className="text-[17px] font-extrabold text-foret">Comment installer l&apos;app ?</p>
      <p className="text-[13px] text-doux">1. Scanne le QR code ci-dessous (ou ouvre l&apos;adresse). 2. Suis la ligne de ton appareil. Gratuit, sans App Store ni Play Store.</p>
      <ul className="mt-3 space-y-2.5">
        {SUMMARY.map((s) => (
          <li key={s.key} className={cx("flex gap-3 rounded-2xl px-3 py-2.5", s.key === current ? "bg-sauge/10 ring-1 ring-eau print:bg-menthe/60 print:ring-0" : "bg-menthe/60")}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-sauge">
              {s.key === "desktop" ? <DesktopInstallGlyph /> : <InstallGlyph />}
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-foret">{s.label}{s.key === current && <span className="ml-2 rounded-full bg-sauge px-2 py-0.5 text-[10px] font-bold text-white print:hidden">ton appareil</span>}</p>
              <p className="text-[13px] leading-snug text-doux">{s.line}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Guide complet                                                        */
/* ------------------------------------------------------------------ */
export default function InstallGuide({ variant = "sheet", printLink = true }: { variant?: "page" | "sheet"; printLink?: boolean }) {
  const install = useInstall();
  const [url, setUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState<Platform>("ios");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setUrl(appUrl());
    setTab(install.platform);
  }, [install.platform]);

  const target = url ? `${url}/installer/?source=qr` : null;
  const page = variant === "page";
  const onMobile = install.platform !== "desktop";

  const qrBlock = (
    <div className={cx("rounded-3xl border border-ligne bg-white p-4 text-center", page && "print:border-2 print:border-sauge")}>
      <p className="text-[13px] font-bold uppercase tracking-wide text-sauge">Scanne-moi avec ton téléphone</p>
      {target ? (
        <>
          <div className="mt-3 flex justify-center print:[zoom:1.45]"><QrCode value={target} size={page ? 260 : 200} /></div>
          <p className="num mt-2 break-all text-[13px] font-semibold text-foret">{url!.replace(/^https?:\/\//, "")}</p>
          <p className="mt-1 text-[12px] text-doux">Appareil photo de l&apos;iPhone ou d&apos;Android : vise le code, touche le lien.</p>
          <div className="mt-3 flex justify-center gap-2 print:hidden">
            <Button small variant="soft" onClick={() => { navigator.clipboard?.writeText(target).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {}); }}>
              {copied ? "Lien copié ✓" : "Copier le lien"}
            </Button>
            {!page && printLink && <a href={withBase("/installer/")} className="inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-semibold text-sauge-fonce hover:bg-menthe">Affiche à imprimer</a>}
          </div>
        </>
      ) : (
        <form className="mt-3 space-y-2 text-left" onSubmit={(e) => { e.preventDefault(); const v = draft.trim().replace(/\/+$/, ""); if (/^https:\/\/[^\s/]+\.[^\s]+$/.test(v)) setUrl(v); }}>
          <p className="text-[13px] text-doux">Ici, l&apos;app n&apos;a pas encore d&apos;adresse publique. Une fois publiée, le QR code s&apos;affiche tout seul. Pour prévisualiser, saisis ton adresse :</p>
          <input className="h-10 w-full rounded-xl border border-ligne px-3" inputMode="url" placeholder="https://ton-app.vercel.app" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Adresse publique de l'app" />
          <Button type="submit" small className="w-full" disabled={!/^https:\/\/[^\s/]+\.[^\s]+$/.test(draft.trim())}>Générer le QR code</Button>
        </form>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {install.installed && (
        <div className="flex items-center gap-2 rounded-2xl bg-sauge/10 px-4 py-3 text-[14px] font-semibold text-sauge-fonce print:hidden">
          <Icon name="check" className="h-5 w-5" /> L&apos;app est installée sur cet appareil. Partage le QR code pour l&apos;installer ailleurs.
        </div>
      )}

      {!install.installed && install.canPrompt && (
        <div className="rounded-2xl bg-sauge p-4 text-white print:hidden">
          <p className="text-[16px] font-extrabold">Installation en un geste</p>
          <p className="mt-0.5 text-[13px] text-white/85">Ton navigateur permet d&apos;installer l&apos;app directement.</p>
          <button onClick={() => install.prompt()} className="mt-3 h-11 w-full rounded-xl bg-white text-[15px] font-bold text-sauge-fonce">Installer Petit Futé Budget</button>
        </div>
      )}

      {install.inApp && (
        <div className="rounded-2xl bg-corail/15 px-4 py-3 text-[13px] text-[#8f3a24] print:hidden">
          Tu es dans le navigateur d&apos;une autre app (Instagram, Facebook…), qui ne permet pas l&apos;installation. Touche le menu <b>⋮</b> ou <b>•••</b> puis <b>Ouvrir dans le navigateur</b> (Safari ou Chrome).
        </div>
      )}

      {/* Sur ordinateur ou en affiche : explications puis QR code juste en dessous */}
      {(!onMobile || page) && <><HowToSummary current={install.platform} />{qrBlock}</>}

      <div className="rounded-3xl border border-ligne bg-white p-4 print:break-before-page print:border-0 print:p-0">
        <p className="mb-3 text-[16px] font-extrabold text-foret print:text-[20px]">Étapes détaillées</p>
        <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-menthe p-1 print:hidden" role="tablist">
          {(["ios", "android", "desktop"] as const).map((p) => (
            <button key={p} role="tab" aria-selected={tab === p} onClick={() => setTab(p)}
              className={cx("h-10 rounded-lg text-[13px] font-bold transition", tab === p ? "bg-white text-foret shadow-sm" : "text-doux")}>
              {p === "ios" ? "iPhone" : p === "android" ? "Android" : "Ordinateur"}
            </button>
          ))}
        </div>
        <div className="print:grid print:grid-cols-3 print:gap-6">
          <section className={cx(tab !== "ios" && "hidden print:block")}>
            <h3 className="mb-3 hidden text-[17px] font-extrabold text-foret print:block">iPhone / iPad · Safari</h3>
            <Steps steps={IOS_STEPS} label="Étapes iPhone" />
          </section>
          <section className={cx(tab !== "android" && "hidden print:block")}>
            <h3 className="mb-3 hidden text-[17px] font-extrabold text-foret print:block">Android · Chrome</h3>
            <Steps steps={ANDROID_STEPS} label="Étapes Android" />
          </section>
          <section className={cx(tab !== "desktop" && "hidden print:block")}>
            <h3 className="mb-3 hidden text-[17px] font-extrabold text-foret print:block">Ordinateur · Chrome, Edge, Safari</h3>
            <Steps steps={DESKTOP_STEPS} label="Étapes ordinateur" />
          </section>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        <div className="rounded-2xl border border-ligne bg-white p-4 break-inside-avoid">
          <p className="text-[15px] font-bold text-foret">Ce que tu gagnes</p>
          <ul className="mt-2 space-y-1.5 text-[13px] text-doux">
            {["Une icône sur ton écran d'accueil, en plein écran", "Pas d'App Store ni de Play Store, rien à payer", "Mises à jour automatiques à chaque ouverture", "Consultation même sans réseau", "Rappels bienveillants (fin de pause 7 jours…), iOS 16.4 ou plus récent"].map((t) => (
              <li key={t} className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-sauge" strokeWidth={2.6} />{t}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-ligne bg-white p-4 break-inside-avoid">
          <p className="text-[15px] font-bold text-foret">Un souci ?</p>
          <ul className="mt-2 space-y-1.5 text-[13px] text-doux">
            <li><b className="text-foret">iPhone, pas d&apos;option ?</b> Vérifie que tu es dans Safari (sur iOS 16.4+, Chrome le permet aussi via Partager).</li>
            <li><b className="text-foret">Android, rien ne s&apos;affiche ?</b> Mets Chrome à jour. Sur Samsung Internet : menu ≡ → Ajouter la page à → Écran d&apos;accueil.</li>
            <li><b className="text-foret">Désinstaller :</b> appui long sur l&apos;icône → Supprimer l&apos;app (iPhone) ou Désinstaller (Android).</li>
          </ul>
        </div>
      </div>

      {/* Sur téléphone : le QR code en fin de guide, pour faire installer un proche */}
      {onMobile && !page && (
        <div>
          <p className="mb-2 text-[13px] font-semibold text-doux">Pour l&apos;installer sur un autre téléphone ou un ordinateur :</p>
          <div className="space-y-3"><HowToSummary current={install.platform} />{qrBlock}</div>
        </div>
      )}
    </div>
  );
}
