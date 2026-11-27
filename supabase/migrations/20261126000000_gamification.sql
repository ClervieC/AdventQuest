-- =====================================================================
-- Gamification :
--   1. Série : +1 hint à chaque palier de 5 jours gagnés d'affilée (5, 10, 15, 20).
--   5. Classement du jour : les meilleurs scores de la case du jour.
--   7. Avatar et titre (débloqués par les badges dans l'appli), affichés dans les classements.
--   8. Défi du week-end : un jeu de l'onglet Jeux imposé, avec son propre classement pendant 48 h.
-- À exécuter dans Supabase : SQL Editor > New query > coller > Run. Idempotente : peut être rejouée sans erreur.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 7. Avatar et titre (cosmétiques : les clés sont vérifiées, le déblocage est géré par l'appli)
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists avatar text;
alter table public.profiles add column if not exists title text;
alter table public.leaderboard add column if not exists avatar text;
alter table public.leaderboard add column if not exists title text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_key_format') then
    alter table public.profiles add constraint profiles_avatar_key_format check (avatar is null or avatar ~ '^[a-z0-9_]{1,24}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_title_key_format') then
    alter table public.profiles add constraint profiles_title_key_format check (title is null or title ~ '^[a-z0-9_]{1,24}$');
  end if;
end;
$$;

create or replace function public.set_cosmetics(p_avatar text, p_title text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_avatar text := nullif(trim(coalesce(p_avatar, '')), '');
  v_title text := nullif(trim(coalesce(p_title, '')), '');
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no_profile'; end if;
  if (v_avatar is not null and v_avatar !~ '^[a-z0-9_]{1,24}$') or (v_title is not null and v_title !~ '^[a-z0-9_]{1,24}$') then
    raise exception 'invalid_cosmetic';
  end if;
  update public.profiles set avatar = v_avatar, title = v_title where id = auth.uid();
  update public.leaderboard set avatar = v_avatar, title = v_title where user_id = auth.uid();
end;
$$;

-- État du joueur : on ajoute l'avatar et le titre (le reste est identique)
create or replace function public.get_player_state()
returns json
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  return json_build_object(
    'profile', case when v_profile.id is null then null
               else json_build_object(
                 'id', v_profile.id, 'username', v_profile.username, 'timezone', v_profile.timezone,
                 'role', v_profile.role, 'tester_days', to_json(v_profile.tester_days),
                 'avatar', v_profile.avatar, 'title', v_profile.title
               ) end,
    'current_day', public.current_day_for(v_uid),
    'hints', coalesce((select hints_available from public.player_hints where user_id = v_uid), 0),
    'progress', coalesce((
      select json_agg(json_build_object('day', day, 'fragment_won', fragment_won, 'best_score', best_score, 'attempts', attempts) order by day)
      from public.player_progress where user_id = v_uid
    ), '[]'::json)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Série récompensée : un palier ne rapporte qu'une fois (trace par jour gagné)
-- ---------------------------------------------------------------------
create table if not exists public.streak_rewards (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day smallint not null check (day between 1 and 24),
  streak smallint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.streak_rewards enable row level security;
-- Aucune policy : écrit uniquement par submit_attempt

-- Enregistrement d'une partie (version précédente + récompense de série)
create or replace function public.submit_attempt(p_day smallint, p_score integer, p_success boolean)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_current smallint;
  v_is_test boolean;
  v_already_won boolean;
  v_score integer := greatest(0, least(coalesce(p_score, 0), 100000));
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

-- ---------------------------------------------------------------------
-- 5. Classement du jour : meilleurs scores d'une case (jours gagnés seulement)
-- ---------------------------------------------------------------------
create or replace function public.day_leaderboard(p_day smallint)
returns table (user_id uuid, username text, avatar text, title text, score integer, is_tester boolean, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.avatar, p.title, pp.best_score, p.role in ('tester', 'admin'), p.id = auth.uid()
  from public.player_progress pp
  join public.profiles p on p.id = pp.user_id
  where auth.uid() is not null and pp.day = p_day and pp.fragment_won
  order by pp.best_score desc, pp.updated_at asc
  limit 50;
$$;

-- ---------------------------------------------------------------------
-- 8. Défi du week-end (du samedi 0 h au lundi 0 h, heure de Paris)
-- ---------------------------------------------------------------------
create table if not exists public.weekend_challenges (
  week_key date primary key,
  game text not null check (game ~ '^[a-z0-9_]{2,24}$'),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at)
);
alter table public.weekend_challenges enable row level security;

-- Les 4 week-ends de décembre 2026 : un jeu déjà débloqué par tout le monde à cette date
insert into public.weekend_challenges (week_key, game, starts_at, ends_at) values
  ('2026-12-05', 'stack',      timestamp '2026-12-05 00:00' at time zone 'Europe/Paris', timestamp '2026-12-07 00:00' at time zone 'Europe/Paris'),
  ('2026-12-12', 'fruitninja', timestamp '2026-12-12 00:00' at time zone 'Europe/Paris', timestamp '2026-12-14 00:00' at time zone 'Europe/Paris'),
  ('2026-12-19', 'whackamole', timestamp '2026-12-19 00:00' at time zone 'Europe/Paris', timestamp '2026-12-21 00:00' at time zone 'Europe/Paris'),
  ('2026-12-26', 'dodgeball',  timestamp '2026-12-26 00:00' at time zone 'Europe/Paris', timestamp '2026-12-28 00:00' at time zone 'Europe/Paris')
on conflict (week_key) do nothing;

create table if not exists public.weekend_scores (
  week_key date not null references public.weekend_challenges (week_key) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  score integer not null check (score > 0 and score <= 10000000),
  updated_at timestamptz not null default now(),
  primary key (week_key, user_id)
);
alter table public.weekend_scores enable row level security;

-- Défi en cours (ou, pour les testeurs et l'admin, le prochain en aperçu), avec mon meilleur score
create or replace function public.current_weekend_challenge()
returns json
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_row public.weekend_challenges;
  v_preview boolean := false;
begin
  if auth.uid() is null then return null; end if;
  select * into v_row from public.weekend_challenges where now() >= starts_at and now() < ends_at order by starts_at limit 1;
  if not found and exists (select 1 from public.profiles where id = auth.uid() and role in ('tester', 'admin')) then
    select * into v_row from public.weekend_challenges where starts_at > now() order by starts_at limit 1;
    v_preview := found;
  end if;
  if v_row.week_key is null then return null; end if;
  return json_build_object(
    'week_key', v_row.week_key,
    'game', v_row.game,
    'starts_at', v_row.starts_at,
    'ends_at', v_row.ends_at,
    'preview', v_preview,
    'my_score', (select s.score from public.weekend_scores s where s.week_key = v_row.week_key and s.user_id = auth.uid())
  );
end;
$$;

-- Enregistre un score du défi (pendant le week-end seulement) : on garde le meilleur. Renvoie mon rang.
create or replace function public.submit_weekend_score(p_week date, p_score integer)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
  v_best integer;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no_profile'; end if;
  if not exists (select 1 from public.weekend_challenges where week_key = p_week and now() >= starts_at and now() < ends_at) then
    raise exception 'weekend_closed';
  end if;
  if p_score is null or p_score <= 0 then return null; end if;
  insert into public.weekend_scores as ws (week_key, user_id, score) values (p_week, auth.uid(), least(p_score, 10000000))
  on conflict (week_key, user_id) do update
    set score = greatest(ws.score, excluded.score),
        updated_at = case when excluded.score > ws.score then now() else ws.updated_at end
  returning ws.score into v_best;
  return json_build_object(
    'best', v_best,
    'rank', (select count(*) + 1 from public.weekend_scores s where s.week_key = p_week and s.score > v_best)
  );
end;
$$;

create or replace function public.weekend_leaderboard(p_week date)
returns table (user_id uuid, username text, avatar text, title text, score integer, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.avatar, p.title, s.score, p.id = auth.uid()
  from public.weekend_scores s
  join public.profiles p on p.id = s.user_id
  where auth.uid() is not null and s.week_key = p_week
  order by s.score desc, s.updated_at asc
  limit 50;
$$;

-- ---------------------------------------------------------------------
-- Remise à zéro de la saison : efface aussi les paliers de série et les scores du week-end
-- ---------------------------------------------------------------------
create or replace function public.admin_reset_season()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_players integer;
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_admin'; end if;

  delete from public.player_progress where true;
  delete from public.streak_rewards where true;
  delete from public.weekend_scores where true;
  update public.player_hints set hints_available = 1, hints_used = 0 where true;
  update public.profiles set role = 'player', tester_days = '{}' where role = 'tester';
  update public.leaderboard l set
    total_score = 0,
    fragments_count = 0,
    streak = 0,
    is_tester = exists (select 1 from public.profiles p where p.id = l.user_id and p.role = 'admin'),
    updated_at = now()
  where true;

  select count(*) into v_players from public.profiles;
  return v_players;
end;
$$;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
revoke execute on function public.set_cosmetics(text, text) from public, anon;
revoke execute on function public.day_leaderboard(smallint) from public, anon;
revoke execute on function public.current_weekend_challenge() from public, anon;
revoke execute on function public.submit_weekend_score(date, integer) from public, anon;
revoke execute on function public.weekend_leaderboard(date) from public, anon;
grant execute on function public.set_cosmetics(text, text) to authenticated;
grant execute on function public.day_leaderboard(smallint) to authenticated;
grant execute on function public.current_weekend_challenge() to authenticated;
grant execute on function public.submit_weekend_score(date, integer) to authenticated;
grant execute on function public.weekend_leaderboard(date) to authenticated;
