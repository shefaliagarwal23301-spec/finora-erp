-- FINORA — migration 0011
-- Add per-user profile avatar URL / data URI so each user can upload a
-- profile photo shown in the dashboard header corner.

alter table profiles add column if not exists avatar_url text;
