# Notice de mise en service — EventGo (front statique connecté Supabase)

Cette notice décrit le fonctionnement du site EventGo livré en HTML statique mais entièrement connecté à Supabase, les prérequis pour l’hébergement Vercel et les éléments encore manquants pour un lancement production.

## 1. Contenu du livrable

- `public/index.html` : catalogue public (habillage premium, filtres, timeline multi-jours, indicateur « En autonomie / Accompagné », CTA vers la page de pré-inscription, hCaptcha sur page dédiée, CTA suivi).
- `public/pre-inscription.html` + `assets/js/preinscription.js` : page de pré-inscription complète (auth obligatoire, options, assurances, résumé, insertion Supabase).
- `public/admin.html` : back-office connecté (auth Supabase, shell multi-modules : accueil KPI, annonces, clients & fidélité, support & pré-inscriptions, paramètres).
- `public/experiences.html` + `assets/js/experiences.js` : vitrine des départs (filtres catégorie/durée, stats globales, redirection profonde vers le catalogue principal).
- `public/comment-ca-marche.html` : parcours détaillé, automatisations et FAQ.
- `public/entreprises.html` : proposition de valeur B2B (modules avancés, programme partenaires).
- `public/contact.html` + `assets/js/contact.js` : formulaire de mise en relation (feedback instantané) et coordonnées support.
- `public/suivi.html` + `assets/js/tracking.js` : suivi client autonome (référence + email, timeline, recap options/paiement).
- `public/espace-client.html` + `assets/js/client.js` : portail client (auth obligatoire, activation fidélité, messagerie, voyages en cours).
- `public/assets/css/styles.css` : design system commun client/admin.
- `public/assets/js/supabaseClient.js` : initialisation du client Supabase (`createClient` via `esm.sh`).
- `public/assets/js/settings.js` : paramètres statiques (deadline paiement, contact, clé Stripe publique, mentions assurance).
- `public/assets/js/main.js` : logique front (auth client, calculs de prix + assurance, appels Supabase, rafraîchissement stats).
- `public/assets/js/admin.js` : logique back-office (auth, modules annonces/clients/support, exports CSV).
- `public/assets/js/site.js` : comportements communs (menu responsive, mise en évidence du lien actif, fermeture auto sur mobile).
- `supabase-schema.sql` : script SQL de référence aligné sur les nouveaux besoins (multi-jours, supervision, fidélité, messagerie, assurance).
- `vercel.json` : configuration de déploiement (désactive l’installation des dépendances et pointe vers `public/`).

## 2. Mise en ligne sur Vercel

1. Importer le repo sur Vercel.
2. Laisser la configuration par défaut : `vercel.json` impose `installCommand = ""`, `buildCommand = ""` et `outputDirectory = public`.
3. Déployer : Vercel sert automatiquement `public/index.html` et `public/admin.html` ; la route `/admin` est déjà réécrite vers `/admin.html`.

## 3. Fonctionnement courant

- Le catalogue charge les évènements via Supabase (`events` + itinéraires + relations), calcule la progression min/max, affiche le mode de supervision et restitue les nuitées/add-ons sous forme de timeline.
- La page de pré-inscription calcule les montants (billet, transport, nuitées, add-ons) puis ajoute automatiquement l’assurance partielle (25%) ou totale (35% au choix). L’insertion (`pending`) requiert une session Supabase Auth client, le token hCaptcha et communique une référence dossier.
- Le back-office nécessite une session Supabase Auth (email/mot de passe) : une fois connecté, il charge et met à jour directement les tables via les modules dédiés.
- Les collections `event_transports`, `pickup_points`, `event_addons` sont régénérées à chaque sauvegarde. Les nuitées sont stockées sous la forme d’add-ons `night-AAAA-MM-JJ`.
- L’action « Seuil atteint » passe l’évènement en `confirmed`, met toutes les pré-inscriptions `pending` en `invited_to_pay` et prépare la future génération des liens Stripe (non branchée).
- Les exports CSV (annonces, clients, pré-inscriptions) sont générés côté navigateur à partir des données Supabase.
- La page « Suivi client » interroge Supabase (référence + email) pour afficher timeline, statuts, options et assurance ; la communication de la référence reste manuelle en attendant l’email automatique.
- L’espace client charge le profil (`client_profiles`), l’état fidélité, les pré-inscriptions de l’utilisateur, les threads de support et permet d’envoyer des messages (`support_messages`).

## 4. Connecteurs externes (non inclus)

| Domaine | Statut | Action requise |
| --- | --- | --- |
| Stripe | 🔒 non intégré | Créer une API sécurisée pour générer PaymentIntents incluant l’assurance (clé secrète `sk_live_...` côté serveur uniquement). |
| Emails (Resend/SMTP) | 🔒 non intégré | Mettre en place un service backend pour envoyer les notifications (accusé, seuil atteint, rappels). |
| Supabase | ✅ connecté | Les nouvelles tables (itinéraires, fidélité, messagerie) sont exploitées côté front ; prévoir RLS adaptées. |
| Anti-bot | 🟡 partiel | Le widget hCaptcha est présent côté client ; mettre en place la vérification serveur `siteverify`. |
| Auth client | ✅ opérationnel | Supabase Auth (email/mot de passe) obligatoire pour pré-inscription et espace client. |

## 5. Travaux restants pour la production

- Développer un backend (Supabase Functions/Edge ou Next.js) pour :
  - vérifier hCaptcha côté serveur avant insertion,
  - recalculer les montants Stripe (avec assurance partielle/totale) et générer les PaymentIntents,
  - envoyer les emails transactionnels (accusé, invitation, rappel, confirmation),
  - publier les réponses staff dans `support_messages`.
- Durcir les politiques RLS (clients vs admins) et tracer les actions sensibles (audit logs).
- Gérer la RGPD : mentions légales, consentements versionnés, droit à l’oubli et purge des données.
- Implémenter les webhooks Stripe pour mettre à jour `pre_registrations.status = paid` et gérer `max_seats`.
- Créditez automatiquement les points fidélité via webhook Stripe (`loyalty_activity`).
- Tester l’accessibilité (WCAG 2.1) et la performance (Lighthouse) avant déploiement.

## 6. Accès utiles

- Support produit : `hello@eventgo.fr`
- Support technique : `support@eventgo.fr`
- Stripe Dashboard : https://dashboard.stripe.com/

> ⚠️ Les clés Stripe fournies (pk_live_… / sk_live_…) doivent être stockées en variables d’environnement côté serveur. Ne jamais les exposer dans le front statique.

