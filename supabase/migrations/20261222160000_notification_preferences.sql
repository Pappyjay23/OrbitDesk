-- Notification preferences: per-user push toggle and reminder lead time.
-- The push scheduler reads these when selecting tasks to notify.

create table if not exists public.notification_preferences (
	user_id uuid primary key references auth.users (id) on delete cascade,
	push_enabled boolean not null default true,
	lead_minutes integer not null default 0
		check (lead_minutes >= 0 and lead_minutes <= 1440),
	updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "Users can manage their own notification preferences"
	on public.notification_preferences;
create policy "Users can manage their own notification preferences"
	on public.notification_preferences for all
	to authenticated
	using ((select auth.uid()) = user_id)
	with check ((select auth.uid()) = user_id);

drop trigger if exists handle_updated_at on public.notification_preferences;
create trigger handle_updated_at
	before update on public.notification_preferences
	for each row execute function public.handle_updated_at();

-- Recreate the reminder lookup so it honours per-user preferences:
-- push_enabled = false suppresses reminders; lead_minutes widens the due window.
create or replace function public.get_tasks_needing_notification()
returns table (
	task_id uuid,
	user_id uuid,
	title text,
	description text,
	endpoint text,
	p256dh text,
	auth text,
	date text,
	"time" text,
	sub_id uuid
)
language sql
stable
set search_path = ''
as $$
	select distinct on (t.id, s.id)
		t.id as task_id,
		t.user_id,
		t.title,
		t.description,
		s.endpoint,
		s.p256dh,
		s.auth,
		t.date::text,
		t."time"::text,
		s.id as sub_id
	from public.tasks t
	join public.push_subscriptions s on s.user_id = t.user_id
	left join public.notification_preferences p on p.user_id = t.user_id
	where t.has_reminder = true
		and t.notification_sent = false
		and t.is_completed = false
		and t.due_at is not null
		and coalesce(p.push_enabled, true) = true
		and t.due_at <= now()
			+ make_interval(mins => least(greatest(coalesce(p.lead_minutes, 0), 0), 1440))
			+ interval '10 seconds'
		and t.due_at >= now() - interval '5 minutes'
	order by t.id, s.id, t.due_at asc;
$$;

revoke all on function public.get_tasks_needing_notification() from public;
revoke all on function public.get_tasks_needing_notification() from anon;
revoke all on function public.get_tasks_needing_notification() from authenticated;
grant execute on function public.get_tasks_needing_notification() to service_role;
