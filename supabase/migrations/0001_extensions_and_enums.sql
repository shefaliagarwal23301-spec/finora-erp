-- FINORA Phase 1 — migration 0001
-- Extensions and enum types used by the whole schema.
-- Safe to run once on an empty database (or Supabase project).

create extension if not exists "pgcrypto";

do $$ begin
  create type member_role as enum ('company_admin','finance_manager','accountant','employee','auditor');
exception when duplicate_object then null; end $$;

do $$ begin
  create type member_status as enum ('invited','active','suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type onboarding_status as enum ('pending','in_progress','completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type account_type as enum ('asset','liability','equity','income','expense');
exception when duplicate_object then null; end $$;

do $$ begin
  create type normal_balance as enum ('debit','credit');
exception when duplicate_object then null; end $$;

do $$ begin
  create type journal_status as enum ('draft','posted','reversed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type party_type as enum ('customer','vendor');
exception when duplicate_object then null; end $$;

do $$ begin
  create type invoice_type as enum ('sales','purchase');
exception when duplicate_object then null; end $$;

do $$ begin
  create type invoice_status as enum ('draft','sent','partially_paid','paid','overdue','cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type expense_status as enum ('draft','submitted','approved','rejected','paid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type bank_account_type as enum ('bank','cash');
exception when duplicate_object then null; end $$;

do $$ begin
  create type reconciliation_status as enum ('in_progress','completed');
exception when duplicate_object then null; end $$;
