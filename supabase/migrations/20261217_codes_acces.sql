-- =====================================================================
-- Petit Futé Budget — Codes d'accès uniques (v2.2, 17/12/2026)
--
-- La gérante vend l'app : chaque personne reçoit SON QR code.
--   • un code ne s'active qu'une seule fois, sur un seul compte ;
--   • la gérante voit à qui elle l'a donné, qui l'a activé et quand ;
--   • elle peut désactiver un code (la personne perd l'accès) ou le libérer ;
--   • sans accès valide, les données budget sont inaccessibles (RLS).
--
-- Idempotent : peut être exécuté plusieurs fois sans rien casser.
--
-- Devenir gérante : la gérante ouvre une fois le lien « clé gérante »
-- (…/petit-fute-budget/?gerante=GERANTE-XXXX-…) depuis son compte. La clé
-- s'utilise une seule fois ; seule son empreinte SHA-256 est stockée ici.
-- Nouvelle clé (si besoin) :
--   insert into public.admin_keys(key_hash, label)
--   values (encode(sha256(convert_to('GERANTEXXXXXXXXXXXXXXXX', 'UTF8')), 'hex'), 'Prénom');
-- (la clé en MAJUSCULES, sans tirets). Ou directement par e-mail :
--   insert into public.app_admins(email) values ('prenom@exemple.fr') on conflict do nothing;
-- =====================================================================

-- 1. Gérantes (repérées par leur e-mail CONFIRMÉ) — invisible depuis l'app
create table if not exists public.app_admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;

-- 2. Les codes
create table if not exists public.access_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^PFB-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'),
  buyer_name text not null default '',
  buyer_contact text not null default '',
  note text not null default '',
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  redeemed_by uuid unique references auth.users(id) on delete set null,
  redeemed_email text,
  redeemed_at timestamptz,
  last_seen_at timestamptz
);
create index if not exists access_codes_created_at on public.access_codes (created_at desc);
alter table public.access_codes enable row level security;

-- 3. Essais ratés (empêche de deviner un code au hasard : 10 essais par heure)
create table if not exists public.access_code_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index if not exists access_code_attempts_user on public.access_code_attempts (user_id, tried_at desc);
alter table public.access_code_attempts enable row level security;

-- 3 bis. Clés gérante à usage unique (seule l'empreinte est stockée)
create table if not exists public.admin_keys (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  label text not null default '',
  claimed_by uuid references auth.users(id) on delete set null,
  claimed_email text,
  claimed_at timestamptz
);
alter table public.admin_keys enable row level security;
insert into public.admin_keys(key_hash, label)
values ('49cbeca5cad73b3c89e274c90e1607eb1a2e0055c7a0e006ecdd3506cd2204ad', 'Justine')
on conflict do nothing;

-- 4. Qui est gérante ? Qui a accès ?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join public.app_admins a on a.email = lower(u.email)
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  );
$$;

create or replace function public.has_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.access_codes c
    where c.redeemed_by = (select auth.uid()) and c.status = 'active'
  );
$$;

-- 5. Mon accès (appelé à l'ouverture de l'app ; met à jour « vu le »)
create or replace function public.my_access() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  r public.access_codes;
begin
  if v_uid is null then
    return jsonb_build_object('has_access', false, 'is_admin', false, 'code', null, 'code_status', null);
  end if;
  update public.access_codes set last_seen_at = now()
   where redeemed_by = v_uid and (last_seen_at is null or last_seen_at < now() - interval '10 minutes');
  select * into r from public.access_codes where redeemed_by = v_uid order by redeemed_at desc limit 1;
  return jsonb_build_object('has_access', public.has_access(), 'is_admin', public.is_admin(), 'code', r.code, 'code_status', r.status);
end $$;

-- 6. Activer un code (une seule fois, sur le compte connecté)
create or replace function public.redeem_access_code(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_raw text;
  v_code text;
  r public.access_codes;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'raison', 'non_connecte'); end if;
  select email into v_email from auth.users where id = v_uid;
  if coalesce(v_email, '') = '' then return jsonb_build_object('ok', false, 'raison', 'compte_sans_email'); end if;
  if (select count(*) from public.access_code_attempts where user_id = v_uid and tried_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'raison', 'trop_d_essais');
  end if;

  -- Saisie tolérante : minuscules, espaces, tirets oubliés, « PFB » facultatif
  v_raw := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if length(v_raw) = 11 and left(v_raw, 3) = 'PFB' then v_raw := substr(v_raw, 4); end if;
  if v_raw !~ '^[A-HJ-NP-Z2-9]{8}$' then
    insert into public.access_code_attempts(user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'raison', 'format');
  end if;
  v_code := 'PFB-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4);

  select * into r from public.access_codes where code = v_code for update;
  if not found then
    insert into public.access_code_attempts(user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'raison', 'inconnu');
  end if;
  if r.redeemed_by = v_uid then
    if r.status <> 'active' then return jsonb_build_object('ok', false, 'raison', 'desactive'); end if;
    return jsonb_build_object('ok', true, 'code', v_code, 'deja', true);
  end if;
  if r.status <> 'active' then return jsonb_build_object('ok', false, 'raison', 'desactive'); end if;
  if r.redeemed_at is not null then
    insert into public.access_code_attempts(user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'raison', 'deja_utilise');
  end if;
  -- Déjà un accès actif : on ne « consomme » pas un deuxième code
  if exists (select 1 from public.access_codes where redeemed_by = v_uid and status = 'active') then
    return jsonb_build_object('ok', true, 'code', v_code, 'deja', true, 'non_consomme', true);
  end if;

  update public.access_codes
     set redeemed_by = v_uid, redeemed_email = lower(v_email), redeemed_at = now(), last_seen_at = now()
   where id = r.id;
  return jsonb_build_object('ok', true, 'code', v_code);
end $$;

-- 7. Gérante : créer un code (généré côté serveur, unique, 32⁸ possibilités)
create or replace function public.create_access_code(p_buyer_name text, p_buyer_contact text default '', p_note text default '')
returns public.access_codes
language plpgsql volatile security definer set search_path = '' as $$
declare
  a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sans I, O, 0, 1 (pas de confusion)
  b bytea;
  c text;
  r public.access_codes;
begin
  if not public.is_admin() then raise exception 'reserve_gerante' using errcode = '42501'; end if;
  if coalesce(trim(p_buyer_name), '') = '' then raise exception 'nom_obligatoire' using errcode = '22023'; end if;
  loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := 'PFB-';
    for i in 0..7 loop
      c := c || substr(a, (get_byte(b, case when i < 4 then i else i + 6 end) % 32) + 1, 1);
      if i = 3 then c := c || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.access_codes where code = c);
  end loop;
  insert into public.access_codes(code, buyer_name, buyer_contact, note, created_by)
  values (c, left(trim(p_buyer_name), 120), left(trim(coalesce(p_buyer_contact, '')), 160), left(trim(coalesce(p_note, '')), 300), (select auth.uid()))
  returning * into r;
  return r;
end $$;

-- 7 bis. Ouvrir l'espace gérante avec la clé reçue (une seule fois, sur un compte e-mail confirmé)
create or replace function public.claim_admin_key(p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_confirmed timestamptz;
  v_hash text;
  r public.admin_keys;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'raison', 'non_connecte'); end if;
  select email, email_confirmed_at into v_email, v_confirmed from auth.users where id = v_uid;
  if coalesce(v_email, '') = '' or v_confirmed is null then return jsonb_build_object('ok', false, 'raison', 'compte_sans_email'); end if;
  if (select count(*) from public.access_code_attempts where user_id = v_uid and tried_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'raison', 'trop_d_essais');
  end if;
  v_hash := encode(sha256(convert_to(upper(regexp_replace(coalesce(p_key, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex');
  select * into r from public.admin_keys where key_hash = v_hash for update;
  if not found then
    insert into public.access_code_attempts(user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'raison', 'inconnu');
  end if;
  if r.claimed_at is not null and r.claimed_by is distinct from v_uid then
    insert into public.access_code_attempts(user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'raison', 'deja_utilise');
  end if;
  update public.admin_keys set claimed_by = v_uid, claimed_email = lower(v_email), claimed_at = coalesce(claimed_at, now()) where key_hash = v_hash;
  insert into public.app_admins(email) values (lower(v_email)) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- 8. Gérante : désactiver / réactiver / libérer un code
create or replace function public.admin_update_access_code(p_id uuid, p_action text)
returns public.access_codes
language plpgsql volatile security definer set search_path = '' as $$
declare r public.access_codes;
begin
  if not public.is_admin() then raise exception 'reserve_gerante' using errcode = '42501'; end if;
  if p_action = 'desactiver' then
    update public.access_codes set status = 'revoked' where id = p_id returning * into r;
  elsif p_action = 'reactiver' then
    update public.access_codes set status = 'active' where id = p_id returning * into r;
  elsif p_action = 'liberer' then
    update public.access_codes set redeemed_by = null, redeemed_email = null, redeemed_at = null, last_seen_at = null where id = p_id returning * into r;
  else
    raise exception 'action_inconnue' using errcode = '22023';
  end if;
  if r.id is null then raise exception 'code_introuvable' using errcode = 'P0002'; end if;
  return r;
end $$;

-- 9. Droits : tout passe par les fonctions ; seule la gérante lit la liste
revoke all on public.app_admins, public.access_code_attempts, public.admin_keys from anon, authenticated;
revoke all on public.access_codes from anon;
revoke insert, update, delete on public.access_codes from authenticated;
grant select on public.access_codes to authenticated; -- filtré par la policy : seule la gérante voit des lignes
drop policy if exists "codes : la gérante lit" on public.access_codes;
create policy "codes : la gérante lit" on public.access_codes for select to authenticated using ((select public.is_admin()));

revoke all on function public.is_admin() from public, anon;
revoke all on function public.has_access() from public, anon;
revoke all on function public.my_access() from public, anon;
revoke all on function public.redeem_access_code(text) from public, anon;
revoke all on function public.create_access_code(text, text, text) from public, anon;
revoke all on function public.admin_update_access_code(uuid, text) from public, anon;
revoke all on function public.claim_admin_key(text) from public, anon;
grant execute on function public.is_admin(), public.has_access(), public.my_access(), public.redeem_access_code(text),
  public.create_access_code(text, text, text), public.admin_update_access_code(uuid, text), public.claim_admin_key(text) to authenticated;

-- 10. Le budget n'est lisible et modifiable qu'avec un accès valide
do $$
declare
  t text;
  owned text[] := array[
    'monthly_budgets','fixed_expenses','debts','annual_provisions','gift_budgets',
    'recurring_habits','savings_projects','travel_projects','emergency_fund',
    'challenge_100','wishlist_7days','daily_expenses','victories','planned_expenses'
  ];
begin
  execute 'drop policy if exists "profil: lecture" on public.profiles';
  execute 'drop policy if exists "profil: création" on public.profiles';
  execute 'drop policy if exists "profil: modification" on public.profiles';
  execute 'drop policy if exists "profil: suppression" on public.profiles';
  execute 'create policy "profil: lecture" on public.profiles for select to authenticated using ((select auth.uid()) = id and (select public.has_access()))';
  execute 'create policy "profil: création" on public.profiles for insert to authenticated with check ((select auth.uid()) = id and (select public.has_access()))';
  execute 'create policy "profil: modification" on public.profiles for update to authenticated using ((select auth.uid()) = id and (select public.has_access())) with check ((select auth.uid()) = id)';
  execute 'create policy "profil: suppression" on public.profiles for delete to authenticated using ((select auth.uid()) = id)';
  foreach t in array owned loop
    execute format('drop policy if exists "propriétaire: lecture" on public.%I', t);
    execute format('drop policy if exists "propriétaire: création" on public.%I', t);
    execute format('drop policy if exists "propriétaire: modification" on public.%I', t);
    execute format('drop policy if exists "propriétaire: suppression" on public.%I', t);
    execute format('create policy "propriétaire: lecture" on public.%I for select to authenticated using ((select auth.uid()) = user_id and (select public.has_access()))', t);
    execute format('create policy "propriétaire: création" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id and (select public.has_access()))', t);
    execute format('create policy "propriétaire: modification" on public.%I for update to authenticated using ((select auth.uid()) = user_id and (select public.has_access())) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "propriétaire: suppression" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
