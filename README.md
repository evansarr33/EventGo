# Plateforme des médiateurs académiques

Application Next.js destinée aux équipes de médiation de l'Éducation nationale. Elle permet de saisir et suivre les rapports d'intervention dans un environnement conforme aux exigences ministérielles (sécurité, traçabilité et confidentialité).

## Démarrage rapide

```bash
pnpm install
pnpm dev
```

Par défaut l'application tourne sur [http://localhost:3000](http://localhost:3000).

### Variables d'environnement

Créez un fichier `.env.local` à la racine avec les valeurs suivantes :

```
NEXT_PUBLIC_SUPABASE_URL="https://votre-instance.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="clé_service_role"
```

La clé **service role** est nécessaire pour écrire dans la table `mediation_reports` via l'API `/api/reports`.

## Fonctionnalités principales

- Landing page présentant la mission, la procédure et le formulaire de dépôt.
- Formulaire typé Zod avec contrôles des champs obligatoires et gestion des pièces complémentaires.
- Endpoint API `POST /api/reports` enregistrant les données validées dans Supabase avec génération d'une référence de dossier.
- Design system basé sur Tailwind CSS avec une palette inspirée de l'identité visuelle de la République française.

## Structure du projet

```
app/
├── api/reports/route.ts     # Endpoint d'enregistrement des rapports
├── globals.css              # Styles globaux (Tailwind)
├── layout.tsx               # Mise en page et métadonnées globales
└── page.tsx                 # Page d'accueil et formulaire
components/
└── report-form.tsx          # Formulaire de saisie client-side
lib/
├── report-schema.ts         # Schéma Zod et types associés
└── supabase.ts              # Client Supabase (service role)
public/
└── .gitkeep                 # Dossier réservé aux assets statiques
```

## Tests

Aucun test automatisé n'est fourni pour le moment. L'API a toutefois été pensée pour être couverte par des tests d'intégration (mock Supabase) et le formulaire client peut être validé avec des tests E2E.

## Licence

© 2024 Ministère de l'Éducation nationale et de la Jeunesse — Prototype interne.
