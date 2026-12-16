-- Compass reports table.
-- Apply against your Render Postgres database:
--   psql "$DATABASE_URL" -f db/schema.sql
-- or paste it into the Render dashboard's PSQL console.

create table if not exists public.reports (
  id uuid primary key,
  submitted_at timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb,
  answers jsonb not null default '[]'::jsonb,
  answers_count integer not null default 0,
  status text not null default 'new',
  notes jsonb not null default '""'::jsonb
);

alter table public.reports
  add column if not exists status text not null default 'new';

alter table public.reports
  add column if not exists notes jsonb not null default '""'::jsonb;

create index if not exists reports_submitted_at_idx
  on public.reports (submitted_at desc);

-- Key/value app settings (e.g. a customized questionnaire).
create table if not exists public.settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
