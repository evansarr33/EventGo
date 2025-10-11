# EventGo — Le goût du voyage partagé

Projet front-end HTML/JS déployé sur Vercel, entièrement connecté à Supabase pour gérer en direct les évènements, les pré-inscriptions et l’espace d’administration décrits dans le brief produit.

## Structure du projet

```
EventGo/
├── public/
│   ├── index.html          # Catalogue public avec filtres et modal de pré-inscription
│   ├── admin.html          # Back-office connecté (auth Supabase, dashboard, exports)
│   ├── experiences.html    # Page « Expériences » avec filtre avancé et stats globales
│   ├── comment-ca-marche.html # Parcours détaillé & FAQ
│   ├── entreprises.html    # Offre B2B / CE / agences
│   ├── contact.html        # Formulaire de mise en relation + programme partenaires
│   └── suivi.html          # Suivi client (statut des pré-inscriptions)
│   └── assets/
│       ├── css/styles.css  # Design system minimal inspiré du brief (cards, boutons, tableaux)
│       └── js/
│           ├── supabaseClient.js # Client Supabase mutualisé (createClient via CDN)
│           ├── settings.js       # Paramètres statiques (deadline, contact, clé Stripe publique)
│           ├── main.js           # Logique catalogue : filtres, modal, calculs de prix, appels Supabase
│           ├── admin.js          # Back-office connecté : Auth Supabase, CRUD complet, exports CSV
│           ├── experiences.js    # Catalogue secondaire filtré + statistiques globales
│           ├── tracking.js       # Page de suivi client (lookup Supabase + timeline)
│           ├── contact.js        # Traitement du formulaire de contact côté navigateur
│           └── site.js           # Comportements communs (navigation responsive, liens actifs)
├── notice.md               # Synthèse des fonctionnalités et TODO restants
├── README.md               # Ce document
└── vercel.json             # Configuration Vercel (build désactivé, redirection /admin)
```

Toujours aucune dépendance NPM : tout est piloté côté navigateur avec des modules ES importés depuis `esm.sh`. Le projet se déploie en mode « Static HTML » sur Vercel.

## Fonctionnalités couvertes

### Côté client

- Navigation unifiée (menu desktop + burger mobile) reliant toutes les rubriques clés : catalogue, expériences, fonctionnement, offres entreprises, contact et suivi client.
- Page d’accueil premium (hero gradient, statistiques live, témoignages, CTA suivi) avec filtres instantanés connectés à Supabase.
- Cartes évènementielles multi-jours : affichage des dates « Du… au… », progression vers le seuil, places restantes et timeline des nuitées/add-ons.
- Modal de pré-inscription retravaillée (double colonne) regroupant plans, transports, ramassages, nuitées et add-ons, avec récapitulatif dynamique.
- Contrôle hCaptcha obligatoire avant soumission (token stocké pour vérification serveur) et message préparant la redirection Stripe.
- Écriture directe dans `pre_registrations` (statut `pending`), retour de référence dossier et rafraîchissement des jauges pour refléter la progression en temps réel.
- Page « Expériences » dédiée : filtres catégorie/durée/mot-clé, statistiques globales (nuitées, transports) et redirection profonde vers le catalogue principal.
- Page « Comment ça marche » : timeline, automatisations et FAQ pour cadrer le parcours organisateur.
- Page « Entreprises » : argumentaire B2B avec modules avancés et CTA programme partenaire.
- Page « Contact » : formulaire de mise en relation (feedback instantané) et informations de support/partenaires.
- Page « Suivi client » : lookup sécurisé (référence + email), timeline d’avancement, détails de commande, prochaines étapes et conseils selon le statut Supabase.

### Côté admin

- Authentification Supabase Auth (email / mot de passe). L’interface affiche un shell latéral cohérent avec les produits B2B du secteur.
- Dashboard remanié : dates multi-jours, progression moyenne, statut, quotas et action « Confirmer » accessible quand l’évènement est publié.
- Formulaire visuel pour construire un évènement : dates début/fin, génération automatique des nuitées, gestion des transports, pick-ups et add-ons via listes dynamiques.
- Possibilité de dupliquer un évènement (en copiant transports/nuitées/add-ons), de publier/clore/supprimer et de repasser en édition instantanément.
- Tableau des pré-inscriptions Supabase avec affichage des nuitées/options sélectionnées, changement de statut et export CSV en un clic.
- Rubrique Paramètres rappelant les délais de paiement, les contacts support et la clé Stripe prête pour une intégration Checkout.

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
- **Stripe & emails toujours non intégrés** : le bouton « Confirmer » prépare le passage en `invited_to_pay` mais n’appelle pas encore Checkout / Resend.
- **Absence de validations serveur** : sécuriser les entrées côté API (Zod/Valibot) et verrouiller les accès via des policies RLS affinées.
- **Pas de verrouillage automatique `maxSeats`** : la jauge repose sur le cumul Supabase ; prévoir un contrôle transactionnel lors de l’encaissement.
- **Date de fin dérivée des nuitées** : sans colonne dédiée, la fin d’un séjour est calculée à partir des add-ons `night-*`. Ajouter un champ `end_date` si nécessaire côté base.
- **Suivi client basé sur l’ID de pré-inscription** : la référence est fournie au moment de la création, mais aucune mécanique d’envoi par email n’est encore implémentée.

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
