import type { NextConfig } from "next";

/**
 * Deux modes de déploiement :
 * - Serveur Node (Vercel, Render, VPS…) : route /api/agent incluse.
 * - Export statique (GitHub Pages) : STATIC_EXPORT=1 → dossier « out/ », chemin de base,
 *   et la route /api est exclue (l'agent IA passe alors par une Edge Function Supabase).
 */
const isStatic = process.env.STATIC_EXPORT === "1";
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

const nextConfig: NextConfig = isStatic
  ? {
      output: "export",
      basePath: basePath || undefined,
      trailingSlash: true,
      images: { unoptimized: true },
      // Seuls les fichiers .tsx sont des routes : route.ts (API) est ignoré à l'export
      pageExtensions: ["tsx"],
      env: { NEXT_PUBLIC_STATIC_EXPORT: "1" },
      reactStrictMode: true,
    }
  : {
      reactStrictMode: true,
      poweredByHeader: false,
      async headers() {
        return [
          {
            // Le service worker doit être servi sans cache pour que les mises à jour arrivent vite.
            source: "/sw.js",
            headers: [
              { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
              { key: "Service-Worker-Allowed", value: "/" },
            ],
          },
        ];
      },
    };

export default nextConfig;
