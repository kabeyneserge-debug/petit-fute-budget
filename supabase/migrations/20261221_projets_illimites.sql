-- Petit Futé Budget — projets d'épargne : on peut en ajouter autant qu'on veut (21/12/2026)
-- L'ancienne limite de 4 projets passe à 50 (simple garde-fou contre les abus).
create or replace function public.limit_savings_projects()
returns trigger language plpgsql as $$
begin
  -- Un upsert (INSERT … ON CONFLICT) d'un projet existant n'est pas une création
  if exists (select 1 from public.savings_projects where id = new.id) then
    return new;
  end if;
  if (select count(*) from public.savings_projects where user_id = new.user_id) >= 50 then
    raise exception 'Maximum 50 projets d''épargne simultanés';
  end if;
  return new;
end $$;
