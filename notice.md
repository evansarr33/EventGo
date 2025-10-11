# Notice de mise en service — EventGo (front statique connecté Supabase)

Cette notice décrit le fonctionnement du site EventGo livré en HTML statique mais entièrement connecté à Supabase, les prérequis pour l’hébergement Vercel et les éléments encore manquants pour un lancement production.

## 1. Contenu du livrable

- `public/index.html` : catalogue public (habillage premium, filtres, timeline multi-jours, modal de pré-inscription, widget hCaptcha, CTA suivi).
- `public/admin.html` : back-office connecté (auth Supabase, dashboard remanié, builder multi-jours avec générateur de nuitées, suivi pré-inscriptions).
- `public/experiences.html` + `assets/js/experiences.js` : vitrine des départs (filtres catégorie/durée, stats globales, redirection profonde vers le catalogue principal).
- `public/comment-ca-marche.html` : parcours détaillé, automatisations et FAQ.
- `public/entreprises.html` : proposition de valeur B2B (modules avancés, programme partenaires).
- `public/contact.html` + `assets/js/contact.js` : formulaire de mise en relation (feedback instantané) et coordonnées support.
- `public/suivi.html` + `assets/js/tracking.js` : suivi client autonome (référence + email, timeline, recap options/paiement).
- `public/assets/css/styles.css` : design system commun client/admin.
- `public/assets/js/supabaseClient.js` : initialisation du client Supabase (`createClient` via `esm.sh`).
- `public/assets/js/settings.js` : paramètres statiques (deadline paiement, contact, clé Stripe publique).
- `public/assets/js/main.js` : logique front (calculs de prix, appels Supabase, rafraîchissement stats).
- `public/assets/js/admin.js` : logique back-office (auth, CRUD Supabase, exports CSV).
- `public/assets/js/site.js` : comportements communs (menu responsive, mise en évidence du lien actif, fermeture auto sur mobile).
- `vercel.json` : configuration de déploiement (désactive l’installation des dépendances et pointe vers `public/`).

## 2. Mise en ligne sur Vercel

1. Importer le repo sur Vercel.
2. Laisser la configuration par défaut : `vercel.json` impose `installCommand = ""`, `buildCommand = ""` et `outputDirectory = public`.
3. Déployer : Vercel sert automatiquement `public/index.html` et `public/admin.html` ; la route `/admin` est déjà réécrite vers `/admin.html`.

## 3. Fonctionnement courant

- Le catalogue charge les évènements via Supabase (`events` + relations), calcule la progression min/max et restitue les nuitées/add-ons sous forme de timeline.
- La modal de pré-inscription calcule les montants (billet, transport, nuitées, add-ons), insère les données en statut `pending` dans Supabase après contrôle hCaptcha et communique une référence dossier pour le suivi.
- Le back-office nécessite une session Supabase Auth (email/mot de passe) : une fois connecté, il charge et met à jour directement les tables.
- Les collections `event_transports`, `pickup_points`, `event_addons` sont régénérées à chaque sauvegarde. Les nuitées sont stockées sous la forme d’add-ons `night-AAAA-MM-JJ`.
- L’action « Seuil atteint » passe l’évènement en `confirmed` et met toutes les pré-inscriptions `pending` en `invited_to_pay`.
- Les exports CSV sont générés côté navigateur à partir des données Supabase.
- La page « Suivi client » interroge Supabase (référence + email) pour afficher timeline, statuts et options sélectionnées ; la communication de la référence reste manuelle (message de succès et email automatique futur).

## 4. Connecteurs externes (non inclus)

| Domaine | Statut | Action requise |
| --- | --- | --- |
| Stripe | 🔒 non intégré | Créer une API sécurisée pour générer PaymentIntents (la clé secrète `sk_live_...` ne doit pas être exposée côté client). |
| Emails (Resend/SMTP) | 🔒 non intégré | Mettre en place un service backend pour envoyer les notifications (accusé, seuil atteint, rappels). |
| Supabase | ✅ connecté | Les tables décrites dans le brief sont utilisées en direct (prévoir RLS adaptées). |
| Anti-bot | 🟡 partiel | Le widget hCaptcha est présent côté client ; mettre en place la vérification serveur `siteverify`. |

## 5. Travaux restants pour la production

- Développer un backend (Supabase Functions/Edge ou Next.js) pour :
  - vérifier hCaptcha côté serveur avant insertion,
  - recalculer les montants Stripe et générer les PaymentIntents,
  - envoyer les emails transactionnels (accusé, invitation, rappel, confirmation).
- Durcir les politiques RLS (clients vs admins) et tracer les actions sensibles (audit logs).
- Gérer la RGPD : mentions légales, consentements versionnés, droit à l’oubli et purge des données.
- Implémenter les webhooks Stripe pour mettre à jour `pre_registrations.status = paid` et gérer `max_seats`.
- Tester l’accessibilité (WCAG 2.1) et la performance (Lighthouse) avant déploiement.
- Ajouter un champ `end_date` côté base (ou une vue) si l’on souhaite persister la durée sans dépendre des clés `night-*`.

## 6. Accès utiles

- Support produit : `hello@eventgo.fr`
- Support technique : `support@eventgo.fr`
- Stripe Dashboard : https://dashboard.stripe.com/

> ⚠️ Les clés Stripe fournies (pk_live_… / sk_live_…) doivent être stockées en variables d’environnement côté serveur. Ne jamais les exposer dans le front statique.

