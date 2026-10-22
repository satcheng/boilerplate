-- Scheduled cancellation date. The Customer Portal sets `cancel_at` instead of
-- `cancel_at_period_end` on subscriptions with flexible billing mode.
alter table public.subscriptions add column cancel_at timestamptz;
