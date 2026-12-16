-- BourseMaroc Académie : schéma initial (Supabase / PostgreSQL).
-- Règles de sécurité au niveau des lignes (RLS) activées sur toutes les tables.

create extension if not exists pgcrypto;

-- ───────────── Profils ─────────────
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  role text not null default 'learner' check (role in ('learner', 'admin')),
  track text not null default 'fr' check (track in ('fr', 'darija')),
  xp integer not null default 0 check (xp >= 0),
  streak integer not null default 0,
  best_streak integer not null default 0,
  last_active date,
  marketing_consent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Empêche un utilisateur de se donner le rôle admin lui-même.
create function public.protect_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'role non modifiable';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_role();

-- ───────────── Abonnements ─────────────
create table public.plans (
  id text primary key,
  label text not null,
  price_mad numeric(10, 2) not null check (price_mad > 0),
  period text not null check (period in ('mensuel', 'annuel')),
  active boolean not null default true
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  source text not null check (source in ('app_store', 'play_store', 'cmi')),
  plan_id text references public.plans,
  status text not null check (status in ('pending', 'active', 'cancelled', 'expired')),
  external_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, external_id)
);
create index on public.subscriptions (user_id, status);

create function public.is_premium(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions
    where user_id = uid and status = 'active' and (current_period_end is null or current_period_end > now())
  );
$$;

-- ───────────── Contenu pédagogique ─────────────
create table public.modules (
  id text primary key,
  position integer not null unique,
  is_free boolean not null default false,
  published boolean not null default false,
  needs_expert_review boolean not null default false,
  title_fr text not null,
  title_darija text,
  summary_fr text not null default '',
  summary_darija text,
  updated_at timestamptz not null default now()
);

create table public.lessons (
  id text primary key,
  module_id text not null references public.modules on delete cascade,
  position integer not null,
  duration_min integer not null default 5 check (duration_min between 1 and 120),
  published boolean not null default false,
  video_fr text,
  video_darija text,
  -- { "title": "...", "blocks": [ { "type": "text", "text": "..." }, ... ] }
  content_fr jsonb not null,
  content_darija jsonb,
  updated_at timestamptz not null default now(),
  unique (module_id, position) deferrable initially deferred
);

create table public.quiz_questions (
  id text primary key,
  module_id text not null references public.modules on delete cascade,
  position integer not null,
  question_fr text not null,
  question_darija text,
  options_fr text[] not null check (array_length(options_fr, 1) between 2 and 5),
  options_darija text[],
  correct_index smallint not null check (correct_index >= 0),
  explanation_fr text not null,
  explanation_darija text,
  check (correct_index < array_length(options_fr, 1)),
  check (options_darija is null or array_length(options_darija, 1) = array_length(options_fr, 1))
);

create table public.glossary_terms (
  id text primary key,
  term text not null,
  category text not null check (category in ('Produits', 'Acteurs', 'Ordres', 'Analyse', 'Fiscalité')),
  definition text not null,
  module_id text references public.modules on delete set null
);

-- ───────────── Progression ─────────────
create table public.lesson_progress (
  user_id uuid not null references auth.users on delete cascade,
  lesson_id text not null references public.lessons on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table public.quiz_best (
  user_id uuid not null references auth.users on delete cascade,
  module_id text not null references public.modules on delete cascade,
  correct integer not null check (correct >= 0),
  total integer not null check (total > 0 and correct <= total),
  passed boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, module_id)
);

create table public.user_badges (
  user_id uuid not null references auth.users on delete cascade,
  badge_id text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

-- ───────────── Certificats ─────────────
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 60),
  verification_code text not null unique,
  issued_at timestamptz not null default now()
);

-- Vérification publique : renvoie seulement le nom et la date.
create function public.verify_certificate(p_code text) returns table (full_name text, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select full_name, issued_at from public.certificates where verification_code = upper(p_code);
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- ───────────── Notifications ─────────────
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);

-- ───────────── RLS ─────────────
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.glossary_terms enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quiz_best enable row level security;
alter table public.user_badges enable row level security;
alter table public.certificates enable row level security;
alter table public.push_tokens enable row level security;

create policy "profil : lecture" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profil : mise à jour" on public.profiles for update using (id = auth.uid() or public.is_admin());
create policy "profil : création" on public.profiles for insert with check (id = auth.uid());

create policy "offres : lecture publique" on public.plans for select using (active or public.is_admin());
create policy "offres : admin" on public.plans for all using (public.is_admin()) with check (public.is_admin());

-- Les abonnements ne sont écrits que par les fonctions serveur (clé service), jamais par l'application.
create policy "abonnement : lecture" on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());

create policy "modules : lecture" on public.modules for select using (published or public.is_admin());
create policy "modules : admin" on public.modules for all using (public.is_admin()) with check (public.is_admin());

-- Leçons des modules premium : réservées aux abonnés.
create policy "leçons : lecture" on public.lessons for select using (
  public.is_admin()
  or (published and exists (
    select 1 from public.modules m where m.id = module_id and m.published and (m.is_free or public.is_premium())
  ))
);
create policy "leçons : admin" on public.lessons for all using (public.is_admin()) with check (public.is_admin());

create policy "quiz : lecture" on public.quiz_questions for select using (
  public.is_admin()
  or exists (select 1 from public.modules m where m.id = module_id and m.published and (m.is_free or public.is_premium()))
);
create policy "quiz : admin" on public.quiz_questions for all using (public.is_admin()) with check (public.is_admin());

create policy "glossaire : lecture publique" on public.glossary_terms for select using (true);
create policy "glossaire : admin" on public.glossary_terms for all using (public.is_admin()) with check (public.is_admin());

create policy "progression : propriétaire" on public.lesson_progress for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "quiz_best : propriétaire" on public.quiz_best for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "badges : lecture" on public.user_badges for select using (user_id = auth.uid());
create policy "certificat : lecture" on public.certificates for select using (user_id = auth.uid() or public.is_admin());
create policy "jetons : propriétaire" on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Horodatage automatique du contenu.
create function public.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger modules_touch before update on public.modules for each row execute function public.touch();
create trigger lessons_touch before update on public.lessons for each row execute function public.touch();
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch();

