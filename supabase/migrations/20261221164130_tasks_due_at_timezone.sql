-- Canonical deadline model for tasks:
--   due_at       = exact UTC instant at which the task is due
--   due_timezone = the IANA zone the user picked the wall-clock time in
--
-- `date`, `time` and `task_timestamp` stay for display and backwards
-- compatibility. `due_at` is nullable during rollout so clients that have not
-- been updated yet can still insert rows.

alter table public.tasks
	add column if not exists due_at timestamptz,
	add column if not exists due_timezone text;

-- Backfill from the legacy UTC timestamp first, then from the wall-clock
-- columns interpreted as UTC (the old reminder RPC did the same).
update public.tasks
set due_at = coalesce(
		task_timestamp,
		(date + coalesce("time", time '00:00')) at time zone 'UTC'
	)
where due_at is null;

-- Reminder RPC only scans pending, incomplete, reminded tasks.
create index if not exists tasks_due_at_pending_reminder_idx
	on public.tasks (due_at)
	where has_reminder = true
		and is_completed = false
		and notification_sent = false;
