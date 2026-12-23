-- Run after 2026-08-17-leaderboards-supabase.sql, before deploying custom Quick Race.
-- Existing results were 20 laps. Keep their scores, operations and row IDs.
begin;
set local lock_timeout = '5s';

alter table public.quick_race_leaderboard
  add column if not exists laps integer not null default 20
    constraint quick_race_laps_check check (laps in (10, 20, 40));

create unique index if not exists quick_race_player_circuit_op_laps
  on public.quick_race_leaderboard (player_id, circuit_id, operation, laps);
drop index if exists public.quick_race_player_circuit;

notify pgrst, 'reload schema';
commit;
