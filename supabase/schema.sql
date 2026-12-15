-- =====================================================================
-- Petit Futé Budget — schéma Supabase (PostgreSQL)
-- Usage public multi-utilisateurs : chaque ligne appartient à un
-- utilisateur (auth.uid()) et la Row Level Security isole les données.
-- Montants : ENTIERS EN CENTIMES (bigint). 2 600,00 € = 260000.
-- À exécuter dans Supabase > SQL Editor (idempotent).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Horodatage automatique
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 1. Profil & photo de départ
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text not null default '' check (char_length(display_name) <= 80),
  annual_goal      text not null default '' check (char_length(annual_goal) <= 200),
  annual_goal_why  text not null default '' check (char_length(annual_goal_why) <= 280),
  pay_day          smallint not null default 1 check (pay_day between 1 and 31),
  envelope_names   text[] not null default array['Loisirs','Shopping','Maison','Santé','Imprévus'],
  onboarded        boolean not null default false,
  objectives       jsonb not null default '[]'::jsonb,   -- Mes 4 objectifs [{title,forDate,done}]
  notes            text not null default '' check (char_length(notes) <= 20000),
  start_month      text check (start_month is null or start_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),  -- « Mois n° 1 »
  grocery_tips     jsonb not null default '[]'::jsonb,   -- Mes astuces pour dépenser moins
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. Budget mensuel : revenus, solde d'ouverture, répartition, cases payées
-- ---------------------------------------------------------------------
create table if not exists public.monthly_budgets (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month            text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  income_lines     jsonb not null default '[]'::jsonb,   -- [{id,label,amount}]
  opening_balance  bigint not null default 0,
  allocations      jsonb not null default '{"envelopes":{},"emergency":0,"projects":{},"travel":0,"challenge":0}'::jsonb,
  paid_ids         text[] not null default '{}',
  small_victory    text not null default '' check (char_length(small_victory) <= 280),
  review           text not null default '' check (char_length(review) <= 2000),   -- Bilan du mois
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, month)
);

-- ---------------------------------------------------------------------
-- 3. Dépenses fixes & abonnements
-- ---------------------------------------------------------------------
create table if not exists public.fixed_expenses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 120),
  amount           bigint not null check (amount >= 0),
  day_of_month     smallint not null default 1 check (day_of_month between 1 and 31),
  is_subscription  boolean not null default false,
  keep             boolean not null default true,      -- « Garder ? »
  renewal          date,                                -- abonnement : renouvellement
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. Dettes & crédits avec échéancier
-- ---------------------------------------------------------------------
create table if not exists public.debts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 120),
  initial_total    bigint not null default 0 check (initial_total >= 0),
  monthly_payment  bigint not null check (monthly_payment > 0),
  remaining_due    bigint not null default 0 check (remaining_due >= 0),
  months_paid      integer not null default 0 check (months_paid >= 0),
  total_months     integer check (total_months is null or total_months > 0),
  reference_month  text not null check (reference_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  day_of_month     smallint not null default 1 check (day_of_month between 1 and 31),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. Dépenses annuelles lissées (Total ÷ 12)
-- ---------------------------------------------------------------------
create table if not exists public.annual_provisions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 120),
  annual_amount    bigint not null check (annual_amount >= 0),
  due_month        smallint check (due_month is null or due_month between 1 and 12),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. Budget cadeaux & fêtes (Total ÷ 12)
-- ---------------------------------------------------------------------
create table if not exists public.gift_budgets (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  occasion         text not null check (char_length(occasion) between 1 and 120),
  person           text not null default '' check (char_length(person) <= 120),
  date             date,
  planned          bigint not null default 0 check (planned >= 0),
  spent            bigint not null default 0 check (spent >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 7. Habitudes mémorisées par l'IA (essence, courses…)
-- ---------------------------------------------------------------------
create table if not exists public.recurring_habits (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 120),
  amount           bigint not null check (amount >= 0),
  frequency        text not null default 'monthly' check (frequency in ('weekly','monthly')),
  weekday          smallint not null default 6 check (weekday between 0 and 6),
  day_of_month     smallint not null default 1 check (day_of_month between 1 and 31),
  category         text not null default '' check (char_length(category) <= 60),
  history          jsonb not null default '[]'::jsonb,  -- [{date,amount,source}]
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 8. Mes 4 projets d'épargne
-- ---------------------------------------------------------------------
create table if not exists public.savings_projects (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 120),
  target           bigint not null check (target > 0),
  target_date      date,
  why              text not null default '' check (char_length(why) <= 280),
  contributions    jsonb not null default '[]'::jsonb,  -- [{id,date,amount,note}]
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create or replace function public.limit_savings_projects()
returns trigger language plpgsql as $$
begin
  -- Un upsert (INSERT … ON CONFLICT) d'un projet existant n'est pas une création
  if exists (select 1 from public.savings_projects where id = new.id) then
    return new;
  end if;
  if (select count(*) from public.savings_projects where user_id = new.user_id) >= 4 then
    raise exception 'Maximum 4 projets d''épargne simultanés';
  end if;
  return new;
end $$;

drop trigger if exists savings_projects_limit on public.savings_projects;
create trigger savings_projects_limit before insert on public.savings_projects
  for each row execute function public.limit_savings_projects();

-- ---------------------------------------------------------------------
-- 9. Mon projet voyage
-- ---------------------------------------------------------------------
create table if not exists public.travel_projects (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind             text not null default 'voyage' check (kind in ('voyage','weekend')),
  destination      text not null default '' check (char_length(destination) <= 120),
  departure_date   date,
  duration_days    integer not null default 7 check (duration_days between 0 and 365),
  travelers        integer not null default 1 check (travelers between 1 and 50),
  lines            jsonb not null default '[]'::jsonb,  -- [{id,label,planned,actual}]
  wishes           text[] not null default '{}',
  contributions    jsonb not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Mises à jour d'une base existante (migration douce, sans perte de données)
alter table public.travel_projects add column if not exists kind text not null default 'voyage';
alter table public.profiles add column if not exists objectives jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists notes text not null default '';
alter table public.profiles add column if not exists start_month text;
alter table public.profiles add column if not exists grocery_tips jsonb not null default '[]'::jsonb;
alter table public.fixed_expenses add column if not exists renewal date;
alter table public.monthly_budgets add column if not exists review text not null default '';

-- ---------------------------------------------------------------------
-- 10. Fonds d'urgence (une ligne par utilisateur)
-- ---------------------------------------------------------------------
create table if not exists public.emergency_fund (
  user_id              uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  target_months        smallint not null default 3 check (target_months between 1 and 12),
  essentials_override  bigint check (essentials_override is null or essentials_override >= 0),
  contributions        jsonb not null default '[]'::jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 11. Défi des 100 cases (une ligne par utilisateur)
-- ---------------------------------------------------------------------
create table if not exists public.challenge_100 (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  case_value       bigint not null default 500 check (case_value > 0),
  checks           jsonb not null default '[]'::jsonb,  -- [{n,date}]
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 12. Sas « Avant d'acheter… » (pause de 7 jours)
-- ---------------------------------------------------------------------
create table if not exists public.wishlist_7days (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item             text not null check (char_length(item) between 1 and 120),
  price            bigint not null check (price >= 0),
  added_on         date not null default current_date,
  review_on        date not null default (current_date + 7),
  decision         text not null default 'pending' check (decision in ('pending','buy','renounce')),
  decided_on       date,
  transfer_to      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 13. Journal des dépenses
-- ---------------------------------------------------------------------
create table if not exists public.daily_expenses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date             date not null default current_date,
  description      text not null default '' check (char_length(description) <= 160),
  category         text not null default 'Imprévus' check (char_length(category) <= 60),
  amount           bigint not null check (amount >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 14. Mes victoires financières
-- ---------------------------------------------------------------------
create table if not exists public.victories (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 160),
  date             date not null default current_date,
  done             boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 15. Dépenses à prévoir (factures en attente, achats prévus) pour un mois donné
-- ---------------------------------------------------------------------
create table if not exists public.planned_expenses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month            text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  label            text not null check (char_length(label) between 1 and 120),
  amount           bigint not null check (amount >= 0),
  day_of_month     smallint not null default 1 check (day_of_month between 1 and 31),
  kind             text not null default 'facture' check (kind in ('facture','achat','autre')),
  done             boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Index, déclencheurs updated_at et ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
create index if not exists daily_expenses_user_date_idx on public.daily_expenses (user_id, date);

do $$
declare
  t text;
  owned text[] := array[
    'monthly_budgets','fixed_expenses','debts','annual_provisions','gift_budgets',
    'recurring_habits','savings_projects','travel_projects','emergency_fund',
    'challenge_100','wishlist_7days','daily_expenses','victories','planned_expenses'
  ];
begin
  -- Profils : la clé est l'id de l'utilisateur
  execute 'alter table public.profiles enable row level security';
  execute 'drop trigger if exists set_updated_at on public.profiles';
  execute 'create trigger set_updated_at before update on public.profiles for each row execute function public.set_updated_at()';
  execute 'drop policy if exists "profil: lecture" on public.profiles';
  execute 'drop policy if exists "profil: création" on public.profiles';
  execute 'drop policy if exists "profil: modification" on public.profiles';
  execute 'drop policy if exists "profil: suppression" on public.profiles';
  execute 'create policy "profil: lecture" on public.profiles for select to authenticated using ((select auth.uid()) = id)';
  execute 'create policy "profil: création" on public.profiles for insert to authenticated with check ((select auth.uid()) = id)';
  execute 'create policy "profil: modification" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id)';
  execute 'create policy "profil: suppression" on public.profiles for delete to authenticated using ((select auth.uid()) = id)';

  -- Toutes les autres tables : user_id = auth.uid()
  foreach t in array owned loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user_idx', t);
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
    execute format('drop policy if exists "propriétaire: lecture" on public.%I', t);
    execute format('drop policy if exists "propriétaire: création" on public.%I', t);
    execute format('drop policy if exists "propriétaire: modification" on public.%I', t);
    execute format('drop policy if exists "propriétaire: suppression" on public.%I', t);
    execute format('create policy "propriétaire: lecture" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "propriétaire: création" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "propriétaire: modification" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "propriétaire: suppression" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Les visiteurs non connectés (rôle anon) n'ont accès à rien.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------------------------------------------------------------------
-- RGPD : l'utilisateur peut supprimer son compte et toutes ses données
-- (les tables sont en ON DELETE CASCADE sur auth.users).
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Non authentifié';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------
-- (Optionnel) Nettoyage des comptes « test immédiat » anonymes inactifs
-- depuis 30 jours. À planifier avec l'extension pg_cron :
--   select cron.schedule('purge-anonymes', '0 3 * * *', $$
--     delete from auth.users
--     where is_anonymous and coalesce(last_sign_in_at, created_at) < now() - interval '30 days';
--   $$);
-- ---------------------------------------------------------------------
