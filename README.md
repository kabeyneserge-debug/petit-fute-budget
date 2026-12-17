# Petit Futé Budget — Ton assistant budget & achats

> Pas de jugement : juste une photo de ta situation aujourd'hui.

Application web mobile-first **installable sur iPhone et Android (PWA)**, publique et multi-utilisateurs :
chaque visiteur crée son compte (ou teste immédiatement), saisit ses informations financières et retrouve
son budget calculé et sauvegardé automatiquement.

- **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4**, manifeste PWA + service worker
- **Supabase** : PostgreSQL, Auth (e-mail + « Tester tout de suite » anonyme), Row Level Security
- **Agent IA** Claude (Tool Use) pour la saisie en langage naturel + **moteur de calcul déterministe** testé

📄 Spécifications produit & UX/UI complètes : [`docs/SPECIFICATIONS.md`](docs/SPECIFICATIONS.md) — la section 9 décrit la refonte v2 « Cahier Budget Serein » (16 pages du cahier, palette relevée sur le PDF, migration et plan de mise à jour).

🌐 Application en ligne : https://kabeyneserge-debug.github.io/petit-fute-budget/ · installation : https://kabeyneserge-debug.github.io/petit-fute-budget/installer/

---

## Arborescence

```
petit-fute-budget/
├── docs/SPECIFICATIONS.md          Spécifications produit, UX/UI, règles de calcul avec exemples
├── supabase/schema.sql             14 tables + RLS + limite 4 projets + suppression de compte (RGPD)
├── .github/workflows/deploy-pages.yml  Publication automatique sur GitHub Pages
├── supabase/functions/agent/       Edge Function de l'agent IA (pour GitHub Pages)
├── public/
│   ├── manifest.json               PWA : nom, couleurs, icônes, raccourcis, captures d'écran
│   ├── sw.js                       Service worker (coquille hors-ligne, rien de personnel en cache)
│   └── icons/                      Icônes 192/512/maskable/apple-touch
├── src/
│   ├── app/
│   │   ├── layout.tsx              Métadonnées, police Plus Jakarta Sans, thème
│   │   ├── page.tsx                Point d'entrée → <PetitFuteBudgetApp />
│   │   ├── installer/              Page publique d'installation : explications + QR code + affiche A4
│   │   ├── globals.css             Palette (Tailwind @theme)
│   │   └── api/agent/route.ts      Agent IA : auth, limite de débit, Tool Use, validation, moteur
│   ├── components/
│   │   ├── PetitFuteBudgetApp.tsx  Coquille : auth, chargement/sauvegarde, navigation 5 entrées
│   │   ├── QuickEntrySheet.tsx     Bouton + : saisie texte / dictée, résultat, annuler
│   │   ├── ui.tsx                  Cartes, jauges 25-100 %, champs montants, boutons
│   │   └── views/                  HomeView, BudgetPanels, CalendarView, ProjectsView, ReviewView
│   └── lib/
│       ├── finance-engine.ts       ★ Moteur de calcul en cascade (pur, centimes entiers)
│       ├── actions.ts              Actions métier + réducteur pur applyActions()
│       ├── agent-tools.ts          15 outils JSON Schema, validation, réponse chiffrée par le moteur
│       ├── local-parser.ts         Parseur français hors-ligne (mêmes outils que l'IA)
│       ├── agent-client.ts         Appel /api/agent avec bascule locale
│       ├── repository.ts           Sauvegarde différentielle Supabase / stockage local
│       ├── supabase.ts             Client navigateur
│       ├── notify.ts               Notifications bienveillantes
│       ├── demo-data.ts            Budget d'exemple réaliste
│       └── types.ts                Modèle de données
├── tests/finance-engine.test.ts    38 tests (moteur + codes d'accès)
└── scripts/build-demo.mjs          Démo autonome en un seul fichier HTML (sans serveur)
```

---

## 1. Lancer en local (5 minutes)

Prérequis : **Node.js 20+**.

```bash
npm install
cp .env.example .env.local     # tu peux d'abord laisser les valeurs vides
npm run dev                    # http://localhost:3000
npm test                       # 38 tests (moteur de calcul, codes d'accès)
```

Sans variables Supabase, l'app tourne en **mode local** (données dans le navigateur) : parfait pour tester.
Sans `ANTHROPIC_API_KEY`, la saisie rapide utilise le **parseur local français** (mêmes résultats sur les phrases simples).

---

## 2. Connecter Supabase (comptes publics + sauvegarde en ligne)

1. Crée un projet gratuit sur <https://supabase.com> (région **Europe** — ex. Paris ou Francfort — pour le RGPD).
2. **SQL Editor** → colle le contenu de `supabase/schema.sql` → **Run**. Le script est ré-exécutable sans risque.
3. **Authentication → Sign In / Providers** :
   - **Email** : activé (garde « Confirm email » activé en production).
   - **Allow anonymous sign-ins** : activé → bouton « Tester tout de suite ».
   - Recommandé en production : active le **CAPTCHA** (Cloudflare Turnstile ou hCaptcha) dans *Authentication → Attack Protection*, Supabase le conseille fortement pour les connexions anonymes.
4. **Authentication → URL Configuration** : `Site URL` = ton URL publique (ex. `https://petit-fute-budget.vercel.app`), ajoute aussi `http://localhost:3000` dans *Redirect URLs*.
5. **Project Settings → API Keys** : copie l'URL du projet et la clé **publishable** (`sb_publishable_…`) dans `.env.local` :

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

> ⚠️ N'utilise **jamais** la clé secrète (`sb_secret_…` / `service_role`) dans ce projet : elle contourne la RLS.

6. (Optionnel) Nettoyage des comptes d'essai inactifs : active l'extension **pg_cron** et exécute la requête commentée en fin de `schema.sql`.

Redémarre `npm run dev` : l'écran d'accueil propose maintenant « Tester tout de suite » et « Créer mon compte ».

---

## 3. Connecter l'agent IA

1. Crée une clé sur <https://platform.claude.com> (Console Claude → API Keys) et ajoute du crédit.
2. Dans `.env.local` :

```env
ANTHROPIC_API_KEY=sk-ant-...
AI_MODEL=claude-haiku-5-5          # rapide et économique ; claude-sonnet-5-5 pour plus de finesse
AI_RATE_LIMIT_PER_HOUR=60
```

La clé reste **côté serveur** (route `/api/agent`), jamais dans le navigateur. Chaque appel exige un utilisateur
Supabase connecté et est limité en débit. Le modèle ne reçoit qu'un résumé compact (noms des charges, dettes,
habitudes, projets) et ne fait aucun calcul : il renvoie des appels d'outils que le moteur valide et exécute.

---

## 4. Publier en ligne (URL publique accessible à tous)

### Option A : GitHub Pages + Supabase (gratuit)

Adresse publique : `https://<ton-compte>.github.io/petit-fute-budget/`
Page d'installation avec QR code : `https://<ton-compte>.github.io/petit-fute-budget/installer/`

1. **Dépôt** : sur github.com → **+ → New repository** → nom `petit-fute-budget` → **Public** → *Create repository*, puis :
   ```bash
   git remote add origin https://github.com/<ton-compte>/petit-fute-budget.git
   git push -u origin main
   ```
2. **Publication** : le workflow `.github/workflows/deploy-pages.yml` teste, construit (export statique) et pousse le site sur la branche `gh-pages` à chaque `push` (onglet **Actions**, environ 2 minutes).
   Si l'adresse affiche encore « 404 », active Pages une fois : dépôt → **Settings → Pages → Source : Deploy from a branch → `gh-pages` / `(root)` → Save**.
3. **Comptes publics (Supabase)** : crée le projet et exécute `supabase/schema.sql` (section 2), puis :
   - *Authentication → URL Configuration* : `Site URL` = `https://<ton-compte>.github.io/petit-fute-budget/`, ajoute la même adresse dans *Redirect URLs* ;
   - colle l'URL du projet et la clé **publishable** dans `.env.production` (cette clé est faite pour être publique, la RLS protège les données) et pousse,
     **ou** crée les variables du dépôt `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` (*Settings → Secrets and variables → Actions → Variables*), puis relance le workflow.
4. **Agent IA (facultatif)** : GitHub Pages n'exécute pas de serveur. L'agent tourne dans une **Edge Function Supabase** :
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-du-projet>
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   npx supabase functions deploy agent --no-verify-jwt   # le jeton utilisateur est vérifié dans la fonction
   ```
   Puis ajoute la variable du dépôt `AGENT_URL` = `https://<ref-du-projet>.supabase.co/functions/v1/agent`.
   Sans agent, la saisie rapide utilise l'analyse locale en français (mêmes outils, aucun coût).
   Si tu modifies les outils (`src/lib/agent-tools.ts`), régénère la configuration : `npm run agent:config`.

### Option B : Vercel (route /api/agent incluse)

1. Pousse le dossier sur un dépôt GitHub :
   ```bash
   git init && git add . && git commit -m "Petit Futé Budget v1"
   git branch -M main
   git remote add origin https://github.com/<toi>/petit-fute-budget.git
   git push -u origin main
   ```
2. Sur <https://vercel.com> → **Add New… → Project** → importe le dépôt (framework détecté : Next.js).
3. **Environment Variables** : ajoute `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_RATE_LIMIT_PER_HOUR`.
4. **Deploy**. Ton URL publique : `https://petit-fute-budget-<xxx>.vercel.app`.
5. Reporte cette URL dans Supabase → *Authentication → URL Configuration → Site URL*.
6. (Optionnel) *Settings → Domains* : ajoute ton domaine (ex. `budget.mondomaine.fr`), puis mets à jour la Site URL Supabase.

### Autres hébergeurs
Netlify, Render, Railway ou un VPS (`npm run build && npm start`, derrière HTTPS) fonctionnent aussi :
l'app a besoin de Node.js pour la route `/api/agent`. **HTTPS est obligatoire** pour la PWA, le micro et les notifications.

---

## 5. Installer l'app (page `/installer/` avec QR code)

La page **`/installer/`** affiche les explications pour chaque appareil, puis juste en dessous un **QR code** vers l'adresse réelle de l'app (calculé automatiquement, ou fixé par `NEXT_PUBLIC_APP_URL`), puis les étapes détaillées illustrées. Le bouton **Imprimer l'affiche** produit une affiche A4 : page 1 avec les explications et le QR code, pages suivantes avec les étapes. Dans l'app, une bannière propose l'installation, et sur Android, Chrome et Edge le bouton **Installer** ouvre directement l'installation native.

- **iPhone / iPad (Safari)** : **Partager** (sur iOS 26 : « ••• » puis Partager) → **Sur l'écran d'accueil** → laisser l'option app web activée → **Ajouter**. Notifications : iOS 16.4+.
- **Android (Chrome)** : bannière **Installer l'application**, ou menu **⋮** → **Installer l'application** → **Installer**. Appui long sur l'icône : raccourcis « Saisie rapide », « Avant d'acheter… », « Calendrier ».
- **Ordinateur** : Chrome ou Edge → icône **Installer** dans la barre d'adresse (ou menu ⋮ → Caster, enregistrer et partager → Installer…). Mac + Safari : **Fichier → Ajouter au Dock**.

---

## 6. Démo autonome (sans serveur)

```bash
npm run demo:build     # → demo-dist/index.html (un seul fichier, données dans le navigateur)
```
Même interface, même moteur, parseur local à la place de l'IA, budget d'exemple pré-chargé.

---

## 7. Check-list de mise en production

- [ ] `schema.sql` exécuté, RLS active sur les 14 tables (Supabase → *Advisors → Security* : aucun avertissement)
- [ ] CAPTCHA activé pour les inscriptions et connexions anonymes
- [ ] « Confirm email » activé, modèles d'e-mails traduits en français (*Authentication → Emails*)
- [ ] SMTP personnalisé configuré (l'envoi d'e-mails par défaut de Supabase est très limité)
- [ ] Limite de débit IA : pour un fort trafic, remplacer le limiteur en mémoire par Upstash Redis / Vercel KV
- [ ] Mentions légales + politique de confidentialité (données financières personnelles → RGPD), lien vers la suppression de compte (déjà disponible dans Bilan → Compte)
- [ ] Sauvegardes Supabase (Point-in-Time Recovery sur l'offre payante)
- [ ] `npm test` et `npm run build` passent en CI

---

## Qualité & vérifications effectuées

- PWA vérifiée dans Chrome (export GitHub Pages servi sous `/petit-fute-budget/`) : manifeste sans erreur, service worker actif, aucun critère d'installabilité manquant.
- `npm test` : 38 tests (codes d'accès uniques, menu principal, cascade, ÷ 12 exact, échéanciers, habitudes, fonds d'urgence, projets, voyage, 100 cases, pause 7 jours, calendrier, bilan, parseur).
- `next build` : compilation TypeScript stricte sans erreur.
- `schema.sql` exécuté sur PostgreSQL 16 (schéma `auth` simulé) : isolation RLS entre utilisateurs vérifiée, rôle `anon` refusé, limite de 4 projets, suppression de compte en cascade, et insertion/upsert de toutes les lignes générées par l'app.

*Petit Futé Budget ne fournit pas de conseil financier ou d'investissement personnalisé.*


## QR codes uniques & espace gérante (v2.2)
Les comptes en ligne (Supabase) servent à vérifier qu'un QR code ne s'active qu'une fois. La mise en route se fait une seule fois, en 5 étapes : voir `docs/SPECIFICATIONS.md`, partie 11. Sans Supabase, l'app reste en mode local et fonctionne comme avant.
