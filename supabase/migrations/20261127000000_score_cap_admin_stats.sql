-- =====================================================================
-- 1. Plafond de score : un jour rapporte au plus 3 000 points (barème de l'appli : 1 000 à 2 000 + bonus jusqu'à
--    1 000). Avant, le serveur acceptait jusqu'à 100 000 : un tricheur pouvait envoyer un score inventé à l'API.
--    Les scores déjà enregistrés au-dessus de 3 000 sont ramenés à 3 000.
-- 7. Statistiques pour l'admin : joueurs, et pour chaque jour : participants, gagnants, essais, score moyen.
-- À exécuter dans Supabase : SQL Editor > New query > coller > Run. Idempotente : peut être rejouée sans erreur.
-- =====================================================================

-- Enregistrement d'une partie (version de la gamification, avec le plafond à 3 000)
create or replace function public.submit_attempt(p_day smallint, p_score integer, p_success boolean)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_current smallint;
  v_is_test boolean;
  v_already_won boolean;
  -- Barème du calendrier : 3 000 points au plus par jour (2 000 de partie + 1 000 de bonus, voir constants/scoring.ts)
  v_score integer := greatest(0, least(coalesce(p_score, 0), 3000));
  v_row public.player_progress;
  v_streak smallint := 0;
  v_reward boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'no_profile';
  end if;
  if p_day is null or p_day not between 1 and 24 then
    raise exception 'day_not_playable';
  end if;

  v_current := public.current_day_for(v_uid);
  v_is_test := p_day is distinct from v_current and public.can_test_day(v_uid, p_day);
  if p_day is distinct from v_current and not v_is_test then
    raise exception 'day_not_playable' using hint = format('Jour courant : %s', v_current);
  end if;
  -- Le portail du boss exige 12 fragments, sauf pour une partie de test
  if p_day = 24 and not v_is_test and (
    select count(*) from public.player_progress where user_id = v_uid and fragment_won and day < 24
  ) < 12 then
    raise exception 'boss_locked';
  end if;

  select coalesce(bool_or(fragment_won), false) into v_already_won
  from public.player_progress where user_id = v_uid and day = p_day;

  insert into public.player_progress as pp (user_id, day, fragment_won, best_score, attempts, updated_at)
  values (v_uid, p_day, coalesce(p_success, false), v_score, 1, now())
  on conflict (user_id, day) do update set
    fragment_won = pp.fragment_won or excluded.fragment_won,
    best_score = greatest(pp.best_score, excluded.best_score),
    attempts = pp.attempts + 1,
    updated_at = now()
  returning * into v_row;

  -- Les hints ne se gagnent que sur les vraies parties du jour
  if coalesce(p_success, false) and not v_already_won and not v_is_test then
    perform public.award_hint_for_day(v_uid, p_day);
  end if;
  perform public.refresh_leaderboard(v_uid);

  -- Série : +1 hint à chaque palier de 5 jours d'affilée (une seule fois par palier)
  select coalesce(streak, 0) into v_streak from public.leaderboard where user_id = v_uid;
  if coalesce(p_success, false) and not v_already_won and not v_is_test and v_streak > 0 and v_streak % 5 = 0 then
    insert into public.streak_rewards (user_id, day, streak) values (v_uid, p_day, v_streak) on conflict do nothing;
    if found then
      update public.player_hints set hints_available = hints_available + 1 where user_id = v_uid;
      v_reward := true;
    end if;
  end if;

  return json_build_object(
    'progress', json_build_object('day', v_row.day, 'fragment_won', v_row.fragment_won, 'best_score', v_row.best_score, 'attempts', v_row.attempts),
    'hints', (select hints_available from public.player_hints where user_id = v_uid),
    'current_day', v_current,
    'streak', coalesce(v_streak, 0),
    'streak_reward', v_reward
  );
end;
$$;

update public.player_progress set best_score = 3000, updated_at = now() where best_score > 3000;
select public.refresh_leaderboard(p.id)
from public.profiles p
where exists (select 1 from public.player_progress pp where pp.user_id = p.id and pp.best_score = 3000);

-- ---------------------------------------------------------------------
-- 7. Statistiques (admins seulement)
-- ---------------------------------------------------------------------
create or replace function public.admin_stats()
returns json
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_admin'; end if;
  return json_build_object(
    'players', (select count(*) from public.profiles),
    'active_players', (select count(distinct user_id) from public.player_progress),
    'google_players', (select count(distinct i.user_id) from auth.identities i join public.profiles p on p.id = i.user_id where i.provider = 'google'),
    'avg_fragments', (select coalesce(round(avg(fragments_count)::numeric, 1), 0) from public.leaderboard where fragments_count > 0),
    'current_day', public.current_day_for(auth.uid()),
    'days', coalesce((
      select json_agg(json_build_object(
        'day', d.day,
        'players', d.players,
        'winners', d.winners,
        'attempts', d.attempts,
        'avg_attempts', d.avg_attempts,
        'avg_score', d.avg_score
      ) order by d.day)
      from (
        select pp.day,
               count(*) as players,
               count(*) filter (where pp.fragment_won) as winners,
               sum(pp.attempts) as attempts,
               round(avg(pp.attempts)::numeric, 1) as avg_attempts,
               coalesce(round(avg(pp.best_score) filter (where pp.fragment_won)), 0) as avg_score
        from public.player_progress pp
        group by pp.day
      ) d
    ), '[]'::json)
  );
end;
$$;

revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
