-- =====================================================================
-- Petit Futé Budget — QR codes uniques SANS compte (23/12/2026)
--
-- Chaque personne reçoit SON QR code. Il s'active une seule fois, sur un
-- seul téléphone (identifiant d'appareil aléatoire gardé dans l'app) :
--   • partagé à quelqu'un d'autre, il est refusé ;
--   • iPhone : l'app installée n'a pas la même mémoire que Safari, donc le
--     code peut passer UNE fois de Safari vers l'app installée (7 jours) ;
--   • la gérante crée, suit, désactive ou libère les codes depuis son app,
--     après avoir ouvert une fois son lien « clé gérante » (3 appareils max).
-- Les budgets restent dans les téléphones : rien de personnel ici.
-- Tout passe par la fonction Edge « pfb-licence » (clé service) : aucune
-- table ni fonction n'est accessible directement depuis Internet.
-- Idempotent.
-- =====================================================================

create table if not exists public.pfb_admin_keys (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  label text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.pfb_admin_devices (
  key_hash text not null references public.pfb_admin_keys(key_hash) on delete cascade,
  device_id text not null,
  appareil text not null default '',
  added_at timestamptz not null default now(),
  primary key (key_hash, device_id)
);

create table if not exists public.pfb_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^PFB-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'),
  buyer_name text not null default '',
  buyer_contact text not null default '',
  note text not null default '',
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  created_by text not null default '',
  device_id text,
  device_label text,
  installed boolean not null default false,
  redeemed_at timestamptz,
  last_seen_at timestamptz
);
create index if not exists pfb_codes_device on public.pfb_codes (device_id);
create index if not exists pfb_codes_created on public.pfb_codes (created_at desc);

create table if not exists public.pfb_attempts (
  device_id text not null,
  tried_at timestamptz not null default now()
);
create index if not exists pfb_attempts_device on public.pfb_attempts (device_id, tried_at desc);

alter table public.pfb_admin_keys enable row level security;
alter table public.pfb_admin_devices enable row level security;
alter table public.pfb_codes enable row level security;
alter table public.pfb_attempts enable row level security;

-- Clé gérante de Justine (seule l'empreinte SHA-256 est stockée)
insert into public.pfb_admin_keys(key_hash, label)
values ('49cbeca5cad73b3c89e274c90e1607eb1a2e0055c7a0e006ecdd3506cd2204ad', 'Justine')
on conflict do nothing;

-- ---------------------------------------------------------------------
create or replace function public.pfb_is_admin(p_device text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pfb_admin_devices where device_id = p_device);
$$;

create or replace function public.pfb_code_json(r public.pfb_codes) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'code', r.code, 'buyer_name', r.buyer_name, 'buyer_contact', r.buyer_contact, 'note', r.note,
    'status', r.status, 'created_at', r.created_at,
    'redeemed_email', case when r.redeemed_at is null then null else coalesce(nullif(r.device_label, ''), 'un téléphone') end,
    'redeemed_at', r.redeemed_at, 'last_seen_at', r.last_seen_at);
$$;

create or replace function public.pfb_nouveau_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sans I, O, 0, 1
  b bytea;
  c text;
begin
  loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := 'PFB-';
    for i in 0..7 loop
      c := c || substr(a, (get_byte(b, case when i < 4 then i else i + 6 end) % 32) + 1, 1);
      if i = 3 then c := c || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.pfb_codes where code = c);
  end loop;
  return c;
end $$;

-- Statut du téléphone (à chaque ouverture de l'app)
create or replace function public.pfb_statut(p_device text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.pfb_codes;
begin
  update public.pfb_codes set last_seen_at = now()
   where device_id = p_device and (last_seen_at is null or last_seen_at < now() - interval '10 minutes');
  select * into r from public.pfb_codes where device_id = p_device order by (status = 'active') desc, redeemed_at desc limit 1;
  return jsonb_build_object(
    'acces', public.pfb_is_admin(p_device) or coalesce(r.status = 'active', false),
    'gerante', public.pfb_is_admin(p_device),
    'code', r.code, 'statut', r.status);
end $$;

-- Activer un code sur ce téléphone
create or replace function public.pfb_activer(p_device text, p_code text, p_appareil text, p_installee boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_raw text;
  v_code text;
  r public.pfb_codes;
begin
  if (select count(*) from public.pfb_attempts where device_id = p_device and tried_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'raison', 'trop_d_essais');
  end if;
  v_raw := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if length(v_raw) = 11 and left(v_raw, 3) = 'PFB' then v_raw := substr(v_raw, 4); end if;
  if v_raw !~ '^[A-HJ-NP-Z2-9]{8}$' then
    insert into public.pfb_attempts(device_id) values (p_device);
    return jsonb_build_object('ok', false, 'raison', 'format');
  end if;
  v_code := 'PFB-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4);

  select * into r from public.pfb_codes where code = v_code for update;
  if not found then
    insert into public.pfb_attempts(device_id) values (p_device);
    return jsonb_build_object('ok', false, 'raison', 'inconnu');
  end if;
  if r.device_id = p_device then
    if r.status <> 'active' then return jsonb_build_object('ok', false, 'raison', 'desactive'); end if;
    return jsonb_build_object('ok', true, 'code', v_code, 'deja', true);
  end if;
  if r.status <> 'active' then return jsonb_build_object('ok', false, 'raison', 'desactive'); end if;
  if r.redeemed_at is not null then
    -- iPhone : une seule fois, de Safari vers l'app installée (stockage séparé)
    if not r.installed and coalesce(p_installee, false) and r.redeemed_at > now() - interval '7 days' then
      update public.pfb_codes set device_id = p_device, device_label = left(coalesce(p_appareil, ''), 80), installed = true, last_seen_at = now() where id = r.id;
      return jsonb_build_object('ok', true, 'code', v_code, 'transfert', true);
    end if;
    insert into public.pfb_attempts(device_id) values (p_device);
    return jsonb_build_object('ok', false, 'raison', 'deja_utilise');
  end if;
  update public.pfb_codes
     set device_id = p_device, device_label = left(coalesce(p_appareil, ''), 80), installed = coalesce(p_installee, false),
         redeemed_at = now(), last_seen_at = now()
   where id = r.id;
  return jsonb_build_object('ok', true, 'code', v_code);
end $$;

-- Ouvrir l'espace gérante avec la clé (jusqu'à 3 appareils : téléphone, app installée, ordinateur)
create or replace function public.pfb_gerante(p_device text, p_cle text, p_appareil text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_hash text;
  v_n int;
begin
  if (select count(*) from public.pfb_attempts where device_id = p_device and tried_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'raison', 'trop_d_essais');
  end if;
  v_hash := encode(sha256(convert_to(upper(regexp_replace(coalesce(p_cle, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex');
  if not exists (select 1 from public.pfb_admin_keys where key_hash = v_hash) then
    insert into public.pfb_attempts(device_id) values (p_device);
    return jsonb_build_object('ok', false, 'raison', 'inconnu');
  end if;
  if exists (select 1 from public.pfb_admin_devices where key_hash = v_hash and device_id = p_device) then
    return jsonb_build_object('ok', true, 'deja', true);
  end if;
  select count(*) into v_n from public.pfb_admin_devices where key_hash = v_hash;
  if v_n >= 3 then return jsonb_build_object('ok', false, 'raison', 'trop_d_appareils'); end if;
  insert into public.pfb_admin_devices(key_hash, device_id, appareil) values (v_hash, p_device, left(coalesce(p_appareil, ''), 80));
  return jsonb_build_object('ok', true);
end $$;

-- Gérante : liste, création, désactivation / réactivation / libération
create or replace function public.pfb_lister(p_device text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pfb_is_admin(p_device) then raise exception 'reserve_gerante' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(public.pfb_code_json(c) order by c.created_at desc) from public.pfb_codes c), '[]'::jsonb);
end $$;

create or replace function public.pfb_creer(p_device text, p_nom text, p_contact text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.pfb_codes;
begin
  if not public.pfb_is_admin(p_device) then raise exception 'reserve_gerante' using errcode = '42501'; end if;
  if coalesce(trim(p_nom), '') = '' then raise exception 'nom_obligatoire' using errcode = '22023'; end if;
  insert into public.pfb_codes(code, buyer_name, buyer_contact, note, created_by)
  values (public.pfb_nouveau_code(), left(trim(p_nom), 120), left(trim(coalesce(p_contact, '')), 160), left(trim(coalesce(p_note, '')), 300), 'gérante')
  returning * into r;
  return public.pfb_code_json(r);
end $$;

create or replace function public.pfb_modifier(p_device text, p_id uuid, p_action text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.pfb_codes;
begin
  if not public.pfb_is_admin(p_device) then raise exception 'reserve_gerante' using errcode = '42501'; end if;
  if p_action = 'desactiver' then
    update public.pfb_codes set status = 'revoked' where id = p_id returning * into r;
  elsif p_action = 'reactiver' then
    update public.pfb_codes set status = 'active' where id = p_id returning * into r;
  elsif p_action = 'liberer' then
    update public.pfb_codes set device_id = null, device_label = null, installed = false, redeemed_at = null, last_seen_at = null where id = p_id returning * into r;
  else
    raise exception 'action_inconnue' using errcode = '22023';
  end if;
  if r.id is null then raise exception 'code_introuvable' using errcode = 'P0002'; end if;
  return public.pfb_code_json(r);
end $$;

-- Droits : seule la fonction Edge (rôle service) peut appeler tout cela
revoke all on public.pfb_admin_keys, public.pfb_admin_devices, public.pfb_codes, public.pfb_attempts from anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'pfb_is_admin(text)', 'pfb_code_json(public.pfb_codes)', 'pfb_nouveau_code()', 'pfb_statut(text)',
    'pfb_activer(text, text, text, boolean)', 'pfb_gerante(text, text, text)', 'pfb_lister(text)',
    'pfb_creer(text, text, text, text)', 'pfb_modifier(text, uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;
