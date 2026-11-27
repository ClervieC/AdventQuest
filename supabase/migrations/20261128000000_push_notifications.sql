-- Notifications push web (site ajouté à l'écran d'accueil, ou navigateur d'ordinateur / Android).
-- - push_subscriptions : un abonnement par appareil (l'adresse du service push du navigateur et ses clés).
--   Le joueur voit et supprime les siens ; l'enregistrement passe par save_push_subscription.
-- - push_targets() : pour l'envoi quotidien (fonction api/daily-push.mjs sur Vercel, clé service_role seulement),
--   chaque abonnement avec le jour courant du joueur, s'il l'a déjà gagné et sa série en cours.
-- Rejouable sans risque (if not exists / create or replace).

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 100),
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

-- Enregistre (ou réattribue) l'abonnement de cet appareil au joueur connecté.
-- Un même appareil passé d'un compte à l'autre : l'ancienne ligne est remplacée.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_locale text default 'fr')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, locale)
  values (v_uid, p_endpoint, p_p256dh, p_auth, case when p_locale = 'en' then 'en' else 'fr' end);
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- Langue des notifications : suit la langue choisie dans l'appli
create or replace function public.set_push_locale(p_endpoint text, p_locale text)
returns void
language sql security definer set search_path = ''
as $$
  update public.push_subscriptions
  set locale = case when p_locale = 'en' then 'en' else 'fr' end
  where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke all on function public.set_push_locale(text, text) from public, anon;
grant execute on function public.set_push_locale(text, text) to authenticated;

-- Pour l'envoi quotidien : chaque abonnement avec le jour du joueur, s'il l'a gagné, et sa série en cours
-- (jours gagnés d'affilée jusqu'à hier : celle qu'il perdra s'il ne gagne pas aujourd'hui).
create or replace function public.push_targets()
returns table (
  id uuid,
  user_id uuid,
  endpoint text,
  p256dh text,
  auth text,
  locale text,
  day smallint,
  won_today boolean,
  streak integer
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  r record;
  v_day smallint;
  v_streak integer;
begin
  for r in
    select s.id, s.user_id, s.endpoint, s.p256dh, s.auth, s.locale
    from public.push_subscriptions s
    join public.profiles p on p.id = s.user_id -- sans pseudo, pas encore de partie : pas de notification
  loop
    v_day := public.current_day_for(r.user_id);
    v_streak := 0;
    if v_day between 1 and 24 then
      while v_day - 1 - v_streak >= 1 and exists (
        select 1 from public.player_progress pp
        where pp.user_id = r.user_id and pp.day = v_day - 1 - v_streak and pp.fragment_won
      ) loop
        v_streak := v_streak + 1;
      end loop;
    end if;
    id := r.id;
    user_id := r.user_id;
    endpoint := r.endpoint;
    p256dh := r.p256dh;
    auth := r.auth;
    locale := r.locale;
    day := v_day;
    won_today := exists (
      select 1 from public.player_progress pp where pp.user_id = r.user_id and pp.day = v_day and pp.fragment_won
    );
    streak := v_streak;
    return next;
  end loop;
end;
$$;

-- Réservé au serveur d'envoi (clé service_role) : personne d'autre ne voit les abonnements des autres
revoke all on function public.push_targets() from public, anon, authenticated;
grant execute on function public.push_targets() to service_role;
