# Notice de mise en service — EventGo (prototype statique)

Cette notice décrit le fonctionnement du site EventGo livré en HTML statique, les prérequis pour l’hébergement Vercel et les éléments encore manquants pour un lancement production.

## 1. Contenu du livrable

- `index.html` : catalogue public avec filtres, fiches d’évènements, modal de pré-inscription et widget hCaptcha intégré.
- `admin.html` : back-office simulé avec authentification factice, suivi des pré-inscriptions et export CSV.
- `assets/css/styles.css` : design system commun client/admin.
- `assets/js/data.js` : données de démonstration (évènements, paramètres).
- `assets/js/main.js` : logique front (calculs de prix, stockage local, affichage modal).
- `assets/js/admin.js` : logique back-office (CRUD localStorage, exports, statuts).

## 2. Mise en ligne sur Vercel

1. Importer le repo sur Vercel.
2. Choisir l’option **Static HTML** (pas de build).
3. Déployer : Vercel servira automatiquement `index.html` et `admin.html`.
4. Créer éventuellement un redirect `/admin` → `/admin.html` dans la configuration Vercel pour simplifier l’accès.

## 3. Fonctionnement courant

- Les pré-inscriptions sont stockées dans `localStorage` (`eventgo.preRegistrations.v1`) avec le token hCaptcha saisi par
  l’utilisateur.
- Le back-office lit la même clé pour afficher les entrées captées côté public.
- Les évènements créés/édités côté admin sont également en `localStorage` (`eventgo.events.v1`).
- Les exports CSV utilisent l’API navigateur (`Blob`).
- L’authentification admin est volontairement simplifiée (`admin@eventgo.fr / eventgo2024`).

## 4. Connecteurs externes (non inclus)

| Domaine | Statut | Action requise |
| --- | --- | --- |
| Stripe | 🔒 non intégré | Créer une API sécurisée pour générer PaymentIntents (la clé secrète `sk_live_...` ne doit pas être exposée côté client). |
| Emails (Resend/SMTP) | 🔒 non intégré | Mettre en place un service backend pour envoyer les notifications (accusé, seuil atteint, rappels). |
| Supabase | 🔒 non connecté | Créer les tables décrites dans le brief et exposer une API sécurisée (RLS). |
| Anti-bot | 🟡 partiel | Le widget hCaptcha est présent côté client ; mettre en place la vérification serveur `siteverify`. |

## 5. Travaux restants pour la production

- Développer un backend (Supabase Functions/Edge ou Next.js) pour :
  - stocker durablement les évènements et pré-inscriptions
  - appliquer la logique métier (seuil min/max, invitations, annulations)
  - générer et suivre les paiements Stripe (webhooks)
  - envoyer les emails transactionnels
- Mettre en œuvre l’authentification sécurisée pour l’admin (Supabase Auth, sessions serveur, audit logs).
- Gérer la RGPD : mentions légales, consentements versionnés, droit à l’oubli.
- Brancher la vérification serveur Turnstile/hCaptcha (`https://hcaptcha.com/siteverify`) avec la clé secrète fournie.
- Tester l’accessibilité (WCAG 2.1) et la performance (Lighthouse) avant déploiement.

## 6. Accès utiles

- Support produit : `hello@eventgo.fr`
- Support technique : `support@eventgo.fr`
- Stripe Dashboard : https://dashboard.stripe.com/

> ⚠️ Les clés Stripe fournies (pk_live_… / sk_live_…) doivent être stockées en variables d’environnement côté serveur. Ne jamais les exposer dans le front statique.

