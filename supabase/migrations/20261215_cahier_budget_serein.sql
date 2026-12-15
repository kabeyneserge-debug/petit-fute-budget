-- =====================================================================
-- Migration v2 « Cahier Budget Serein » — à exécuter UNE fois sur une base
-- déjà créée avec schema.sql (Supabase > SQL Editor). Idempotente : elle
-- n'efface rien et peut être relancée sans risque.
-- =====================================================================

-- Mes 4 objectifs, Notes, Mois n° 1, Mes astuces courses
alter table public.profiles add column if not exists objectives   jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists notes        text  not null default '';
alter table public.profiles add column if not exists start_month  text;
alter table public.profiles add column if not exists grocery_tips jsonb not null default '[]'::jsonb;

-- Abonnements : date de renouvellement
alter table public.fixed_expenses add column if not exists renewal date;

-- Suivi mensuel : Bilan du mois
alter table public.monthly_budgets add column if not exists review text not null default '';

-- Projet week-end (v1.1)
alter table public.travel_projects add column if not exists kind text not null default 'voyage';

-- Dépenses à prévoir (v1.1)
create table if not exists public.planned_expenses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month         text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  label         text not null check (char_length(label) between 1 and 120),
  amount        bigint not null check (amount >= 0),
  day_of_month  smallint not null default 1 check (day_of_month between 1 and 31),
  kind          text not null default 'facture' check (kind in ('facture','achat','autre')),
  done          boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.planned_expenses enable row level security;
drop policy if exists "propriétaire: lecture" on public.planned_expenses;
drop policy if exists "propriétaire: création" on public.planned_expenses;
drop policy if exists "propriétaire: modification" on public.planned_expenses;
drop policy if exists "propriétaire: suppression" on public.planned_expenses;
create policy "propriétaire: lecture" on public.planned_expenses for select to authenticated using ((select auth.uid()) = user_id);
create policy "propriétaire: création" on public.planned_expenses for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "propriétaire: modification" on public.planned_expenses for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propriétaire: suppression" on public.planned_expenses for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists planned_expenses_user_idx on public.planned_expenses (user_id);
grant select, insert, update, delete on public.planned_expenses to authenticated;
