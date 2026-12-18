-- FINORA — migration 0010
-- Add per-company logo URL / data URI so each company's invoices and workspace
-- display its own brand mark.

alter table companies add column if not exists logo_url text;
