-- Focus mode sessions: logged when a 25-minute focus block completes or is
-- ended early. Owner-only access via RLS.

create table if not exists public.focus_sessions (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
	task_id uuid references public.tasks (id) on delete set null,
	started_at timestamptz not null default now(),
	duration_seconds integer not null check (duration_seconds > 0 and duration_seconds <= 14400),
	completed boolean not null default false,
	created_at timestamptz not null default now()
);

create index if not exists focus_sessions_user_started_idx
	on public.focus_sessions (user_id, started_at desc);

alter table public.focus_sessions enable row level security;

drop policy if exists "Users can manage their own focus sessions" on public.focus_sessions;
create policy "Users can manage their own focus sessions"
	on public.focus_sessions for all
	to authenticated
	using ((select auth.uid()) = user_id)
	with check ((select auth.uid()) = user_id);
