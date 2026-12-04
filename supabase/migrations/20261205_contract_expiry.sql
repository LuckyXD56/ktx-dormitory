-- Add contract_end_date to public.members and backfill existing rows
-- Idempotent migration: safe to run multiple times

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS contract_end_date date;

UPDATE public.members
SET contract_end_date = (check_in_date + interval '1 year')::date
WHERE contract_end_date IS NULL
  AND check_in_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_members_contract_end_date
  ON public.members (contract_end_date);
