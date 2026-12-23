/* Petit Futé Budget — service worker (PWA installable iOS, Android, ordinateur)
 * Fonctionne à la racine d'un domaine comme dans un sous-dossier (GitHub Pages).
 * Coquille de l'app en cache ; réseau d'abord pour les pages ; jamais de cache
 * pour /api ni pour Supabase (données personnelles).
 * v5 : seules les réponses correctes (200) sont gardées — un fichier manquant
 * pendant une mise à jour ne peut plus bloquer l'app au démarrage. */
const VERSION = "pfb-v6";
const BASE = new URL(self.registration.scope).pathname; // ex. « / » ou « /petit-fute-budget/ »
const SHELL = [BASE, BASE + "manifest.json", BASE + "icons/icon-192.png", BASE + "icons/icon-512.png", BASE + "icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  // La coquille est mise en cache au mieux : un échec ne bloque jamais l'installation de la nouvelle version
  event.waitUntil(caches.open(VERSION).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith(BASE + "api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(BASE)))
    );
    return;
  }

  if (url.pathname.startsWith(BASE + "_next/static/") || url.pathname.startsWith(BASE + "icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
            return res;
          })
      )
    );
  }
});

/* Réparation demandée par l'app : on vide les caches */
self.addEventListener("message", (event) => {
  if (event.data === "pfb-purge") event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
});

/* Notifications bienveillantes (ex. fin de la pause de 7 jours) */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || BASE;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) if ("focus" in client) { client.navigate(target); return client.focus(); }
      return self.clients.openWindow(target);
    })
  );
});
