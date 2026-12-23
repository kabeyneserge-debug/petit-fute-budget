# Petit Futé Budget — Spécifications produit & UX/UI

> « Pas de jugement : juste une photo de ta situation aujourd'hui. »
> « Un budget n'est pas une prison, c'est une carte pour aller où tu veux. »

Version 1.0 · PWA installable (iOS & Android) · Next.js + Supabase + agent IA (Claude, Tool Use)

---

## 1. Vision & principes

| Principe | Traduction concrète dans l'app |
|---|---|
| **Zéro culpabilité** | Micro-copie encourageante, alertes « bienveillantes » (jamais de rouge agressif : corail doux), victoires célébrées. |
| **Zéro saisie répétitive** | Le salaire déclenche la cascade : fixes, crédits, provisions ÷ 12, habitudes sont déduits seuls. |
| **Une phrase suffit** | Bouton central `+` : « Salaire reçu 2 500 €, essence 50 €… » → l'agent IA structure, le moteur calcule. |
| **Calcul exact** | Moteur TypeScript déterministe, montants en **centimes entiers**, 20 tests automatisés. L'IA ne fait aucun calcul. |
| **Chaque euro a une mission** | Budget base zéro : objectif « Non réparti = 0 € ». |
| **Données privées** | Supabase + Row Level Security : chaque utilisateur ne voit que ses lignes. |

### Identité visuelle

| Rôle | Couleur | Usage |
|---|---|---|
| Fond principal | `#EEF7F2` vert menthe très doux | Arrière-plan de toutes les vues |
| Cartes / tableaux | `#FFFFFF` + bordure `#CBE5D8` | Toutes les cartes, cases, champs |
| Primaire | `#3B8C6E` (hover `#2D6E56`) | Titres forts, jauges, validation, épargne, bouton `+` |
| Secondaire | `#7AB89E` | Cases actives, barres de progression |
| Accent chaleureux | `#E07A5F` | Badges d'étapes, alertes douces, victoires, défi 100 cases |
| Accent complémentaire | `#5C7AEA` | Projections, graphiques, solde prévisionnel |
| Texte | `#1F3A30` / secondaire `#5A756A` | Contraste AA sur fond blanc et menthe |

Typographie : **Plus Jakarta Sans** (variable, auto-hébergée via `@fontsource`), chiffres en `tabular-nums` pour que les colonnes de montants s'alignent.

---

## 2. Architecture de l'information

```
┌─────────────────────────────────────────────┐
│  En-tête : logo · Petit Futé Budget · état de sauvegarde
├─────────────────────────────────────────────┤
│  Vue active (défilement vertical)
├─────────────────────────────────────────────┤
│ Accueil │ Calendrier │ (+) │ Projets & Défis │ Bilan & Règles IA │
└─────────────────────────────────────────────┘
```

Navigation à une main : 5 entrées dans la barre inférieure, bouton central `+` surélevé (64 px) toujours accessible, zones tactiles ≥ 44 px, champs à 16 px (pas de zoom iOS), respect des encoches (`safe-area-inset`).

### 2.1 Accueil — « Ma photo de situation »
1. **Sélecteur de mois** (‹ décembre 2026 ›, tap sur le titre = retour au mois courant).
2. **Alertes bienveillantes** (3 max) : reste à répartir, crédit qui se termine, abonnement à résilier, envie prête à décider.
3. **Photo de situation** (grille 2 × 3) : Revenus du mois · Dépenses fixes · Dépenses variables · Épargne actuelle · Dettes à rembourser · Reste à vivre.
4. **Mon objectif financier de l'année** + « Pourquoi c'est important pour moi » (éditable).
5. **La cascade du mois** : barres horizontales Revenus → − Fixes → − Dettes → − Provisions ÷ 12 → − Cadeaux ÷ 12 → − Habitudes → **= Reste à répartir** → − Déjà réparti → **= Non réparti**.
6. Onglets :
   - **Revenus & charges** : revenus (salaire, primes), dépenses fixes (case « payé », badge « Garder ✓ / À résilier »), crédits (n° de mensualité, barre de progression, date de fin), dépenses annuelles (÷ 12), cadeaux & fêtes (prévu / dépensé), habitudes mémorisées (prévu / dépensé / écart, détail par semaine, astuces).
   - **Répartir** : enveloppes libres (Loisirs, Shopping, Maison, Santé, Imprévus — personnalisables) avec « dépensé / reste », épargne du mois (fonds d'urgence, 4 projets, voyage, défi), bouton « Conseillé » (applique les montants mensuels nécessaires), bouton « Valider les virements » (crée les versements datés).
   - **Journal** : ajout d'une dépense (date, description, catégorie, montant), liste du mois, répartition par catégorie.

### 2.2 Calendrier financier
- Grille mensuelle lundi → dimanche. Pastilles : **vert sauge** revenus, **corail** prélèvements / crédits / habitudes / dépenses, **bleu ardoise** événements de vie (fin de pause 7 jours, anniversaires, départ en voyage, échéance annuelle, dernière échéance d'un crédit, date cible d'un projet).
- Sous chaque jour : **solde prévisionnel** du soir (en euros arrondis, rouge si négatif).
- Détail du jour sélectionné + courbe du solde jour par jour (point le plus bas, fin de mois).
- Champ « Solde du compte au 1er du mois » (point de départ de la projection). Les mois futurs utilisent le dernier salaire connu, marqué « prévision ».

### 2.3 Bouton central `+` — Saisie rapide IA
Feuille modale : zone de texte, **dictée vocale** (Web Speech API `fr-FR` ; sinon micro du clavier), exemples cliquables, bouton « Envoyer à l'agent ». Le résultat liste ce qui a été compris et le nouveau reste à répartir, avec **Annuler** (retour à l'état précédent). Badge « Agent IA » ou « Analyse locale » (hors-ligne / sans clé).

### 2.4 Projets & Défis
Onglets : **Mes projets** (jusqu'à 4 : objectif, date cible, à mettre de côté par mois, « pourquoi ce projet compte », jauge 25/50/75/100 %, versement rapide) · **Voyage** (destination, départ, durée, voyageurs, postes prévu vs réel, envies sur place, budget ÷ mois, par voyageur, par jour) · **Coussin** (calcul guidé : dépenses essentielles × 3 à 6 mois, mois couverts, historique des versements) · **100 cases** (grille 10 × 10 cliquable, valeur de case paramétrable, total 100 × X €) · **Avant d'acheter…** (pause de 7 jours, compte à rebours J−n, avis de l'agent, décision Acheter / Renoncer & épargner).

### 2.5 Bilan & Règles IA
Onglets : **Bilan 12 mois** (graphique revenus / dépenses / épargné + tableau mensuel et total épargné cumulé, taux d'épargne) · **Victoires** (« Ma petite victoire du mois », mur des victoires à cocher et célébrer) · **Règles IA** (mémoire des habitudes avec historique, suggestions d'ajustement, règles de calcul expliquées, gestion des enveloppes) · **Compte** (compte d'essai → compte e-mail, notifications, export JSON, budget d'exemple, remise à zéro, suppression du compte RGPD).

---

## 3. Parcours utilisateur

**A. Premier lancement (public)**
1. Écran d'accueil → « Tester tout de suite » (connexion anonyme Supabase : un vrai compte, données persistées, RLS active) ou « Créer mon compte » (e-mail + mot de passe).
2. « Ma photo de départ » : salaire du mois, jour de paie, objectif de l'année et pourquoi — ou « Explorer avec un budget d'exemple ».
3. Accueil : la cascade est déjà calculée.
4. Plus tard : Bilan → Compte → « Sauvegarder mon compte » transforme le compte d'essai en compte e-mail **sans perte de données**.

**B. Jour de paie (usage mensuel type, < 1 minute)**
`+` → « Salaire reçu 2 500 € » → tout est déduit → onglet Répartir → « Conseillé » → « Valider les virements ». Fin.

**C. Envie d'achat**
`+` → « envie manteau à 85 € » → pause 7 jours → notification J+7 → avis de l'agent → Renoncer → 85 € versés sur le coussin + victoire ajoutée au mur.

**D. Habitude qui change**
`+` → « essence 70 € » → l'IA met à jour l'habitude (historique conservé) → reste à répartir recalculé (−20 € par occurrence).

---

## 4. Règles de calcul automatique (moteur `src/lib/finance-engine.ts`)

Toutes les valeurs sont des centimes entiers. Exemples vérifiés par `tests/finance-engine.test.ts`.

### 4.1 Cascade
```
Reste à vivre     = Revenus − (Fixes & abonnements + Dettes actives + Provisions ÷ 12 + Cadeaux ÷ 12)
Reste à répartir  = Reste à vivre − Habitudes pré-réservées
Non réparti       = Reste à répartir − (Enveloppes + Fonds d'urgence + Projets + Voyage + Défi)
```
**Exemple de référence** (décembre 2026) — Entrées : salaire 2 600 €, loyer 700 €, box 30 €, crédit auto 220 €, assurance auto 600 €/an, impôts 600 €/an, Noël 300 €, essence 50 €/mois.
Sorties : fixes 730 € · dettes 220 € · provisions 100 € · cadeaux 25 € · **reste à vivre 1 525 €** · habitudes 50 € · **reste à répartir 1 475 €**.

### 4.2 Lissage `Total ÷ 12` sans approximation
Le total annuel est réparti en 12 mensualités entières dont la somme est exactement le total (méthode du plus fort reste).
Exemple : 1 000,00 € → janvier à avril 83,34 €, mai à décembre 83,33 € → **total 1 000,00 €**.

### 4.3 Dettes & échéancier
Chaque dette mémorise `mois_payés` et `reste_dû` au mois de référence. Pour un mois M : n° de mensualité = mois_payés + (M − référence) + 1. Active tant que n° ≤ durée totale (et reste dû > 0). La dernière mensualité est plafonnée au reste dû.
Exemple : crédit 220 €/mois, 30/36 payés en décembre 2026 → dernière échéance **mai 2027** ; en juin 2027 la mensualité vaut 0 € et l'alerte « 220 € libérés chaque mois ! » apparaît.

### 4.4 Habitudes mémorisées
Hebdomadaire : montant × nombre de jours J du mois (courses le samedi : 4 en décembre 2026, 5 en janvier 2027). Mensuelle : montant × 1.
Mise à jour : « essence 70 € » remplace 50 € et ajoute une entrée à l'historique (24 dernières). Suggestion automatique si les dépenses réelles des 3 derniers mois s'écartent de plus de 10 %.
Suivi Prévu / Dépensé / Écart par mois et par semaine (1–7, 8–14, 15–21, 22–28, 29–fin).

### 4.5 Fonds d'urgence
Dépenses essentielles = fixes + mensualités + habitudes + provisions ÷ 12 (ou montant saisi). Objectif = essentielles × 3 à 6.
Exemple : essentielles 1 100 € × 3 = 3 300 € ; épargné 1 500 € → **45 %** (jalon 25 % atteint) ; avec 300 €/mois → objectif dans **6 mois**.

### 4.6 Projets & voyage
À mettre de côté par mois = ⌈reste ÷ mois restants⌉ (mois cible inclus ; pour un voyage, jusqu'au mois précédant le départ).
Exemple : vélo 900 € pour le 31/05/2027, 420 € épargnés, en décembre 2026 → 6 mois → **80 €/mois**, jauge 46 %.
Voyage Lisbonne 1 300 € (postes prévus), 400 € épargnés, départ juillet 2027 → 7 mois → **128,58 €/mois**.

### 4.7 Défi des 100 cases
Total = 100 × valeur de case ; épargné = cases cochées × valeur ; 1 case = 1 %. Exemple : 5 € la case → 500 € ; 23 cases → 115 €.

### 4.8 Avant d'acheter… (pause 7 jours)
`J'y repense le` = date d'ajout + 7 jours. Avis de l'agent (déterministe) : part des revenus, heures de travail équivalentes (base 151,67 h/mois), reste de l'enveloppe Shopping, avance gagnée sur le projet principal en cas de renoncement.
Verdict : **serein** (≤ reste Shopping) · **à réfléchir** (≤ Shopping + non réparti) · **pas maintenant**.
Décision : Acheter → dépense « Shopping » au journal ; Renoncer → versement vers le coussin / un projet / le voyage + victoire.

### 4.9 Calendrier & solde prévisionnel
Solde(j) = solde d'ouverture + Σ flux jusqu'au jour j : revenus (jour de paie), provisions + virements d'épargne (jour de paie), prélèvements fixes et crédits (leur jour), habitudes (leurs occurrences), dépenses libres réellement notées (leur date). Les dépenses du journal rattachées à une habitude ne sont pas comptées deux fois.

### 4.10 Bilan annuel
Par mois : Revenus · Dépenses (charges prioritaires + dépenses libres notées) · Épargné (versements + cases du défi datées du mois) · Total épargné cumulé. Taux d'épargne annuel = épargné ÷ revenus.

---

## 5. Agent IA (séparation stricte langage / calcul)

```
Phrase ──► /api/agent ──► Claude (Tool Use, 15 outils) ──► appels d'outils JSON
                                                         │ validation (types, bornes, longueurs)
                                                         ▼
                                     actions métier ──► moteur déterministe ──► réponse chiffrée
```
- Outils : `record_income`, `add_fixed_expense`, `add_debt`, `mark_paid`, `add_annual_provision`, `add_gift`, `remember_habit`, `log_expense`, `add_wish`, `add_to_savings`, `add_savings_project`, `set_allocation`, `check_challenge_cases`, `add_victory`, `set_annual_goal`.
- Le modèle reçoit un **résumé compact** de la situation (noms des charges, dettes, habitudes, projets) — jamais l'historique détaillé.
- Les chiffres affichés dans la réponse sont recalculés par le moteur, jamais rédigés par le modèle.
- Sans clé API ou hors-ligne : **parseur local français** qui produit les mêmes appels d'outils.
- Sécurité : jeton Supabase obligatoire, limitation à 60 requêtes / heure / utilisateur, texte limité à 600 caractères, 20 appels d'outils max par phrase.

---

## 6. Améliorations UX mobiles

### Notifications intelligentes et respectueuses (implémentées)
| Déclencheur | Message | Fréquence |
|---|---|---|
| Fin de la pause de 7 jours | « Ta pause est terminée : envie toujours là ? Tu décides, sans pression. » | 1 fois par envie |
| Jour de paie sans salaire saisi | « Ajoute ton salaire : je m'occupe de la cascade. » | 1 fois par mois |
| Dernière échéance d'un crédit | « Bravo pour ta persévérance. » | 1 fois |

Règles : opt-in explicite, jamais plus d'une notification par sujet, aucun message culpabilisant, lien direct vers l'écran concerné. iOS : nécessite l'installation sur l'écran d'accueil (iOS 16.4+). Évolution : Web Push serveur (VAPID + Supabase Edge Function planifiée) pour les rappels quand l'app est fermée.

### Raccourcis & widgets
- **Implémenté** : raccourcis d'application du manifeste (appui long sur l'icône Android) : Saisie rapide · Avant d'acheter… · Calendrier.
- **Widgets d'écran d'accueil** : une PWA ne peut pas créer de widget natif. Étape 2 recommandée : envelopper la PWA avec **Capacitor** et ajouter un widget iOS (WidgetKit) et Android (App Widget) affichant « Reste à répartir », « Prochain prélèvement » et la jauge du coussin, alimentés par une vue Supabase `widget_snapshot` en lecture seule.

### Autres détails
Hors-ligne (service worker + stockage local de secours), sauvegarde différentielle avec réessai automatique au retour du réseau, bouton Annuler après chaque saisie IA, double appui pour les suppressions (pas de boîte de dialogue bloquante), mouvements réduits si `prefers-reduced-motion`.

---

## 7. Modèle de données (Supabase)

14 tables, toutes avec `user_id` (ou `id` pour `profiles`) et RLS « propriétaire uniquement » : `profiles`, `monthly_budgets`, `fixed_expenses`, `debts`, `annual_provisions`, `gift_budgets`, `recurring_habits`, `savings_projects` (max 4, garanti par déclencheur), `travel_projects`, `emergency_fund`, `challenge_100`, `wishlist_7days`, `daily_expenses`, `victories`. Fonction `delete_my_account()` (RGPD). Voir `supabase/schema.sql`.

Le schéma a été exécuté sur PostgreSQL 16 avec un schéma `auth` simulé : isolation entre deux utilisateurs vérifiée (lecture, écriture, mise à jour), rôle `anon` refusé, limite de 4 projets appliquée, suppression de compte en cascade.

---

## 8. Évolutions v1.1

### Une couleur pastel par page
Le vert unique est remplacé par six pastels, un par page, pour une interface plus chaleureuse :

| Page | Couleur | Fond | Accent |
|---|---|---|---|
| Accueil | Rose | `#FDF1F6` | `#C2477C` |
| Calendrier | Bleu | `#EEF5FD` | `#3A78C2` |
| Projets & Défis → Mes projets | Violet | `#F5F0FE` | `#7A5AC8` |
| → Voyage | Bleu | `#EEF5FD` | `#3A78C2` |
| → Week-end | Orange | `#FEF2E8` | `#BF5A1A` |
| → Coussin | Vert | `#EEF7F2` | `#2F8463` |
| → 100 cases | Jaune | `#FEF9E6` | `#9A7300` |
| → Avant d'acheter | Rose | `#FDF1F6` | `#C2477C` |
| Bilan 12 mois / Victoires / Règles IA / Compte | Jaune / Orange / Violet / Vert | | |
| Page d'installation | Vert | | |

Les accents gardent un contraste ≥ 4,3:1 avec le texte blanc des boutons. Le texte principal devient un gris-violet très sombre (`#2B2A35`), lisible sur tous les fonds. Techniquement, chaque page redéfinit les variables CSS du thème (`[data-pf="rose"]`…) : toute l'interface suit, y compris le logo, la barre d'état du téléphone et la barre de navigation (chaque onglet porte sa couleur, le bouton `+` est un dégradé rose → violet → bleu).

### Projet week-end
Nouvel onglet **Week-end** dans Projets & Défis, avec les mêmes détails que le voyage : destination, départ, durée, voyageurs, postes prévu vs réel, envies sur place, budget ÷ mois jusqu'au départ, jauge et versements. La répartition du mois a une ligne « Week-end » dédiée. Saisie rapide : « j'ai mis 40 € de côté pour le week-end ».

### Dépenses à prévoir (factures en attente, achats prévus)
Carte **À prévoir** dans Accueil → Revenus & charges : libellé, montant, jour, type (facture en attente / achat prévu / autre) et mois (ce mois-ci, mois prochain, +2, +3). Elles sont déduites du mois choisi dans la cascade, apparaissent dans le calendrier à leur date et se cochent une fois réglées.
`Reste à répartir = Revenus − (Fixes + Dettes + Provisions ÷ 12 + Cadeaux ÷ 12 + Dépenses prévues + Habitudes)`
Saisie rapide : « facture EDF en attente 120 € le mois prochain ».

### Le mois prochain, visible à l'avance
- Carte **Aperçu du mois prochain** sur l'Accueil : salaire prévu, charges fixes, crédits (avec les crédits qui se terminent), dépenses prévues, provisions, habitudes, reste à répartir prévu, et la liste datée des échéances.
- En ouvrant un mois futur, la cascade et la photo de situation sont calculées en **prévision** à partir du dernier salaire connu (badge « Prévision »), avec toutes les charges fixes déjà affichées.

---

## 9. Refonte v2 « Cahier Budget Serein »

### Palette relevée sur le PDF
Chaque page du cahier a été échantillonnée (fond, panneau, filet d'accent). Les tons « boutons » et « libellés » sont dérivés de chaque accent en gardant sa teinte, avec un contraste ≥ 4,5:1 (texte blanc sur bouton) et ≥ 6,5:1 (libellés sur le fond). Encre du cahier : `#4A3F55`. Titres en **Poppins** (police du cahier), chiffres en Plus Jakarta Sans à chiffres tabulaires.

| Teinte | Fond | Panneau | Accent | Bouton | Libellé |
|---|---|---|---|---|---|
| Jaune crème | `#FFFAE8` | `#F6F0CC` | `#F0D27E` | `#8E7121` | `#6F581A` |
| Pêche | `#FFF3EC` | `#FCDECC` | `#F6B49C` | `#B95936` | `#8C4329` |
| Bleu ciel | `#EEF6FC` | `#D8EAF6` | `#9CC6EA` | `#3A78AE` | `#2C5B84` |
| Abricot | `#FFF4E8` | `#F6E4CC` | `#F0B478` | `#A46629` | `#7B4D1F` |
| Menthe | `#EEF9F4` | `#D8F0E4` | `#9CD8C0` | `#358263` | `#29634C` |
| Mauve | `#FBF1F8` | `#EADEEA` | `#D29CC6` | `#B1529C` | `#853C75` |
| Turquoise | `#EDF8F8` | `#D2EAEA` | `#8ACCCC` | `#347F7F` | `#276060` |
| Lavande | `#F7F0FC` | `#EADEF0` | `#C6A8DE` | `#935EBD` | `#713F9A` |
| Pervenche | `#F1F3FD` | `#D8DEF6` | `#A8B4EA` | `#5E70C2` | `#3E51A4` |
| Rose | `#FFF1F4` | `#F6DEE4` | `#E4A2B4` | `#C14E6D` | `#973550` |
| Vert sauge | `#F3F8EE` | `#E4EAD8` | `#AECC9C` | `#587F41` | `#436032` |
| Corail | `#FFF0F0` | `#F6D2D2` | `#F09C9C` | `#C44E4E` | `#9A3333` |

### Les 16 parties du cahier dans l'application

| # | Page du cahier (intitulé exact) | Où | Couleur (comme le PDF) |
|---|---|---|---|
| 1 | Mon point de départ — « Pas de jugement : juste une photo de ma situation aujourd'hui » | Accueil | Jaune crème |
| 2 | Comment utiliser ce cahier (4 étapes) & Mes 4 objectifs (« Pour le… ») | Accueil | Pêche ; objectifs rose / bleu / vert / mauve |
| 3 | Dépenses fixes & abonnements — Dépense fixe / Montant / Jour du mois / Total mensuel ; Abonnement / Prix / Renouvellement / Garder ? | Accueil | Bleu ciel |
| 4 | Mes dépenses annuelles — Dépense / Montant / Échéance / Par mois ; Total annuel ; total ÷ 12 | Accueil | Abricot |
| 5 | Budget courses — Par semaine / Par mois ; Mois / Prévu / Dépensé / Écart ; Mes astuces | Accueil | Menthe |
| 6 | Budget cadeaux & fêtes — Occasion / Personne, Date, Budget, Dépensé ; Total de l'année ; ÷ 12 | Accueil | Mauve |
| 7 | Mon projet voyage — Destination, Départ, Durée, Voyageurs ; Poste Prévu / Réel ; Combien mettre de côté ? ; Ma jauge d'épargne ; Mes envies sur place (+ Week-end) | Projets & Défis | Turquoise (week-end : abricot) |
| 8 | Mon projet d'épargne ×4 — Mon projet, Objectif, Pour le, À mettre de côté par mois, Ma jauge, Date / Versement / Total épargné, Pourquoi ce projet compte pour moi | Projets & Défis | Projets 1–4 : lavande, bleu ciel, pervenche, mauve |
| 9 | Mon fonds d'urgence — Dépenses essentielles × mois = Mon objectif de sécurité ; Ma jauge ; Date / Versement / Total épargné | Projets & Défis | Rose |
| 10 | Défi des 100 cases — Chaque case vaut ; grille 1–100 ; Total à la dernière case : 100 × … | Projets & Défis | Menthe |
| 11 | Mes dettes & remboursements — Dette / Total / Mensualité / Reste dû / Fin ; Ma petite victoire du mois | Accueil | Vert sauge |
| 12 | Mois n° 1 à 12 & Suivi des dépenses — Mois de ; Mes revenus ; Mes dépenses fixes (payé) ; Épargne du mois (Projet / Montant) ; Total revenus / Total dépenses / Reste du mois ; Date / Description / Catégorie / Montant ; Bilan du mois ; la phrase du mois | Bilan & Règles IA | Mois 1→12 : rose, lavande, menthe, pêche, bleu ciel, jaune, corail, pervenche, sauge, abricot, mauve, turquoise |
| 13 | Mon bilan de l'année — Mois / Revenus / Dépenses / Épargné ; Total épargné sur l'année | Bilan & Règles IA | Jaune crème |
| 14 | Mes victoires financières — liste à cocher | Bilan & Règles IA | Lavande |
| 15 | Avant d'acheter… — Mon envie / Prix / J'y repense le / Décision | Projets & Défis | Mauve |
| 16 | Notes — page lignée | Bilan & Règles IA | Menthe |

Pages propres à l'application, conservées : Répartir mon reste à vivre (pervenche), Calendrier financier (bleu ciel), Règles IA (pervenche), Compte (pêche), page d'installation (turquoise). « Ma jauge » reprend la rangée de ronds du cahier (20 ronds, repères 25 / 50 / 75 / 100 %). « Mois n° 1 » = premier mois du cahier de l'utilisateur ; la numérotation repart à 1 après le 12ᵉ mois.

### Calcul automatique
Inchangé et toujours déterministe : toute saisie (salaire, dépense fixe, dette, dépense annuelle, cadeau, habitude) relance la cascade, les lissages ÷ 12, les échéanciers et le reste à vivre (30 tests).

### Plan de mise à jour de l'application déjà installée
1. **Données locales** (budgets enregistrés sur les téléphones) : `normalizeState()` complète les anciennes sauvegardes au chargement (4 objectifs vides, notes, astuces courses, « Mois n° 1 », bilan du mois, renouvellement, type de voyage). Rien n'est perdu.
2. **Supabase** (quand les comptes seront branchés) : exécuter une fois `supabase/migrations/20261215_cahier_budget_serein.sql` (idempotent, sans suppression). Une base neuve utilise directement `supabase/schema.sql`. Les sauvegardes envoient `defaultToNull: false` : une colonne absente prend sa valeur par défaut.
3. **Publication** : `git push` sur `main` → le workflow GitHub teste, construit et publie sur la branche `gh-pages`.
   ```bash
   npm test && npm run build:pages   # vérification locale
   git add -A && git commit -m "v2 Cahier Budget Serein"
   git push origin main              # publication automatique (≈ 2 min)
   ```
4. **Téléphones** : le service worker passe en `pfb-v3` ; les pages sont chargées « réseau d'abord », donc l'app installée affiche la nouvelle version à sa prochaine ouverture, sans réinstallation.

## 10. Mise à jour v2.1 : menu principal & une couleur par carte

### Écran d'ouverture
À chaque lancement (icône, QR code, lien), l'application s'ouvre sur le **menu principal** : 6 cartes pastel en grille 2 colonnes × 3 lignes sur un fond crème `#F7F2E7`. Les cartes ont des coins arrondis (22 px), une bordure nette de 2,5 px et une arête 3D. Le sélecteur de mois au-dessus permet de voir le mois prochain à l'avance, en prévision. Sous la grille, on trouve les messages du mois et « Mon cahier », avec des liens vers les autres pages : point de départ, 4 objectifs, suivi du mois n°, calendrier, avant d'acheter, défi, bilan, victoires.

| Carte | Fond | Bordure | Bouton | Libellé | Montant | Page ouverte |
|---|---|---|---|---|---|---|
| Revenus du mois | `#D9F2DE` | `#9ED8AC` | `#358448` | `#23572F` | `#16361D` | Mes revenus (salaire, primes, jour de paie, revenus de l'année) |
| Dépenses fixes | `#D8ECFA` | `#9AC9F2` | `#3479B4` | `#1E4F79` | `#13314C` | Fixes & abonnements · Annuelles ÷ 12 · Cadeaux & fêtes ÷ 12 · Factures & achats prévus |
| Dépenses variables | `#FAF2C8` | `#E8D67A` | `#847526` | `#5B5017` | `#3B340F` | Suivi des dépenses · Courses & habitudes · Mes enveloppes |
| Épargne actuelle | `#FDE4CE` | `#F3BD8E` | `#A46630` | `#6C411B` | `#432811` | Mon projet d'épargne · Fonds d'urgence · Voyage & week-end · Défi des 100 cases · Avant d'acheter… |
| Dettes à rembourser | `#E6DDFB` | `#BEB0EC` | `#7C62D1` | `#4B2CB1` | `#2D1A69` | Mes dettes & remboursements |
| Reste à vivre | `#FADCE8` | `#EC9EC0` | `#C8427D` | `#86214D` | `#51142E` | Synthèse (cascade) · Répartir · Calendrier |

Les fonds et bordures sont exactement ceux de la maquette. Les tons bouton, libellé et montant sont dérivés de la bordure en gardant sa teinte : texte blanc sur bouton ≥ 4,6:1, libellé sur pastel ≥ 7:1, montant sur pastel ≥ 11:1.

### Règle « mêmes couleurs partout »
- La page ouverte commence par un **bandeau qui reprend la carte** : même fond, même bordure, même arête. Il contient le bouton « ← Menu », le montant, la ligne d'explication et le détail du calcul en pastilles.
- Le **verrou de couleur** (`ThemeLock`, `src/lib/themes.ts`) recolore tout ce que contient la page : fond, cartes internes, en-têtes de tableau, onglets, pastilles, bordures, boutons, jauges.
- Les **onglets liés** prennent la même couleur que la carte. « Calendrier » dans la barre du bas ouvre l'univers rose. « Projets & Défis » ouvre l'univers pêche.
- Les pages hors des 6 catégories gardent leur couleur du cahier : objectifs, Mois n° 1 à 12, bilan, victoires, notes, règles IA, compte.

### Calculs (inchangés, tout part de la cascade)
`mainMenu(computeMonth(…))` dans `finance-engine.ts` :
- Dépenses fixes = fixes + annuel ÷ 12 + cadeaux ÷ 12 (+ factures et achats prévus du mois)
- **Reste à vivre = Revenus − Dépenses fixes − Mensualités des dettes**. Exemple de la maquette : 1 500,00 − 357,99 − 314,00 = **828,01 €** (vérifié par un test).
- Dépenses variables = habitudes pré-réservées + enveloppes ; « dépensé » = journal du mois
- Encore disponible = Reste à vivre − dépensé (affiché sur la carte rose dès la première dépense)
- Épargne actuelle = fonds d'urgence + projets + voyages + défi des 100 cases
- Mois futur ou salaire pas encore saisi : prévision avec le dernier salaire connu

Toute saisie met à jour les 6 cartes et les pages, quelle qu'en soit la source : formulaire, bouton + ou IA (33 tests).

### Navigation
- La route est stockée dans l'adresse : `#fixes/annuelles`, `#reste/calendrier`… (`src/lib/routes.ts`).
- Ouvrir une carte ajoute une entrée d'historique. Le bouton **Retour** du téléphone ramène donc au menu, puis ferme l'app. Changer d'onglet ne crée pas d'entrée.
- Les raccourcis de l'icône (`?view=calendrier`, `?action=envie`, `?action=saisie`) ouvrent leur page par-dessus le menu.

### Fichiers modifiés
- Nouveaux : `src/lib/routes.ts`, `src/components/views/MainMenu.tsx`, `src/components/views/UniversePage.tsx`
- Modifiés : `src/lib/themes.ts` (6 univers + crème + verrou), `src/app/globals.css` (variables `[data-pf=…]`, `.carte-menu`), `src/components/PetitFuteBudgetApp.tsx` (routage, barre du bas), `HomeView.tsx` (Mon point de départ / Synthèse), `ProjectsView.tsx`, `ReviewView.tsx`, `shared.tsx`, `finance-engine.ts` (`mainMenu`), `public/manifest.json` (couleurs crème, captures), `public/sw.js` (`pfb-v4`)

### Appliquer la mise à jour
Aucune migration de données : le schéma et les sauvegardes sont inchangés.
```bash
npm test && npm run build:pages   # 33 tests + build statique
git add -A && git commit -m "v2.1 Menu principal"
git push origin main              # GitHub Actions publie sur gh-pages (≈ 2 min)
```
Sur les téléphones, le service worker passe en `pfb-v4`. L'app installée s'ouvre sur le menu dès sa prochaine ouverture, sans réinstallation.

## 11. v2.2 : démarrage sans blocage & QR codes uniques (espace gérante)

### Démarrage sans blocage
- **Garde-fou** (`src/lib/boot-guard.ts`) : ce script est placé dans la page et s'exécute avant React. Il agit si un fichier de l'app ne se charge pas, ou si rien ne s'affiche en 12 s.
  1. Il répare une fois automatiquement : il retire le service worker et ses caches, puis recharge la page.
  2. Si le problème continue, il affiche une carte « Réparer l'app / Réessayer » avec le détail de l'erreur.
  3. Le budget enregistré sur le téléphone (localStorage) n'est **jamais** effacé.
- **Service worker `pfb-v5`** : il ne garde en cache que les réponses correctes (200). Un fichier manquant pendant une mise à jour ne peut donc plus bloquer l'app au démarrage. Le service worker est vérifié à chaque ouverture (`updateViaCache: "none"`).

### QR codes uniques
Une fonction serveur gère tout le cycle d'un code :
1. **Création** : la gérante crée un code pour une personne précise (nom, contact, note de paiement). Le QR code ouvre l'app avec le code déjà rempli : `…/petit-fute-budget/?code=PFB-XXXX-XXXX`.
2. **Activation** : le code s'active **une seule fois**, sur le compte (e-mail) qui l'utilise. La personne peut ensuite se connecter sur tous ses téléphones sans code.
3. **Partage** : si quelqu'un d'autre utilise le même code, l'app répond « déjà activé par une autre personne ».
4. **Suivi** : la gérante voit qui a activé le code, avec quel e-mail, quand, et la dernière visite.
5. **Contrôle** : elle peut **désactiver** un code (la personne perd l'accès, sans que ses données soient effacées), le **réactiver** ou le **libérer** (en cas de changement de compte).

Sécurité :
- Sans accès valide, la RLS bloque la lecture et l'écriture du budget.
- Alphabet sans I, O, 0, 1 : 32⁸ codes possibles. Au-delà de 10 essais ratés en une heure, le compte est bloqué pour une heure.
- La table des codes n'est lisible que par la gérante. Toute modification passe par des fonctions `security definer`.

**Devenir gérante** : la gérante ouvre une seule fois son **lien « clé gérante »** (`?gerante=GERANTE-…`) depuis son compte. La clé ne sert qu'une fois, et seule son empreinte SHA-256 est dans le dépôt (`admin_keys`).

**Le budget déjà sur le téléphone est conservé** : à la première connexion à un compte vide, il est transféré automatiquement dans le compte.

Fichiers :
- `supabase/migrations/20261217_codes_acces.sql`, repris à la fin de `schema.sql`
- `src/lib/access.ts`, `src/components/views/GerantePage.tsx`
- Écrans « Active ton accès » et « Nouveau mot de passe », et bandeaux « code reçu » / « clé gérante reçue » dans `PetitFuteBudgetApp.tsx`

Tests :
- 38 tests unitaires.
- 25 + 7 scénarios SQL sur PostgreSQL : activation unique, partage refusé, anti-devinette, désactivation, RLS, clé gérante.
- Parcours complet dans le navigateur, sur un serveur de test qui exécute les vraies fonctions SQL :
  1. Justine ouvre son lien, crée son compte et garde son budget.
  2. Elle crée un code.
  3. Marie l'active, son budget passe en ligne.
  4. Paul est refusé.
  5. Désactivation puis réactivation.
  6. Marie se connecte sur un 2ᵉ téléphone.

### Mise en route des comptes (une seule fois, par la personne qui héberge)
1. Créer un projet gratuit sur supabase.com. Dans **Project Settings → API**, copier la *Project URL* et la clé *publishable* (`sb_publishable_…`).
2. Dans **SQL Editor**, coller tout `supabase/schema.sql`, puis **Run**.
3. Dans **Authentication** :
   - **Sign In / Providers** : Email activé, *Allow anonymous sign-ins* désactivé. Désactiver aussi **Confirm email** tant qu'aucun SMTP n'est configuré : l'envoi d'e-mails intégré de Supabase est réservé à l'équipe du projet.
   - **URL Configuration** : *Site URL* = `https://kabeyneserge-debug.github.io/petit-fute-budget/`. Dans *Redirect URLs*, ajouter la même adresse suivie de `**`.
4. Dans GitHub, ouvrir le dépôt → **Settings → Secrets and variables → Actions → Variables**. Créer `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY`, puis relancer « Publier sur GitHub Pages ». La clé publishable peut aussi être écrite dans `.env.production` : elle est publique par conception, la RLS protège les données.
5. Envoyer à Justine son lien « clé gérante ». Elle l'ouvre sur son téléphone et crée son compte : son budget est conservé et l'espace gérante s'ouvre.

## 12. v2.3 : autant de projets d'épargne qu'on veut (21/12/2026)
- La page « Mon projet d'épargne » n'est plus limitée à 4 projets. Un bouton **+ Ajouter un projet** suit le dernier projet. Chaque pastille montre le numéro, le nom et le pourcentage atteint.
- Tous les projets sont pris en compte partout : épargne actuelle, répartition, calendrier, bilan et assistant IA.
- La seule limite est un garde-fou de 50 projets. Côté Supabase, `migrations/20261221_projets_illimites.sql` remplace l'ancienne limite de 4, déjà corrigée dans `schema.sql`.
- Aucune migration de données : les projets déjà saisis restent en place (40 tests).

## 13. v2.4 : relevé PDF du mois (23/12/2026)
- **Mon relevé du mois** (onglet « Relevé PDF » dans Bilan & Règles IA) est disponible pour **n'importe quel mois, à tout moment** : on change de mois avec les flèches.
- **Accès** :
  - le lien « Relevé PDF du mois » sur le menu ;
  - le bouton « Relevé PDF de ce mois » en bas du suivi mensuel ;
  - le bouton « Relevé PDF des dépenses du mois » dans Dépenses variables ;
  - un rappel sur le menu du 1ᵉʳ au 10 de chaque mois : « Ton relevé de … est prêt ».
- **4 options** :
  1. **Télécharger le PDF**, rangé dans les fichiers du téléphone sous le nom `Releve-Petit-Fute-Budget-AAAA-MM.pdf`.
  2. **Envoyer…** : la feuille de partage du téléphone, avec le PDF joint (WhatsApp, SMS, Gmail, Drive…).
  3. **Envoyer par e-mail** : le PDF en pièce jointe. Sur un ordinateur sans partage de fichiers, le PDF est téléchargé et un e-mail prérempli s'ouvre.
  4. **Imprimer** : seul le relevé sort, en A4 et en couleurs. Sur téléphone, le même écran propose « Enregistrer en PDF ».
- **Contenu**, avec les couleurs des cartes du menu :
  - la photo du mois (les 6 cartes), le bilan du mois et le calcul du reste à vivre ;
  - les revenus, les dépenses fixes et abonnements (payé oui/non), les dépenses annuelles ÷ 12, les cadeaux ÷ 12, les factures et achats prévus, les dettes ;
  - **toutes les dépenses notées** (date, description, catégorie, montant), les dépenses par catégorie et les enveloppes ;
  - l'épargne du mois, la petite victoire et le bilan écrit.
- Le PDF est fabriqué **dans le téléphone** avec jsPDF, chargé seulement à la demande. Aucune donnée n'est envoyée à un serveur.
- Fichiers ajoutés : `src/lib/monthly-statement.ts` (données, fonction pure et testée), `src/lib/monthly-pdf.ts` (PDF), `src/components/views/RelevePage.tsx` (page, aperçu, impression) et `src/lib/menu-cards.ts`.
- Tests : 46 tests unitaires, plus un essai complet dans le navigateur : téléchargement, partage, e-mail, impression et rappel du début de mois.

## 14. v2.5 : QR codes uniques par téléphone, sans compte (23/12/2026)
- **Serveur** : projet Supabase `petit-fute-budget` (Paris, gratuit, réf. `skstoumfxbqmlxngxuof`). Il contient :
  - les tables `pfb_*` et les fonctions SQL `pfb_*` (`migrations/20261223_codes_par_telephone.sql`) ;
  - la fonction Edge `pfb-licence` (`supabase/functions/pfb-licence`).
  Les tables et fonctions ne sont pas exposées à Internet : seule la fonction Edge les appelle, avec la clé service.
- **Principe** : chaque téléphone a un identifiant aléatoire, gardé dans l'app. Un code `PFB-XXXX-XXXX` ne s'active qu'**une fois, sur un seul téléphone**. Le même code sur un autre téléphone est refusé. Au-delà de 10 essais ratés, le téléphone est bloqué pendant une heure. **Les budgets restent dans les téléphones.**
- **iPhone** : l'app installée ne partage pas la mémoire de Safari. Le code peut donc passer **une fois** de Safari à l'app installée, dans les 7 jours.
- **Téléphones qui utilisaient déjà l'app** (budget enregistré avant cette mise à jour) : ils gardent leur accès sans code.
- **Gérante** : elle ouvre une fois son lien « clé gérante » (`?gerante=…`), ou tape sa clé dans Bilan → Compte → Accès gérante, sur 3 appareils au maximum. L'**Espace gérante** apparaît alors sur son menu. Elle peut :
  - créer un QR code par personne (nom, contact, note) ;
  - le partager, le copier ou l'imprimer, avec le tutoriel d'installation sous le QR ;
  - voir qui l'a activé (type d'appareil, date, dernière ouverture) ;
  - désactiver, réactiver ou libérer un code.
- Nouvelle clé gérante (si besoin), à exécuter dans le SQL Editor :
  `insert into public.pfb_admin_keys(key_hash, label) values (encode(sha256(convert_to('GERANTEXXXXXXXXXXXXXXXX','UTF8')),'hex'), 'Prénom');`
- Planche de codes sans nom, créée par le développeur :
  `insert into public.pfb_codes(code, buyer_name, note, created_by) select public.pfb_nouveau_code(), 'Carte ' || lpad(n::text, 2, '0'), 'Planche du …', 'développeur' from generate_series(1, 10) n;`
- Tests : scénarios SQL (activation unique, transfert iPhone, refus, désactivation, droits) et parcours complet dans le navigateur (8 scénarios).
