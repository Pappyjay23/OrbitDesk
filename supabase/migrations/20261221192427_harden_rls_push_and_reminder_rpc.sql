-- ============================================================================
-- P1 security hardening
--  1. push_subscriptions: stop exposing every user's subscription keys
--     (SELECT using(true)); shared-browser reassignment moves to an RPC;
--     users can delete (unsubscribe) and read their own rows only.
--  2. Drop the leftover dev function and stale reminder RPC overloads;
--     recreate get_tasks_needing_notification() against due_at, executable
--     only by service_role (the Edge Function).
--  3. search_path hardening, initplan-friendly RLS policies, duplicate index
--     cleanup, missing FK indexes, cities FK + default.
-- ============================================================================

-- 1. push_subscriptions -------------------------------------------------------
drop policy if exists "Read subscription by endpoint" on public.push_subscriptions;
drop policy if exists "Insert own subscription" on public.push_subscriptions;
drop policy if exists "Reassign subscription to current user" on public.push_subscriptions;

drop policy if exists "Users can read their own push subscriptions" on public.push_subscriptions;
create policy "Users can read their own push subscriptions"
	on public.push_subscriptions for select
	to authenticated
	using ((select auth.uid()) = user_id);

drop policy if exists "Users can register their own push subscriptions" on public.push_subscriptions;
create policy "Users can register their own push subscriptions"
	on public.push_subscriptions for insert
	to authenticated
	with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their own push subscriptions" on public.push_subscriptions;
create policy "Users can remove their own push subscriptions"
	on public.push_subscriptions for delete
	to authenticated
	using ((select auth.uid()) = user_id);

-- Shared browser: a newly signed-in user must be able to claim an endpoint
-- previously registered by someone else. Endpoints are capability URLs; this
-- RPC always assigns ownership to auth.uid() and cannot read other rows.
create or replace function public.register_push_subscription(
	p_endpoint text,
	p_p256dh text,
	p_auth text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	if auth.uid() is null then
		raise exception 'Not authenticated';
	end if;
	if p_endpoint is null or length(p_endpoint) = 0
		or p_p256dh is null or p_auth is null then
		raise exception 'Missing push subscription fields';
	end if;

	insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, updated_at)
	values (auth.uid(), p_endpoint, p_p256dh, p_auth, now())
	on conflict (endpoint) do update
		set user_id = excluded.user_id,
			p256dh = excluded.p256dh,
			auth = excluded.auth,
			updated_at = now();
end;
$$;

revoke all on function public.register_push_subscription(text, text, text) from public;
grant execute on function public.register_push_subscription(text, text, text) to authenticated;

-- Remove duplicate unique indexes/constraints on push_subscriptions; keep the
-- single endpoint unique constraint (used by ON CONFLICT (endpoint)).
alter table public.push_subscriptions
	drop constraint if exists push_subscriptions_user_id_endpoint_key,
	drop constraint if exists unique_user_endpoint;
drop index if exists public.push_endpoint_unique;

-- 2. Functions -----------------------------------------------------------------
drop function if exists public.get_tasks_for_dev_test();
drop function if exists public.get_tasks_needing_notification(timestamptz);
drop function if exists public.get_tasks_needing_notification();

create function public.get_tasks_needing_notification()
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
	where t.has_reminder = true
		and t.notification_sent = false
		and t.is_completed = false
		and t.due_at is not null
		and t.due_at <= now() + interval '10 seconds'
		and t.due_at >= now() - interval '5 minutes'
	order by t.id, s.id, t.due_at asc;
$$;

revoke all on function public.get_tasks_needing_notification() from public;
revoke all on function public.get_tasks_needing_notification() from anon;
revoke all on function public.get_tasks_needing_notification() from authenticated;
grant execute on function public.get_tasks_needing_notification() to service_role;

-- handle_updated_at: pin search_path (security advisor: mutable search_path)
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	new.updated_at = now();
	return new;
end;
$$;

-- 3. RLS policies rewritten with (select auth.uid()) + FK indexes ------------
alter table public.cities
	alter column user_id set default auth.uid();
alter table public.cities
	drop constraint if exists cities_user_id_fkey;
alter table public.cities
	add constraint cities_user_id_fkey
	foreign key (user_id) references auth.users(id) on delete cascade;

drop policy if exists "Users can insert their cities" on public.cities;
drop policy if exists "Users can manage their own cities" on public.cities;
create policy "Users can manage their own cities"
	on public.cities for all
	to authenticated
	using ((select auth.uid()) = user_id)
	with check ((select auth.uid()) = user_id);

drop policy if exists "Users can make changes to their own tasks" on public.tasks;
drop policy if exists "Users can manage their own tasks" on public.tasks;
create policy "Users can manage their own tasks"
	on public.tasks for all
	to authenticated
	using ((select auth.uid()) = user_id)
	with check ((select auth.uid()) = user_id);

drop policy if exists "Users can make changes to transactions." on public.transactions;
drop policy if exists "Users can manage their own transactions" on public.transactions;
create policy "Users can manage their own transactions"
	on public.transactions for all
	to authenticated
	using ((select auth.uid()) = user_id)
	with check ((select auth.uid()) = user_id);

create index if not exists tasks_user_id_idx on public.tasks (user_id);
create index if not exists transactions_user_id_idx on public.transactions (user_id);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);
create index if not exists cities_user_id_idx on public.cities (user_id);
