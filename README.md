# EventGo — Le goût du voyage partagé

Projet front-end statique publié sur Vercel pour présenter le concept EventGo et prototyper les parcours client et admin décrits dans le brief produit.

## Structure du projet

```
EventGo/
├── public/
│   ├── index.html          # Catalogue public avec filtres et modal de pré-inscription
│   ├── admin.html          # Back-office simulé (login factice, dashboard, exports)
│   └── assets/
│       ├── css/styles.css  # Design system minimal inspiré du brief (cards, boutons, tableaux)
│       └── js/
│           ├── data.js     # Jeux de données de démonstration + paramètres par défaut
│           ├── main.js     # Logique côté client (filtres, modal, calculs de prix, stockage local)
│           └── admin.js    # Logique du back-office (CRUD en localStorage, exports CSV)
├── notice.md               # Synthèse des fonctionnalités et TODO restants
├── README.md               # Ce document
└── vercel.json             # Configuration Vercel (build désactivé, redirection /admin)
```

Aucune dépendance NPM : le site est prêt à être déployé tel quel sur Vercel (framework « Static HTML »).

## Fonctionnalités couvertes

### Côté client

- Grille d’évènements avec filtres (recherche, catégorie, transport, date minimale)
- Carte évènement : image, ville, date, min/max, pré-inscrits, barre de progression et places restantes
- Modal de pré-inscription avec sélection du plan (billet, transport, pack), transports, points de ramassage, add-ons
- Calcul du prix estimé par personne et du total, consentement obligatoire, stockage local de la pré-inscription
- Widget hCaptcha intégré avant soumission pour bloquer les robots (token conservé avec la pré-inscription)
- Message de succès simulant l’envoi d’un mail de confirmation différée

### Côté admin

- Authentification factice (`admin@eventgo.fr` / `eventgo2024`) sauvegardée dans le navigateur
- Tableau de bord avec KPIs : min/max, progression du seuil, statut (en vente / confirmé / complet)
- CRUD d’évènements en localStorage (création, édition, duplication, suppression)
- Liste des pré-inscriptions synchronisée avec le front public (localStorage partagé)
- Mise à jour du statut des pré-inscriptions (pending, invited_to_pay, paid, cancelled)
- Export CSV téléchargeable en un clic
- Paramètres informatifs (deadline paiement, contact, accès Stripe)

## Limitations connues

- **Pas de backend** : toutes les données sont conservées dans `localStorage` pour démonstration uniquement.
- **Stripe & emails non intégrés** : l’envoi des liens de paiement et des emails doit être géré par un backend sécurisé.
- **Captcha non vérifié côté serveur** : le widget hCaptcha collecte bien un token mais nécessite encore la route `siteverify` pour valider la réponse.
- **Sécurité limitée** : les identifiants admin sont publics et ne doivent pas être utilisés en production.
- **RLS Supabase non implémenté** : nécessite un service backend pour respecter la conformité RGPD et les règles métier.

## Déploiement sur Vercel

1. Importez ce dépôt dans un nouveau projet Vercel.
2. La présence de `vercel.json` désactive automatiquement `npm install`/`npm run build` et indique que la sortie se trouve dans `public/`.
3. Déployez : Vercel expose `index.html`, `admin.html` et l’ensemble du dossier `assets/`. L’URL `/admin` est réécrite vers `/admin.html`.

## Étapes suivantes pour passer en production

- Brancher une base de données (Supabase) avec politiques RLS pour stocker évènements et pré-inscriptions.
- Construire une API sécurisée (Supabase Functions, Next.js ou autre) pour gérer validations, emails et Stripe.
- Remplacer la simulation `localStorage` par des appels API et brancher la vérification serveur hCaptcha (`/siteverify`).
- Brancher Resend/SMTP pour les notifications client et staff.
- Refonte complète de l’authentification admin (Supabase Auth ou équivalent) avec rôles et audit logs.
- Implémenter les webhooks Stripe et la gestion des quotas `maxSeats` en temps réel.

## Licence

© 2024 EventGo — Prototype interne. Tous droits réservés.
