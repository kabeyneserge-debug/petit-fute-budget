import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import { BASE_PATH } from "@/lib/base-path";
import { BOOT_GUARD } from "@/lib/boot-guard";

export const metadata: Metadata = {
  title: "Petit Futé Budget — Ton assistant budget & achats",
  description:
    "Pas de jugement : juste une photo de ta situation aujourd'hui. Un budget n'est pas une prison, c'est une carte pour aller où tu veux.",
  applicationName: "Petit Futé Budget",
  manifest: `${BASE_PATH}/manifest.json`,
  appleWebApp: { capable: true, title: "Petit Futé", statusBarStyle: "default" },
  icons: {
    icon: [{ url: `${BASE_PATH}/icons/favicon-32.png`, sizes: "32x32" }, { url: `${BASE_PATH}/icons/icon.svg`, type: "image/svg+xml" }],
    apple: [{ url: `${BASE_PATH}/icons/apple-touch-icon.png`, sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#F7F2E7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-pf="creme">
      <head>
        {/* Garde-fou : si l'app ne démarre pas, réparation automatique (le budget est conservé) */}
        <script dangerouslySetInnerHTML={{ __html: BOOT_GUARD }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
