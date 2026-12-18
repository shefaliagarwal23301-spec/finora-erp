-- FINORA Phase 1 — migration 0004
-- Query indexes. Idempotent via create index if not exists.

-- Core ledger
create index if not exists journal_lines_entry_idx on journal_lines(journal_entry_id);
create index if not exists journal_lines_company_idx on journal_lines(company_id);
create index if not exists journal_entries_company_date_idx on journal_entries(company_id, entry_date desc);
create index if not exists audit_logs_company_idx on audit_logs(company_id, created_at desc);

-- Operations
create index if not exists invoices_company_date_idx on invoices(company_id, issue_date desc);
create index if not exists invoices_company_status_idx on invoices(company_id, status);
create index if not exists invoice_lines_invoice_idx on invoice_lines(invoice_id);
create index if not exists expenses_company_date_idx on expenses(company_id, expense_date desc);
create index if not exists bank_accounts_company_idx on bank_accounts(company_id);
create index if not exists reconciliations_account_idx on reconciliations(bank_account_id);
