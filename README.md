# EventGo — Le goût du voyage partagé

Projet front-end HTML/JS déployé sur Vercel, entièrement connecté à Supabase pour gérer en direct les évènements, les pré-inscriptions et l’espace d’administration décrits dans le brief produit.

## Structure du projet

```
EventGo/
├── public/
│   ├── index.html          # Catalogue public avec filtres et modal de pré-inscription
│   ├── admin.html          # Back-office connecté (auth Supabase, dashboard, exports)
│   └── assets/
│       ├── css/styles.css  # Design system minimal inspiré du brief (cards, boutons, tableaux)
│       └── js/
│           ├── supabaseClient.js # Client Supabase mutualisé (createClient via CDN)
│           ├── settings.js       # Paramètres statiques (deadline, contact, clé Stripe publique)
│           ├── main.js           # Logique catalogue : filtres, modal, calculs de prix, appels Supabase
│           └── admin.js          # Back-office connecté : Auth Supabase, CRUD complet, exports CSV
├── notice.md               # Synthèse des fonctionnalités et TODO restants
├── README.md               # Ce document
└── vercel.json             # Configuration Vercel (build désactivé, redirection /admin)
```

Toujours aucune dépendance NPM : tout est piloté côté navigateur avec des modules ES importés depuis `esm.sh`. Le projet se déploie en mode « Static HTML » sur Vercel.

## Fonctionnalités couvertes

### Côté client

- Chargement des évènements Supabase (`events` + `event_transports`, `pickup_points`, `event_addons`).
- Filtres instantanés (recherche, catégorie, transport, date minimale) appliqués sur les données chargées.
- Cartes affichant image, ville, date, min/max, progression vers le seuil et places restantes calculées avec les pré-inscriptions Supabase.
- Modal de pré-inscription (plan, transport, ramassage, add-ons) avec calcul automatique du prix estimé.
- Contrôle hCaptcha obligatoire avant soumission (token vérifié côté client, en attente de validation serveur).
- Enregistrement des pré-inscriptions directement dans la table `pre_registrations` (statut `pending`).

### Côté admin

- Authentification réelle via Supabase Auth (email / mot de passe). Créez votre compte admin dans Supabase pour accéder à l’interface.
- Dashboard alimenté par Supabase : progression min/max, statut (brouillon, publié, confirmé, clôturé) et bouton « Seuil atteint ».
- Formulaire complet d’édition / création d’évènements (base, statut, image) + gestion des transports, pick-up et add-ons.
- Actions rapides : publier, clore, dupliquer (en copiant les relations) et supprimer un évènement.
- Tableau des pré-inscriptions Supabase avec mise à jour du statut (pending, invited_to_pay, paid, cancelled) et export CSV côté client.
- Bouton « Seuil atteint » qui bascule l’évènement en `confirmed` et fait passer toutes les pré-inscriptions `pending` en `invited_to_pay`.

## Paramétrage Supabase

Le client Supabase (`supabaseClient.js`) est initialisé avec l’URL et la clé anonyme fournie :

```
URL : https://urltmkpwuqzwgngtuqvl.supabase.co
Anon : eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Pour l’environnement de production, définissez vos propres variables (via un proxy Vercel si nécessaire) et adaptez le fichier si vous changez d’instance Supabase.

### RLS et comptes admin

- Créez vos utilisateurs admin directement dans Supabase Auth (email / mot de passe).
- Les politiques RLS doivent autoriser les profils admin à lire/écrire sur `events`, `event_transports`, `pickup_points`, `event_addons`, `pre_registrations`.
- Les utilisateurs publics (non authentifiés) doivent avoir une policy `insert` restreinte pour `pre_registrations` (validation sur l’email / captcha côté serveur à prévoir).

## Limitations connues

- **Vérification hCaptcha côté serveur manquante** : ajouter l’appel `https://hcaptcha.com/siteverify` avec la clé secrète avant insertion définitive.
- **Stripe & emails toujours non intégrés** : la logique `confirm-threshold` ne génère pas encore de PaymentIntent ni d’emails.
- **Absence de validations serveur** : le front effectue les vérifications de base, mais il reste à sécuriser les endpoints Supabase (Zod/Valibot côté API ou Postgres CHECK).
- **Pas de verrouillage automatique `maxSeats`** : l’agrégation est calculée côté client ; prévoir une fonction SQL / trigger pour bloquer les dépassements lors des paiements.

## Déploiement sur Vercel

1. Importez ce dépôt dans un nouveau projet Vercel.
2. La présence de `vercel.json` désactive automatiquement `npm install`/`npm run build` et indique que la sortie se trouve dans `public/`.
3. Déployez : Vercel expose `index.html`, `admin.html` et l’ensemble du dossier `assets/`. L’URL `/admin` est réécrite vers `/admin.html`.

## Étapes suivantes pour passer en production

- Déployer une API (Next.js, Supabase Functions ou autre) qui :
  - vérifie hCaptcha côté serveur,
  - recalcule le montant Stripe,
  - envoie les emails transactionnels via Resend/SMTP.
- Renforcer les politiques RLS pour séparer clients, admins et éventuels opérateurs à droits restreints.
- Connecter Stripe (Checkout/Payment Links) + webhook pour basculer automatiquement les statuts en `paid`.
- Mettre en place un système de logs/audit (Sentry, table `audit_logs`) pour tracer les actions back-office.
- Ajouter les KPI avancés (CA estimé vs payé, taux de conversion) et les exports filtrés par statut.

## Licence

© 2024 EventGo — Prototype interne. Tous droits réservés.
