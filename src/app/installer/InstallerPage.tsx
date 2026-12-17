"use client";
import { useEffect } from "react";
import InstallGuide, { AppIcon } from "@/components/InstallGuide";
import { Button, Icon } from "@/components/ui";
import { isStandalone } from "@/lib/install";
import { withBase } from "@/lib/base-path";
import { markBootReady } from "@/lib/boot-guard";
import { usePageTheme } from "@/lib/themes";

/** Page publique /installer : cible du QR code et affiche A4 imprimable. */
export default function InstallerPage() {
  usePageTheme("turquoise");
  // Si l'app a été ajoutée depuis cette page, elle s'ouvre directement sur le budget
  useEffect(() => { markBootReady(); if (isStandalone()) window.location.replace(withBase("/")); }, []);
  return (
    <div className="safe-top mx-auto min-h-dvh max-w-[760px] bg-menthe px-4 pb-12 pt-6 print:max-w-none print:bg-white print:p-0">
      <header className="flex items-center gap-3">
        <AppIcon className="h-14 w-14 shrink-0" />
        <div className="min-w-0">
          <h1 className="text-[24px] font-extrabold leading-tight text-foret sm:text-[28px]">Installe Petit Futé Budget</h1>
          <p className="text-[14px] text-doux">Ton assistant budget & achats, sur ton écran d&apos;accueil en 1 minute. Gratuit, sans App Store.</p>
        </div>
      </header>

      <div className="mt-4 flex gap-2 print:hidden">
        <a href={withBase("/")} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-sauge px-4 text-[15px] font-semibold text-white hover:bg-sauge-fonce">Ouvrir l&apos;app</a>
        <Button variant="soft" onClick={() => window.print()}><Icon name="print" className="h-4 w-4" /> Imprimer l&apos;affiche</Button>
      </div>

      <div className="mt-5"><InstallGuide variant="page" /></div>

      <p className="mt-6 text-center text-[12px] text-doux">« Un budget n&apos;est pas une prison, c&apos;est une carte pour aller où tu veux. »</p>
    </div>
  );
}
