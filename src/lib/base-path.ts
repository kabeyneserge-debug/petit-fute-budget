/**
 * Chemin de base de l'app. Vide en hébergement classique (Vercel, serveur),
 * « /petit-fute-budget » sur GitHub Pages (https://<compte>.github.io/petit-fute-budget/).
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");
export const withBase = (path: string) => `${BASE_PATH}${path.startsWith("/") ? path : `/${path}`}`;
/** Export statique (GitHub Pages) : pas de serveur Node, donc pas de route /api */
export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";
