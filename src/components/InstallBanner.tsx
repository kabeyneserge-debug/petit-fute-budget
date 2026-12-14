"use client";
import { useEffect, useState } from "react";
import { useInstall } from "@/lib/install";
import { Icon } from "./ui";

const KEY = "petit-fute-budget:install-dismissed";

/** Invitation discrète à installer l'app (masquée une fois installée ou refusée pendant 14 jours). */
export default function InstallBanner({ onOpen }: { onOpen: () => void }) {
  const install = useInstall();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    let dismissedAt = 0;
    try { dismissedAt = Number(localStorage.getItem(KEY) ?? 0); } catch { /* ignore */ }
    setHidden(Date.now() - dismissedAt < 14 * 86_400_000);
  }, []);
  if (hidden || install.installed) return null;
  const dismiss = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } setHidden(true); };
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-eau bg-white px-3.5 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sauge/12 text-sauge"><Icon name="plus" className="h-5 w-5" strokeWidth={2.4} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-tight text-foret">Installe l&apos;app sur ton écran d&apos;accueil</p>
        <p className="text-[12px] text-doux">{install.platform === "ios" ? "Safari → Partager → Sur l'écran d'accueil" : "1 minute, sans App Store"}</p>
      </div>
      {install.canPrompt
        ? <button onClick={() => install.prompt()} className="h-9 shrink-0 rounded-xl bg-sauge px-3 text-[13px] font-bold text-white">Installer</button>
        : <button onClick={onOpen} className="h-9 shrink-0 rounded-xl bg-sauge px-3 text-[13px] font-bold text-white">Comment ?</button>}
      <button onClick={dismiss} aria-label="Masquer" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-doux/70 hover:bg-menthe"><Icon name="close" className="h-4 w-4" /></button>
    </div>
  );
}
