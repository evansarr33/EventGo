# Notice de mise en service — EventGo

## 1. Présentation générale
- **Nom du projet** : EventGo — "Le goût du voyage partagé".
- **Objectif** : proposer un catalogue d'événements au départ de Bordeaux, collecter des pré-inscriptions avec options et déclencher le paiement lorsque le seuil minimum est atteint.
- **Périmètre couvert** :
  - Front client (catalogue, filtres, fiche/modale de pré-inscription avec calcul tarifaire et Turnstile).
  - Back-office admin (dashboard KPI, CRUD événements, suivi des pré-inscriptions, export CSV, confirmation de seuil).
  - Routes API (pré-inscription, gestion événements admin, confirmation seuil, webhook Stripe, export CSV).
  - Utilitaires partagés (Supabase, Stripe, emails, pricing, validation Zod).

## 2. Stack & architecture
- **Framework** : Next.js 13+ (app router) avec TypeScript.
- **UI** : Tailwind CSS + shadcn/ui.
- **Base de données & Auth** : Supabase (Postgres + policies RLS à configurer).
- **Paiement** : Stripe Checkout / Payment Link (confirmation post-webhook).
- **Emails** : Resend (par défaut) ou SMTP compatible (via `lib/emails.ts`).
- **Anti-spam** : Cloudflare Turnstile (composant `components/turnstile-widget.tsx`).
- **Organisation du code** :
  - `app/` : routes publiques, admin et API.
  - `components/` : catalogue client, formulaire pré-inscription, UI admin.
  - `lib/` : intégrations (Supabase, Stripe, email), logique métier (pricing, validation, CSV).
  - `docs/technical-brief.md` : cahier des charges détaillé.

## 3. Fonctionnalités principales
### 3.1 Interface client
- Catalogue filtrable (catégorie, transport, date) avec cartes évènement, barre de progression min/max et prix "à partir de".
- Modal de pré-inscription multi-étapes :
  - Choix plan (billet seul / transport / pack).
  - Sélection transport + point de ramassage.
  - Gestion add-ons, quantité et consentement de recontact.
  - Calcul prix estimé par personne et total, enregistrement Supabase (`status = pending`).
- Anti-spam via Turnstile + email d'accusé de réception.

### 3.2 Interface admin
- Authentification Supabase email/mot de passe.
- Dashboard KPI : liste des événements avec min/max, pré-inscrits, avancement, statut.
- Formulaire CRUD évènement (données générales, transports, add-ons, points de ramassage, publication).
- Tableau pré-inscriptions : filtres, actions (invitation à payer, rappel, annulation, export CSV).
- Action "Déclarer min atteint" déclenchant invitations Stripe + emails.

### 3.3 API & automatisations
- `POST /api/pre-register` : validation Zod, calcul montant, enregistrement Supabase, email accusé.
- `POST /api/admin/events` & `PATCH /api/admin/events/:id` : gestion CRUD.
- `POST /api/admin/events/:id/confirm-threshold` : passage en statut `confirmed`, génération Payment Intent, email invitation à payer.
- `POST /api/stripe/webhook` : mise à jour statuts (`paid`), verrouillage quotas.
- `GET /api/admin/export` : génération CSV des pré-inscriptions.

## 4. Pré-requis & configuration
1. **Variables d'environnement** (`.env.local`) :
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - `SUPABASE_SERVICE_ROLE_KEY` (pour routes server).
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
   - `RESEND_API_KEY` ou configuration SMTP équivalente.
   - `DEFAULT_FROM_EMAIL`, `APP_BASE_URL`.
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` (si activation anti-spam).
2. **Supabase** :
   - Créer les tables décrites dans `docs/technical-brief.md` (événements, transports, points, add-ons, pré-inscriptions).
   - Activer RLS + policies (client restreint à ses enregistrements, admins via role/service key).
   - Mettre en place triggers `updated_at` si nécessaire.
3. **Stripe** :
   - Configurer produit/taxes si besoin.
   - Créer le webhook `checkout.session.completed` → `/api/stripe/webhook`.
4. **Emails** :
   - Configurer domaine expéditeur Resend/SMTP.
   - Adapter templates HTML si charte graphique spécifique.
5. **Turnstile** :
   - Obtenir site/secret keys et les renseigner (sinon désactiver le composant côté front et la vérification API).
6. **Dépendances** :
   - `npm install` (vérifier accès au registre npm pour packages shadcn/ui et Supabase — échec 403 lors du précédent essai, à corriger côté réseau/proxy ou en configurant `.npmrc`).

## 5. Ce qui reste à finaliser pour une mise en production opérationnelle
- [ ] **Migration automatisée Supabase** : fournir scripts SQL/migrations dans le repo (actuellement seulement documentées).
- [ ] **Policies RLS** : implémenter et tester les policies (non livrées dans le code).
- [ ] **Gestion des secrets** : ajouter exemples `.env.example` + instructions CI/CD.
- [ ] **Tests automatisés** : aucun test unitaire/e2e n'est présent ; ajouter tests critiques (pricing, API, flux paiement).
- [ ] **Gestion erreurs Stripe** : prévoir replays et notifications en cas d'échec webhook.
- [ ] **Gestion contenu emails** : personnaliser templates et traductions, ajouter fallback plaintext.
- [ ] **Monitoring/Logging** : connecter Sentry/logging pour suivre les erreurs serveur/API.
- [ ] **CI/CD** : mettre en place pipeline (lint, build, tests) et déploiement automatisé (Vercel/Netlify).
- [ ] **Anti-spam** : confirmer intégration Turnstile côté backend (clé secrète non fournie → la validation est actuellement neutre si variable absente, à sécuriser).
- [ ] **Données démo** : prévoir seed (évènements d'exemple) pour tests/recette.
- [ ] **Accessibilité & i18n** : audit a11y + support multilingue si requis.

## 6. Procédure de démarrage (rappel)
1. Copier `.env.local.example` (à créer) vers `.env.local` et renseigner les secrets.
2. Installer les dépendances (`npm install`).
3. Lancer Supabase migrations ou exécuter le script SQL fourni dans `docs/technical-brief.md`.
4. Démarrer le serveur de dev : `npm run dev` puis accéder à `http://localhost:3000` (front) et `/admin` (back-office).
5. Créer un compte admin via Supabase (table `auth.users` + rôle) ou script dédié.
6. Tester le flux complet : pré-inscription → confirmation admin → paiement Stripe → webhook.

## 7. Support & références
- Cahier des charges : `docs/technical-brief.md`.
- README projet : instructions générales, structure et commandes.
- Stack support :
  - Supabase docs : <https://supabase.com/docs>
  - Stripe Checkout : <https://stripe.com/docs/payments/checkout>
  - Resend : <https://resend.com/docs>
  - Cloudflare Turnstile : <https://developers.cloudflare.com/turnstile/>

---
Ce document récapitule l'état du projet et les actions nécessaires pour rendre EventGo pleinement exploitable en production.
