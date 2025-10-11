# EventGo

Application Next.js pour EventGo — "Le goût du voyage partagé". Elle comprend un front client pour les pré-inscriptions, un back-office administrateur pour gérer les évènements et les pré-inscriptions, ainsi que les API nécessaires (Stripe, Supabase, export CSV, emails, anti-spam).

## Prérequis

- Node.js >= 18.17
- Supabase (URL + clés anon & service)
- Stripe (clé secrète + secret webhook)
- Resend (ou SMTP) pour l'envoi d'emails transactionnels
- Cloudflare Turnstile (facultatif mais activé par défaut pour le formulaire client)

## Variables d'environnement

Créer un fichier `.env.local` avec :

```bash
NEXT_PUBLIC_SUPABASE_URL="https://...supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="..."
SUPABASE_SERVICE_ROLE_KEY="..."
STRIPE_SECRET_KEY="sk_live_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
RESEND_API_KEY="re_..." # ou équivalent SMTP
DEFAULT_FROM_EMAIL="EventGo <contact@eventgo.fr>"
APP_BASE_URL="https://eventgo.example.com"
NEXT_PUBLIC_TURNSTILE_SITE_KEY="..." # optionnel
TURNSTILE_SECRET_KEY="..." # optionnel (obligatoire si site key défini)
```

## Installation

```bash
npm install
```

## Développement

```bash
npm run dev
```

- Front client disponible sur `http://localhost:3000`
- Back-office sur `http://localhost:3000/admin` (auth Supabase email/mot de passe)

## Tests & qualité

```bash
npm run lint
```

## Déploiement

- Build : `npm run build`
- Déployer sur Vercel/Netlify (prévoir les env vars)
- Configurer le webhook Stripe sur `/api/stripe/webhook`
- Configurer les policies RLS Supabase selon le brief (clients = lecture/écriture filtrée par email, admins = service role)

## Structure principale

- `app/` : routes Next.js (client, admin, APIs)
- `components/` : composants UI (client + admin) et widgets (Turnstile)
- `lib/` : utilitaires (Supabase, Stripe, emails, pricing, validation)
- `docs/technical-brief.md` : cahier des charges détaillé

## Checklist fonctionnelle

- Catalogue filtrable + fiches évènements avec pré-inscription et anti-spam
- Back-office avec dashboard, CRUD évènements, suivi des pré-inscriptions
- Actions administrateur : confirmation seuil, envoi emails, export CSV
- Intégrations Stripe (checkout + webhook) et Resend
- Protection Turnstile, validations Zod, quotas min/max respectés
