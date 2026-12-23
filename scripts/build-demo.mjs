/**
 * Construit une démo autonome en UN seul fichier HTML (demo-dist/index.html) :
 * même interface et même moteur que l'application, données dans le navigateur,
 * parseur local à la place de l'agent IA, budget d'exemple pré-chargé.
 * Usage : npm run demo:build
 */
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "demo-dist");
mkdirSync(out, { recursive: true });

// 1. JavaScript (React + application) en un seul bundle minifié
const js = await build({
  entryPoints: [path.join(root, "scripts/demo-entry.tsx")],
  bundle: true, minify: true, write: false, format: "iife", target: "es2020", jsx: "automatic",
  // jsPDF : ces modules ne servent qu’à doc.html(), jamais utilisé ici
  external: ["html2canvas", "dompurify", "canvg"],
  alias: { "@supabase/supabase-js": path.join(root, "scripts/supabase-stub.ts") },
  tsconfig: path.join(root, "tsconfig.json"),
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_SUPABASE_URL": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""',
    "process.env.NEXT_PUBLIC_APP_URL": '""',
    "process.env.NEXT_PUBLIC_PFB_DEMO": '"1"',
    "process.env.NEXT_PUBLIC_BASE_PATH": '""',
    "process.env.NEXT_PUBLIC_STATIC_EXPORT": '"1"',
    "process.env.NEXT_PUBLIC_AGENT_URL": '""',
  },
  logLevel: "warning",
});

// 2. CSS Tailwind généré à partir des classes utilisées dans src/
const cssFile = path.join(out, "app.css");
execFileSync(path.join(root, "node_modules/.bin/tailwindcss"), ["-i", path.join(root, "src/app/globals.css"), "-o", cssFile, "--minify"], { cwd: root, stdio: "inherit" });
const css = readFileSync(cssFile, "utf8");

const icon = readFileSync(path.join(root, "public/icons/icon.svg"), "utf8");
const favicon = `data:image/svg+xml,${encodeURIComponent(icon)}`;
const code = js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Petit Futé Budget</title>
<meta name="claude:search" content="Application mobile de budget personnel en français : on entre son salaire et le budget se calcule en cascade (charges fixes, crédits, dépenses annuelles lissées, habitudes), puis on répartit le reste entre enveloppes, coussin de sécurité, projets, voyage et défi des 100 cases. Saisie rapide en une phrase, calendrier avec solde prévisionnel, pause de 7 jours avant d'acheter et bilan sur 12 mois. Interface vert menthe et corail, façon appli bancaire bienveillante.">
<meta name="theme-color" content="#3B8C6E">
<link rel="icon" href="${favicon}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400..800&family=Poppins:wght@500;600;700&display=swap" rel="stylesheet">
<style>:root{color-scheme:light}${css}</style>
</head>
<body>
<div id="root"></div>
<script>${code}</script>
</body>
</html>
`;
writeFileSync(path.join(out, "index.html"), html);
console.log(`demo-dist/index.html — ${(html.length / 1024).toFixed(0)} Ko`);
