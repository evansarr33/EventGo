-- EventGo Supabase schema (2024-10)
-- Execute with service role privileges.

begin;

create extension if not exists "uuid-ossp";

create table if not exists public.events (
  id uuid primary key default uuid_generate_v4(),
  slug text unique,
  title text not null,
  city text not null default 'Bordeaux',
  start_date date not null,
  end_date date,
  category text check (category in ('Sport','Concert','City-Trip','Culture','Corporate')) not null,
  supervision_mode text check (supervision_mode in ('autonomie','accompagne')) not null default 'accompagne',
  organizer_label text not null default 'EventGo',
  image_url text,
  description text,
  min_to_confirm int not null,
  max_seats int not null,
  base_price numeric(10,2) not null default 0,
  payment_deadline_days int not null default 5,
  loyalty_points_reward int not null default 0,
  status text check (status in ('draft','published','confirmed','closed')) not null default 'draft',
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.event_itinerary_days (
  id uuid primary key default uuid_generate_v4(),
  event_id uuid not null references public.events (id) on delete cascade,
  day_index int not null,
  date date,
  title text not null,
  summary text,
  unique (event_id, day_index)
);

create table if not exists public.event_transports (
  id uuid primary key default uuid_generate_v4(),
  event_id uuid not null references public.events (id) on delete cascade,
  key text not null,
  label text not null,
  price numeric(10,2) not null default 0,
  outbound_at timestamptz,
  return_at timestamptz,
  unique (event_id, key)
);

create table if not exists public.pickup_points (
  id uuid primary key default uuid_generate_v4(),
  event_id uuid not null references public.events (id) on delete cascade,
  key text not null,
  label text not null,
  meeting_time timestamptz,
  unique (event_id, key)
);

create table if not exists public.event_addons (
  id uuid primary key default uuid_generate_v4(),
  event_id uuid not null references public.events (id) on delete cascade,
  key text not null,
  label text not null,
  price numeric(10,2) not null default 0,
  addon_type text check (addon_type in ('night','extra')) not null default 'extra',
  metadata jsonb default '{}'::jsonb,
  unique (event_id, key)
);

create table if not exists public.event_staff_assignments (
  id uuid primary key default uuid_generate_v4(),
  event_id uuid not null references public.events (id) on delete cascade,
  staff_id uuid not null references auth.users (id) on delete cascade,
  role text default 'responsable terrain',
  notes text,
  unique (event_id, staff_id)
);

create table if not exists public.client_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  loyalty_opt_in boolean not null default false,
  loyalty_points int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_activity (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.client_profiles (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  points int not null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.support_threads (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.client_profiles (id) on delete cascade,
  pre_registration_id uuid references public.pre_registrations (id) on delete cascade,
  status text check (status in ('open','waiting','closed')) not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, pre_registration_id)
);

create table if not exists public.support_messages (
  id uuid primary key default uuid_generate_v4(),
  thread_id uuid not null references public.support_threads (id) on delete cascade,
  author_type text check (author_type in ('client','staff')) not null,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.pre_registrations (
  id uuid primary key default uuid_generate_v4(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  plan text check (plan in ('event_only','transport_only','pack')) not null,
  transport_key text,
  pickup_key text,
  qty int not null check (qty > 0),
  selected_addons jsonb not null default '[]'::jsonb,
  loyalty_opt_in boolean not null default false,
  insurance_option text check (insurance_option in ('partial','full')) not null default 'partial',
  base_subtotal numeric(10,2) not null default 0,
  insurance_amount numeric(10,2) not null default 0,
  estimated_total numeric(10,2) not null default 0,
  status text check (status in ('pending','approved','awaiting_payment','invited_to_pay','paid','needs_documents','cancelled')) not null default 'pending',
  payment_intent_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_trip_chat_view (
  thread_id uuid references public.support_threads (id) on delete cascade,
  event_title text,
  last_message_at timestamptz,
  last_message_author text,
  last_message text
);

create index if not exists idx_pre_registrations_event on public.pre_registrations (event_id);
create index if not exists idx_pre_registrations_user on public.pre_registrations (user_id);
create index if not exists idx_support_messages_thread on public.support_messages (thread_id);
create index if not exists idx_event_itinerary_days_event on public.event_itinerary_days (event_id);

create table if not exists public.marketing_highlights (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  label text not null,
  value text not null,
  description text,
  ordering int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_testimonials (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  quote text not null,
  author_name text not null,
  author_role text,
  highlight text,
  initials text,
  rating int not null default 5,
  ordering int not null default 0,
  is_featured boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_faqs (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  question text not null,
  answer text not null,
  ordering int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_navigation_links (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  label text not null,
  href text not null,
  position int not null default 0,
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_marketing_highlights_ordering on public.marketing_highlights (ordering);
create index if not exists idx_marketing_testimonials_ordering on public.marketing_testimonials (ordering);
create index if not exists idx_marketing_faqs_ordering on public.marketing_faqs (ordering);
create index if not exists idx_marketing_navigation_links_position on public.marketing_navigation_links (position);

insert into public.marketing_highlights (id, slug, label, value, description, ordering, is_active)
values
  ('00000000-0000-0000-0000-000000000101', 'places-confirmees', 'Places confirmées', '1 200+', 'Voyageurs bordelais partis grâce à EventGo cette année.', 1, true),
  ('00000000-0000-0000-0000-000000000102', 'taux-confirmation', 'Taux de confirmation', '92%', 'Des départs atteignent le minimum requis en moins de 10 jours.', 2, true),
  ('00000000-0000-0000-0000-000000000103', 'economies-realisees', 'Économies réalisées', 'jusqu''à -35%', 'Tarifs négociés avec transporteurs, organisateurs et hébergeurs.', 3, true)
on conflict (slug) do update set
  label = excluded.label,
  value = excluded.value,
  description = excluded.description,
  ordering = excluded.ordering,
  is_active = excluded.is_active,
  updated_at = now();

insert into public.marketing_testimonials (id, slug, quote, author_name, author_role, highlight, initials, rating, ordering, is_featured)
values
  (
    '00000000-0000-0000-0000-000000000201',
    'claire-girondins',
    'EventGo a confirmé notre déplacement à Barcelone en 8 jours. Toute la logistique était réglée et nous avons économisé plus de 150 € par personne.',
    'Claire D.',
    'Capitaine des Girondins Club',
    'Groupe de 48 voyageurs',
    'CD',
    5,
    1,
    true
  ),
  (
    '00000000-0000-0000-0000-000000000202',
    'mathieu-techriver',
    'En tant que CE, nous avons enfin trouvé un partenaire réactif pour organiser des sorties collectives. Les reporting et les relances automatiques sont précieux.',
    'Mathieu L.',
    'Responsable CSE TechRiver',
    '6 événements validés',
    'ML',
    5,
    2,
    true
  )
on conflict (slug) do update set
  quote = excluded.quote,
  author_name = excluded.author_name,
  author_role = excluded.author_role,
  highlight = excluded.highlight,
  initials = excluded.initials,
  rating = excluded.rating,
  ordering = excluded.ordering,
  is_featured = excluded.is_featured,
  updated_at = now();

insert into public.marketing_faqs (id, slug, question, answer, ordering, is_active)
values
  (
    '00000000-0000-0000-0000-000000000301',
    'paiement-preinscription',
    'Dois-je payer lors de la pré-inscription ?',
    'La pré-inscription est gratuite. Vous ne payez que lorsque le seuil de participants est atteint et que le départ est confirmé.',
    1,
    true
  ),
  (
    '00000000-0000-0000-0000-000000000302',
    'seuil-non-atteint',
    'Que se passe-t-il si le minimum n''est pas atteint ?',
    'Nous proposons une nouvelle date, une alternative ou un remboursement complet. Vous pouvez annuler sans frais depuis votre espace membre.',
    2,
    true
  ),
  (
    '00000000-0000-0000-0000-000000000303',
    'tarifs-reduits',
    'Comment fonctionnent les tarifs réduits ?',
    'EventGo négocie des conditions de groupe auprès des partenaires. Plus la communauté participe, plus la réduction est importante.',
    3,
    true
  ),
  (
    '00000000-0000-0000-0000-000000000304',
    'offres-sur-mesure',
    'Proposez-vous des offres sur-mesure ?',
    'Oui, nous accompagnons entreprises, CSE et associations pour bâtir des opérations privatisées et accompagnées.',
    4,
    true
  )
on conflict (slug) do update set
  question = excluded.question,
  answer = excluded.answer,
  ordering = excluded.ordering,
  is_active = excluded.is_active,
  updated_at = now();

insert into public.marketing_navigation_links (id, slug, label, href, position, is_primary)
values
  ('00000000-0000-0000-0000-000000000401', 'evenements', 'Événements', '#evenements', 1, true),
  ('00000000-0000-0000-0000-000000000402', 'fonctionnement', 'Fonctionnement', '#fonctionnement', 2, true),
  ('00000000-0000-0000-0000-000000000403', 'avantages', 'Avantages', '#avantages', 3, true),
  ('00000000-0000-0000-0000-000000000404', 'faq', 'FAQ', '#faq', 4, true),
  ('00000000-0000-0000-0000-000000000405', 'contact', 'Contact', 'mailto:contact@eventgo.fr', 5, false)
on conflict (slug) do update set
  label = excluded.label,
  href = excluded.href,
  position = excluded.position,
  is_primary = excluded.is_primary,
  updated_at = now();

-- Sample RLS configuration snippets (adjust roles as needed)
-- alter table public.client_profiles enable row level security;
-- create policy "Clients read own profile" on public.client_profiles
--   for select using (auth.uid() = id);
-- create policy "Clients manage own profile" on public.client_profiles
--   for update using (auth.uid() = id);
commit;
