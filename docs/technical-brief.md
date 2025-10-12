# EventGo — Le goût du voyage partagé

## 1. Objectif et périmètre
- **Mission** : publier des événements au départ de Bordeaux, collecter des pré-inscriptions avec options et gérer le passage à la confirmation/paiement lorsque le seuil minimum est atteint.
- **MVP** :
  - Front client : catalogue, fiche/modale de pré-inscription.
  - Back-office admin : CRUD événements, suivi des pré-inscriptions, déclenchement confirmation (emails, paiements), export CSV.
  - Paiement : envoyé après confirmation via lien Stripe.
- **Stack recommandée** : React + Tailwind + shadcn/ui, Supabase (DB/Auth/Storage), Stripe, Resend/SMTP, déploiement Vercel/Netlify.

## 2. Rôles et accès
- **Client (non authentifié)** : consultation, filtres, pré-inscription.
- **Admin** : gestion des événements et des pré-inscriptions, actions sur confirmation/paiement/export.
- **Staff/Opérateur (optionnel)** : lecture + export.
- Authentification via Supabase Auth (email/password ou magic link). RLS activée pour isoler les données.

## 3. Parcours client
1. Catalogue : recherche + filtres (catégorie, transport, date), carte avec image, titre, ville, date, catégorie, min/max, barre progression, places restantes.
2. Fiche/Modal : sélection plan (billet seul, trajet seul, pack), transport + point de ramassage, add-ons, quantité, prix estimé, consentement.
3. Validation : enregistrement statut `pending`, mail de confirmation.
4. Après seuil atteint (admin) : mail avec lien Stripe, délai configurable, statut `paid` post-webhook.

## 4. Parcours admin
- Dashboard : liste événements avec KPI (pré-inscrits, min/max, pourcentage, statut).
- Gestion événement (CRUD) : titre, ville, date, catégorie, image, description, minToConfirm, maxSeats, basePrice, plans, add-ons, points de ramassage, publication, duplication.
- Suivi pré-inscriptions : tableau détaillé, actions groupées (emails, export CSV), bouton "Déclarer min atteint" ⇒ invitations paiement.
- Paiements : webhook Stripe, gestion des statuts, respect maxSeats.
- Clôture : statut `closed`, page lecture seule, export final.

## 5. Modèle de données (Supabase/Postgres)
```sql
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  city text not null default 'Bordeaux',
  date date not null,
  category text check (category in ('Sport','Concert','City-Trip')) not null,
  image_url text,
  description text,
  min_to_confirm int not null,
  max_seats int not null,
  base_price numeric(10,2) not null default 0,
  status text check (status in ('draft','published','confirmed','closed')) not null default 'draft',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.event_transports (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete cascade,
  key text check (key in ('bus','train')) not null,
  label text not null,
  price numeric(10,2) not null,
  unique(event_id, key)
);

create table public.pickup_points (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete cascade,
  key text not null,
  label text not null,
  unique(event_id, key)
);

create table public.event_addons (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete cascade,
  key text not null,
  label text not null,
  price numeric(10,2) not null,
  unique(event_id, key)
);

create table public.pre_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete cascade,
  email text not null,
  full_name text,
  plan text check (plan in ('event_only','transport_only','pack')) not null,
  transport_key text,
  pickup_key text,
  qty int not null check (qty > 0),
  selected_addons jsonb default '[]',
  estimated_total numeric(10,2) not null default 0,
  status text check (status in ('pending','invited_to_pay','paid','cancelled')) not null default 'pending',
  payment_intent_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
```
- RLS : clients restreints à leurs pré-inscriptions, admins via groupe/service key.
- Calcul prix : basé sur plan + transport + add-ons, total = per_person × qty.

## 6. API / intégrations
- Option A : logique côté client avec Supabase JS et RLS stricte.
- Option B : routes API (Next.js) pour manipuler pré-inscriptions, confirmations, paiements.
- Endpoints clés : `POST /api/pre-register`, `POST /api/admin/events/:id/confirm-threshold`, `POST /api/stripe/webhook`, `GET /api/admin/export.csv`.

## 7. Règles métier
- Seuil minimum : somme quantités (`pending|invited_to_pay|paid`) ≥ `min_to_confirm` ⇒ confirmable.
- Confirmation : action admin ⇒ statut event `confirmed`, pré-inscriptions → `invited_to_pay` + emails Stripe.
- Max seats : vérification avant invitation et lors du webhook.
- Annulation : statut `cancelled` + mail d'information.
- Fermeture : statut `closed` ⇒ inscriptions désactivées.
- Emails : accusé de réception, seuil atteint/paiement, rappel J-1, confirmation paiement.

## 8. Sécurité & conformité
- RLS par rôle/email, validation serveur (Zod/Valibot), hCaptcha/Turnstile, mentions RGPD, journalisation (Sentry).

## 9. Paiement (Stripe)
- Payment Link ou Checkout Session par pré-inscription.
- Montant = `estimated_total` recalculé serveur.
- Webhook : mise à jour statut `paid`, verrouillage places, reçus.

## 10. UI client
- Header avec recherche/filtres, grille cartes événement, modal multi-étapes, footer légal.

## 11. UI admin
- Dashboard tabulaire avec KPI et actions (Publier, Confirmer, Clore, Dupliquer, Export).
- Formulaire événement complet (drag&drop image, add-ons, transports, pickups).
- Tableau pré-inscriptions avec filtres, actions de masse (Inviter, Rappeler, Annuler, Export).
- Paramètres : délais paiement, templates email, points ramassage par défaut, taxes, contact.

## 12. Emails
- Modèles fournis : accusé, seuil atteint/paiement, rappel, confirmation paiement.

## 13. Déploiement & configuration
- Variables d'environnement : `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SMTP_*` ou `RESEND_API_KEY`, `APP_BASE_URL`, `DEFAULT_FROM_EMAIL`.
- CI/CD : Vercel.
- Migration : SQL + policies RLS.
- Monitoring : Sentry, alerting webhook.

## 14. KPI & exports
- KPI : préinscrits, % seuil atteint, taux paiement, CA estimé vs payé.
- Export CSV : nom, email, plan, transport, point, addons, qty, total, statut, timestamps.

## 15. Roadmap post-MVP
- Comptes clients, multi-départs, codes promo, page billets/QR, gestion hébergement.

## 16. Checklist démarrage
- [ ] Créer tables Supabase + RLS.
- [ ] Implémenter front client.
- [ ] Implémenter back-office admin protégé.
- [ ] Implémenter endpoint de confirmation + emails paiement.
- [ ] Intégrer Stripe + webhook.
- [ ] Implémenter exports CSV + emails transactionnels.

## 17. Accès Supabase
- URL : `https://urltmkpwuqzwgngtuqvl.supabase.co`
- Key anon : `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVybHRta3B3dXF6d2duZ3R1cXZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjAxOTA0NzAsImV4cCI6MjA3NTc2NjQ3MH0.e4UrgXNxERswchiSPamPuwEnkt77UP1tnDSvW54ubTY`
- Service role : `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVybHRta3B3dXF6d2duZ3R1cXZsIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2MDE5MDQ3MCwiZXhwIjoyMDc1NzY2NDcwfQ.CZR5_huMHmsm-eqQLb9gFCqCp0jJWf6cEmjDSNzt66Q`
