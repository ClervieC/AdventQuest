-- =====================================================================
-- Classement : départage des égalités
-- À score total égal, l'ordre est : plus de fragments, puis plus longue série 🔥, puis celui qui a atteint
-- ce score en premier. (L'appli affiche le même rang aux joueurs qui ont le même score.)
--
-- score_reached_at : date à laquelle le score total a changé pour la dernière fois. Mise à jour par un trigger,
-- quel que soit le code qui modifie le classement (partie jouée, rééquilibrage, remise à zéro de saison...).
-- updated_at ne convient pas : il change à chaque partie, même sans nouveau score.
-- Idempotente : peut être rejouée sans erreur.
-- =====================================================================

alter table public.leaderboard add column if not exists score_reached_at timestamptz;

-- Lignes existantes : date approximative = dernière partie enregistrée du joueur (sinon sa date d'inscription au classement)
update public.leaderboard l
set score_reached_at = coalesce(
  (select max(pp.updated_at) from public.player_progress pp where pp.user_id = l.user_id and pp.best_score > 0),
  l.updated_at
)
where l.score_reached_at is null;

alter table public.leaderboard alter column score_reached_at set default now();
alter table public.leaderboard alter column score_reached_at set not null;

create or replace function public.leaderboard_score_reached_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.score_reached_at := coalesce(new.score_reached_at, now());
  elsif new.total_score is distinct from old.total_score then
    new.score_reached_at := now();
  else
    new.score_reached_at := old.score_reached_at; -- personne ne peut la reculer à la main
  end if;
  return new;
end;
$$;

drop trigger if exists leaderboard_score_reached_at on public.leaderboard;
create trigger leaderboard_score_reached_at
  before insert or update on public.leaderboard
  for each row execute function public.leaderboard_score_reached_at();

-- Index du tri complet du classement
drop index if exists public.leaderboard_ranking_idx;
create index if not exists leaderboard_ranking_idx
  on public.leaderboard (total_score desc, fragments_count desc, streak desc, score_reached_at asc, user_id);

-- ---------------------------------------------------------------------
-- Classement du jour : même logique. Départage par « meilleur score atteint en premier ».
-- (player_progress.updated_at change à chaque tentative, même ratée : rejouer faisait perdre l'égalité.)
-- ---------------------------------------------------------------------
alter table public.player_progress add column if not exists best_score_at timestamptz;
update public.player_progress set best_score_at = updated_at where best_score_at is null;
alter table public.player_progress alter column best_score_at set default now();
alter table public.player_progress alter column best_score_at set not null;

create or replace function public.player_progress_best_score_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.best_score_at := coalesce(new.best_score_at, now());
  elsif new.best_score is distinct from old.best_score then
    new.best_score_at := now();
  else
    new.best_score_at := old.best_score_at;
  end if;
  return new;
end;
$$;

drop trigger if exists player_progress_best_score_at on public.player_progress;
create trigger player_progress_best_score_at
  before insert or update on public.player_progress
  for each row execute function public.player_progress_best_score_at();

create or replace function public.day_leaderboard(p_day smallint)
returns table (user_id uuid, username text, avatar text, title text, score integer, is_tester boolean, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.avatar, p.title, pp.best_score, p.role in ('tester', 'admin'), p.id = auth.uid()
  from public.player_progress pp
  join public.profiles p on p.id = pp.user_id
  where auth.uid() is not null and pp.day = p_day and pp.fragment_won
  order by pp.best_score desc, pp.best_score_at asc, p.id
  limit 50;
$$;
