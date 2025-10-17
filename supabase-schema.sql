-- Schéma Supabase pour la plateforme de médiation (2024)
-- À exécuter avec les privilèges du rôle service.

begin;

begin;

create extension if not exists "uuid-ossp";

create table if not exists public.mediation_reports (
  id uuid primary key default uuid_generate_v4(),
  reference text not null unique,
  mediator_full_name text not null,
  mediator_email text not null,
  mediator_phone text not null,
  structure text not null,
  academy text not null,
  establishment_name text not null,
  establishment_uai text not null,
  report_date date not null,
  intervention_type text not null,
  issue_summary text not null,
  detailed_context text not null,
  actions_taken text not null,
  stakeholders text not null,
  follow_up_required boolean not null default false,
  follow_up_deadline date,
  follow_up_description text,
  confidentiality_level text not null check (confidentiality_level in ('restreint','diffusion-controlee','partage-inter-academies')),
  attachments text,
  status text not null default 'depose' check (status in ('depose','en_cours','clos')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mediation_followups (
  id uuid primary key default uuid_generate_v4(),
  report_id uuid not null references public.mediation_reports (id) on delete cascade,
  follow_up_date date not null,
  responsible_structure text not null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.mediation_audit_trail (
  id uuid primary key default uuid_generate_v4(),
  report_id uuid not null references public.mediation_reports (id) on delete cascade,
  event_type text not null,
  event_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_mediation_reports_reference on public.mediation_reports (reference);
create index if not exists idx_mediation_reports_academy on public.mediation_reports (academy);
create index if not exists idx_mediation_followups_report on public.mediation_followups (report_id);
create index if not exists idx_mediation_audit_trail_report on public.mediation_audit_trail (report_id);

create or replace function public.set_updated_at_timestamp()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_mediation_reports_updated_at on public.mediation_reports;

create trigger trg_mediation_reports_updated_at
before update on public.mediation_reports
for each row
execute function public.set_updated_at_timestamp();

commit;
