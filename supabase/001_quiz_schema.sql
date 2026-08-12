create extension if not exists pgcrypto;

create table public.categories (
  id text primary key,
  name text not null,
  topic text not null,
  description text not null,
  icon text not null check (icon in ('heart', 'activity', 'brain', 'shield', 'stethoscope')),
  accent text not null check (accent in ('cyan', 'violet', 'fuchsia', 'amber', 'emerald')),
  question_count integer not null default 0 check (question_count >= 0),
  created_at timestamptz not null default now()
);

create table public.questions (
  id text primary key,
  category_id text not null references public.categories(id) on delete cascade,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct_option text not null,
  explanation text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  player_name text not null check (char_length(player_name) between 1 and 30),
  category_id text not null references public.categories(id) on delete restrict,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  question_count integer not null check (question_count between 1 and 25),
  status text not null default 'started' check (status in ('started', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.player_scores (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.quiz_sessions(id) on delete cascade,
  player_name text not null check (char_length(player_name) between 1 and 30),
  category_id text not null references public.categories(id) on delete restrict,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  score integer not null check (score >= 0),
  total integer not null check (total between 1 and 25 and score <= total),
  duration_seconds integer not null check (duration_seconds >= 0 and duration_seconds <= 7200),
  created_at timestamptz not null default now()
);

create index questions_category_difficulty_idx on public.questions(category_id, difficulty) where is_active;
create index player_scores_ranking_idx on public.player_scores(score desc, total desc, duration_seconds asc, created_at desc);
create index player_scores_player_idx on public.player_scores(player_name, created_at desc);

alter table public.categories enable row level security;
alter table public.questions enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.player_scores enable row level security;

create policy read_categories on public.categories for select to anon, authenticated using (true);
create policy read_active_questions on public.questions for select to anon, authenticated using (is_active = true);
create policy create_quiz_sessions on public.quiz_sessions for insert to anon, authenticated with check (true);
create policy read_quiz_sessions on public.quiz_sessions for select to anon, authenticated using (true);
create policy complete_quiz_sessions on public.quiz_sessions for update to anon, authenticated using (true) with check (true);
create policy read_leaderboard_scores on public.player_scores for select to anon, authenticated using (true);
create policy create_player_scores on public.player_scores for insert to anon, authenticated with check (true);

alter publication supabase_realtime add table public.player_scores;
