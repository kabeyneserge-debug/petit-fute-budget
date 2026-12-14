import type { Metadata } from "next";
import InstallerPage from "./InstallerPage";

export const metadata: Metadata = {
  title: "Installer Petit Futé Budget sur ton téléphone",
  description: "Scanne le QR code puis suis les étapes pour installer Petit Futé Budget sur iPhone ou Android, sans App Store.",
};

export default function Page() {
  return <InstallerPage />;
}
