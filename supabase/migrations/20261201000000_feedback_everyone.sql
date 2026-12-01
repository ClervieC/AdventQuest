-- =====================================================================
-- Avis ouverts à tous les joueurs (plus seulement testeurs / admin)
-- - après chaque partie : un avis sur le jeu (day = 1 à 24, jour du calendrier)
-- - dans le profil : un retour général sur le site (day = 0)
-- Garde-fou anti-spam : 20 avis maximum par joueur sur 24 h glissantes.
-- Idempotente : peut être rejouée sans erreur.
-- =====================================================================

-- day = 0 : retour général (pas lié à un jeu)
alter table public.feedback drop constraint if exists feedback_day_check;
alter table public.feedback add constraint feedback_day_check check (day between 0 and 24);

create index if not exists feedback_user_created_idx on public.feedback (user_id, created_at desc);

create or replace function public.submit_feedback(p_day smallint, p_liked text, p_to_change text, p_rating smallint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id = auth.uid();
  if v_profile.id is null then raise exception 'not_authenticated'; end if;
  if p_day is null or p_day < 0 or p_day > 24 then raise exception 'invalid_day'; end if;
  if p_rating is not null and (p_rating < 1 or p_rating > 5) then raise exception 'invalid_rating'; end if;
  if coalesce(trim(p_liked), '') = '' and coalesce(trim(p_to_change), '') = '' and p_rating is null then
    raise exception 'empty_feedback';
  end if;
  if (select count(*) from public.feedback
      where user_id = v_profile.id and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'too_much_feedback';
  end if;
  insert into public.feedback (user_id, username, day, liked, to_change, rating)
  values (v_profile.id, v_profile.username, p_day, left(coalesce(trim(p_liked), ''), 2000), left(coalesce(trim(p_to_change), ''), 2000), p_rating);
end;
$$;

revoke execute on function public.submit_feedback(smallint, text, text, smallint) from public, anon;
grant execute on function public.submit_feedback(smallint, text, text, smallint) to authenticated;

-- ---------------------------------------------------------------------
-- Stats admin : note moyenne et nombre d'avis par jour (0 = retours généraux)
-- ---------------------------------------------------------------------
create or replace function public.admin_feedback_ratings()
returns table (day smallint, feedback_count integer, ratings_count integer, avg_rating numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_admin'; end if;
  return query
    select f.day, count(*)::integer, count(f.rating)::integer, round(avg(f.rating)::numeric, 1)
    from public.feedback f
    group by f.day
    order by f.day;
end;
$$;

revoke execute on function public.admin_feedback_ratings() from public, anon;
grant execute on function public.admin_feedback_ratings() to authenticated;
