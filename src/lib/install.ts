"use client";
/**
 * Installation de la PWA : détection de la plateforme, du mode « app installée »
 * et capture de l'invite d'installation native (Android / Chrome / Edge).
 * L'événement `beforeinstallprompt` peut arriver très tôt : on l'écoute dès le
 * chargement du module, avant même que l'interface ne soit affichée.
 */
import { useEffect, useState } from "react";
import { BASE_PATH } from "./base-path";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    emit();
  });
}

export type Platform = "ios" | "android" | "desktop";

export function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || iPadOS) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

/** Navigateurs intégrés (Instagram, Facebook, Messenger, TikTok, Snapchat, LinkedIn…) : installation impossible */
export function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /FBAN|FBAV|Instagram|Messenger|TikTok|Snapchat|LinkedInApp|Line\//i.test(navigator.userAgent);
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/** Adresse publique de l'app : NEXT_PUBLIC_APP_URL, sinon l'adresse du site (null dans un aperçu sans adresse réelle) */
export function appUrl(): string | null {
  // Démo autonome (aperçu intégré) : son adresse technique n'est pas installable
  if (process.env.NEXT_PUBLIC_PFB_DEMO === "1") return null;
  const fromEnv = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  if (typeof window === "undefined") return null;
  const { protocol, origin } = window.location;
  if (!/^https?:$/.test(protocol) || origin === "null") return null;
  return origin + BASE_PATH;
}

export function useInstall() {
  const [, force] = useState(0);
  const [env, setEnv] = useState<{ platform: Platform; standalone: boolean; inApp: boolean }>({ platform: "desktop", standalone: false, inApp: false });
  useEffect(() => {
    setEnv({ platform: detectPlatform(), standalone: isStandalone(), inApp: isInAppBrowser() });
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return {
    ...env,
    installed: env.standalone || installedNow,
    canPrompt: deferred !== null,
    async prompt(): Promise<boolean> {
      if (!deferred) return false;
      const ev = deferred;
      deferred = null;
      await ev.prompt();
      const { outcome } = await ev.userChoice;
      emit();
      return outcome === "accepted";
    },
  };
}
