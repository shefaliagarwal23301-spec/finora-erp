-- LOCAL DEVELOPMENT ONLY. Supabase provides auth.uid(); plain Postgres does not.
-- Run this before the migrations when you use a local Postgres in Docker.
create schema if not exists auth;

create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
