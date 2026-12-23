-- Run after 001 and 002 on any new Supabase project for this app.
-- 001 let every visitor update every quiz session and read all of them.
-- Visitors can now only close a recent session that is still open, and only through
-- the two columns the app uses. Player names on sessions are no longer readable: only
-- the id, status and start time of the last day's sessions are.
-- Scores stay anonymous, so the leaderboard remains "for fun": a determined visitor
-- can still submit a made-up score.

drop policy if exists complete_quiz_sessions on public.quiz_sessions;
create policy complete_quiz_sessions on public.quiz_sessions
  for update to anon, authenticated
  using (status = 'started' and started_at > now() - interval '1 day')
  with check (status in ('completed', 'abandoned'));

revoke update on public.quiz_sessions from anon, authenticated;
grant update (status, completed_at) on public.quiz_sessions to anon, authenticated;

-- The app reads back only the id of the session it just created, and filters its update by id.
revoke select on public.quiz_sessions from anon, authenticated;
grant select (id, status, started_at) on public.quiz_sessions to anon, authenticated;
drop policy if exists read_quiz_sessions on public.quiz_sessions;
create policy read_quiz_sessions on public.quiz_sessions
  for select to anon, authenticated
  using (started_at > now() - interval '1 day');

-- A score must belong to a session started in the last day.
drop policy if exists create_player_scores on public.player_scores;
create policy create_player_scores on public.player_scores
  for insert to anon, authenticated
  with check (
    exists (
      select 1 from public.quiz_sessions s
      where s.id = session_id and s.started_at > now() - interval '1 day'
    )
  );
