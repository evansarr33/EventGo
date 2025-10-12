# EventGo — Le goût du voyage partagé

Projet front-end HTML/JS déployé sur Vercel, entièrement connecté à Supabase pour gérer en direct les évènements, les pré-inscriptions et l’espace d’administration décrits dans le brief produit.

## Structure du projet

```
EventGo/
├── public/
│   ├── index.html          # Catalogue public avec filtres et redirection vers la page dédiée de pré-inscription
│   ├── admin.html          # Back-office connecté (auth Supabase, dashboard, modules d'annonces & support)
│   ├── experiences.html    # Page « Expériences » avec filtre avancé et stats globales
│   ├── comment-ca-marche.html # Parcours détaillé & FAQ
│   ├── entreprises.html    # Offre B2B / CE / agences
│   ├── contact.html        # Formulaire de mise en relation + programme partenaires
│   ├── suivi.html          # Suivi client (statut des pré-inscriptions)
│   ├── espace-client.html  # Portail client (auth, voyages, fidélité, messagerie)
│   └── pre-inscription.html # Page complète de pré-inscription (formule, transports, add-ons, assurance)
│   └── assets/
│       ├── css/styles.css  # Design system minimal inspiré du brief (cards, boutons, tableaux)
│       └── js/
│           ├── supabaseClient.js # Client Supabase mutualisé (createClient via CDN)
│           ├── settings.js       # Paramètres statiques (deadline, contact, clé Stripe publique)
│           ├── main.js           # Logique catalogue : filtres, cards, stats, redirection vers la page de pré-inscription
│           ├── admin.js          # Back-office : Auth Supabase, modules annonces/clients/support, exports
│           ├── experiences.js    # Catalogue secondaire filtré + statistiques globales
│           ├── tracking.js       # Page de suivi client (lookup Supabase + timeline)
│           ├── contact.js        # Traitement du formulaire de contact côté navigateur
│           ├── client.js         # Portail client : inscription, voyages, fidélité, messagerie
│           ├── preinscription.js  # Page pré-inscription : authentification, options, calculs prix/assurance, insertion Supabase
│           └── site.js           # Comportements communs (navigation responsive, liens actifs)
├── supabase-schema.sql      # Script SQL de référence pour la base (évènements, clients, support, fidélité)
├── notice.md               # Synthèse des fonctionnalités et TODO restants
├── README.md               # Ce document
└── vercel.json             # Configuration Vercel (build désactivé, redirection /admin)
```

Toujours aucune dépendance NPM : tout est piloté côté navigateur avec des modules ES importés depuis `esm.sh`. Le projet se déploie en mode « Static HTML » sur Vercel.

## Fonctionnalités couvertes

### Côté client

- Navigation unifiée (menu desktop + burger mobile) reliant toutes les rubriques clés : catalogue, expériences, fonctionnement, offres entreprises, contact, suivi client et nouveau portail membre.
- Page d’accueil premium (hero gradient, statistiques live, témoignages, CTA suivi) avec filtres instantanés connectés à Supabase, badge « organisé par EventGo » et mention du mode (`En autonomie` ou `Accompagné`).
- Cartes évènementielles multi-jours : affichage des dates « Du… au… », progression vers le seuil, places restantes, timeline programme (itinéraires Supabase) et indicateur de supervision.
- Page de pré-inscription dédiée (double colonne) regroupant plans, transports, ramassages, nuitées et add-ons, avec récapitulatif dynamique intégrant l’assurance annulation partielle (25%) ou totale (35%) et l’activation du programme de fidélité.
- Garde-fou Auth Supabase : connexion / création de compte obligatoire avant toute pré-inscription, email pré-rempli depuis le profil client.
- Contrôle hCaptcha obligatoire avant soumission (token stocké pour vérification serveur) et rappel que seul EventGo publie des départs officiels.
- Écriture directe dans `pre_registrations` (statut `pending`) incluant `user_id`, assurance choisie, montant de l’assurance et option fidélité, puis rafraîchissement des jauges pour refléter la progression en temps réel.
- Portail `espace-client.html` : authentification email/mot de passe, consultation des voyages en cours et passés, activation/désactivation du programme de fidélité, messagerie temps réel (threads + messages Supabase) avec l’équipe EventGo, suivi des points.
- Page « Expériences » dédiée : filtres catégorie/durée/mot-clé, statistiques globales (nuitées, transports, supervision) et redirection profonde vers le catalogue principal.
- Page « Comment ça marche » : timeline, automatisations et FAQ insistant sur la production EventGo (aucun dépôt d’annonce externe).
- Page « Entreprises » : argumentaire B2B avec modules avancés et CTA programme partenaire.
- Page « Contact » : formulaire de mise en relation (feedback instantané) et informations de support/partenaires.
- Page « Suivi client » : lookup sécurisé (référence + email), timeline d’avancement, détails de commande (assurance incluse), prochaines étapes et conseils selon le statut Supabase.

### Côté admin

- Authentification Supabase Auth (email / mot de passe). Un shell complet avec barre latérale propose désormais quatre modules : Accueil, Annonces, Clients & Fidélité, Support & messages et Paramètres.
- Tableau de bord d’accueil : KPIs globaux (remplissage moyen, part `Accompagné` vs `En autonomie`, points fidélité distribués), accès rapide aux évènements critiques, rappels Stripe.
- Module **Annonces** : création/édition multi-jours (dates début/fin explicites, itinéraire jour par jour, transports détaillés, points de ramassage, nuitées typées, extras). Sélection du mode de supervision et assignation des responsables EventGo.
- Module **Clients & Fidélité** : liste des membres inscrits, statut du programme, points cumulés, actions pour créditer/décrémenter les points, export CSV.
- Module **Support & messages** : threads ouverts par les clients depuis l’espace membre, réponses staff, changement de statut (ouvert / en attente / clos).
- Module **Pré-inscriptions** (au sein du support) : filtre par statut, aperçu de l’assurance choisie, exports CSV, envoi d’invitations de paiement (workflow Stripe à brancher côté API).
- Paramètres : rappel des clés Stripe (publiques & secrètes), Turnstile/hCaptcha, réglages de délais, mentions sur la production 100% EventGo.

## Mises à jour UI récentes

- Harmonisation des composants de formulaire (inputs, select, textarea, checkbox) avec un focus state accentué, un fond clair uniforme et un chevron custom pour les listes déroulantes afin d'améliorer la lisibilité sur fond blanc.
- Refonte du dialogue de pré-inscription : navigation clavier corrigée, segmentation des formules sous forme de cartes sélectionnables, récapitulatif enrichi (plan, transport, options) et feedback contextualisé (succès/erreur).
- Uniformisation des boutons (`Button`) avec variantes (primaire, secondaire, ghost, lien) et tailles, permettant de réutiliser un même composant stylé pour les CTA, les actions secondaires et les contrôles dans les modales.
- Filtres catalogue retravaillés : card translucide avec blur léger, labels typés en uppercase et champs d'une hauteur homogène pour une lecture plus claire.
- Carte évènementielle : CTA agrandi avec icône directionnelle afin de rendre l'action de pré-réservation plus visible.

## Paramétrage Supabase & schéma de référence

Le client Supabase (`supabaseClient.js`) est initialisé avec l’URL et la clé anonyme fournies dans le brief. Pour un déploiement production, prévoyez de proxifier la clé anonyme et d’injecter la clé service (pour les scripts d’administration) uniquement côté serveur.

Le fichier [`supabase-schema.sql`](./supabase-schema.sql) propose la structure complète :

- tables évènementielles (`events`, `event_itinerary_days`, `event_transports`, `pickup_points`, `event_addons`, `event_staff_assignments`),
- tables clients (`client_profiles`, `loyalty_activity`),
- pré-inscriptions enrichies (`pre_registrations` avec `user_id`, assurance, fidélité),
- messagerie (`support_threads`, `support_messages`) et vue d’agrégation.

Pensez à activer RLS sur chaque table et à rédiger des policies distinctes :

- **Clients authentifiés** : lecture/écriture sur leur profil, leurs pré-inscriptions, leurs threads/messages.
- **Staff EventGo** : lecture globale + écriture via rôle `service_role` ou via un groupe `eventgo_staff`.
- **Publication publique** : accès `select` aux évènements publiés (`status in ('published','confirmed')`).

Créez vos comptes admin/staff dans Supabase Auth et assignez un rôle personnalisé si nécessaire (colonne `raw_user_meta_data`).

## Limitations connues

- **Vérification hCaptcha côté serveur** : le front envoie toujours le token, l’appel `https://hcaptcha.com/siteverify` reste à implémenter côté API.
- **Stripe Checkout non branché** : les URLs de paiement ne sont pas encore générées (à implémenter dans l’endpoint `confirm-threshold`).
- **Messagerie staff** : la colonne `author_type='staff'` nécessite une interface ou un bot côté admin pour répondre (le back-office expose déjà les threads, mais pas l’édition complète des messages).
- **Notifications email / push** : à intégrer pour alerter lors des réponses staff ou de l’évolution des statuts.
- **Audit & logging** : aucune table `audit_logs` pour l’instant.

## Déploiement sur Vercel

1. Importez ce dépôt dans un nouveau projet Vercel.
2. La présence de `vercel.json` désactive automatiquement `npm install`/`npm run build` et indique que la sortie se trouve dans `public/`.
3. Déployez : Vercel expose `index.html`, `admin.html` et l’ensemble du dossier `assets/`. L’URL `/admin` est réécrite vers `/admin.html`.

## Étapes suivantes pour passer en production

- Déployer une API (Next.js, Supabase Functions ou autre) qui :
  - vérifie hCaptcha côté serveur,
  - recalcule le montant Stripe (incluant l’assurance choisie),
  - crée les Checkout Sessions et envoie les emails transactionnels via Resend/SMTP,
  - alimente la messagerie staff (insertion `author_type='staff'`).
- Renforcer les politiques RLS pour séparer clients, admins et éventuels opérateurs à droits restreints.
- Connecter Stripe (Checkout/Payment Links) + webhook pour basculer automatiquement les statuts en `paid`, créditer les points fidélité et notifier les clients.
- Mettre en place un système de logs/audit (Sentry, table `audit_logs`) pour tracer les actions back-office.
- Ajouter les KPI avancés (CA estimé vs payé, taux de conversion, points distribués) et les exports filtrés par statut.

## Style & UX — prochaines étapes

- Étendre les nouveaux styles aux vues admin (tableaux, formulaires, boutons) pour garantir une identité cohérente entre front public et back-office.
- Introduire des messages d'erreur inline sur chaque champ du formulaire de pré-inscription (ex. email invalide, quantité négative) et gérer les retours Supabase/Turnstile au niveau champ.
- Prévoir un mode sombre ou une variante contrastée pour les utilisateurs en accessibilité renforcée (WCAG AAA sur CTA et textes clés).
- Ajouter des transitions micro-interactions (hover sur cartes, progression animée) et un état skeleton pour le chargement des événements.
- Mutualiser les textes légaux (lien vers la politique de confidentialité) dans un composant typographique partagé afin d'éviter les duplications.

## Licence

© 2024 EventGo — Prototype interne. Tous droits réservés.
