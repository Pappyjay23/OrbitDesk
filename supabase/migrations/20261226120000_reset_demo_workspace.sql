-- Live demo: reset the shared demo workspace to its initial sample data on
-- each "Try the live demo" entry so visitors don't inherit each other's edits.

create or replace function public._demo_readable_date(d date)
returns text
language sql
immutable
set search_path = ''
as $$
	select extract(day from d)::int::text ||
		case
			when extract(day from d)::int in (11, 12, 13) then 'th'
			when extract(day from d)::int % 10 = 1 then 'st'
			when extract(day from d)::int % 10 = 2 then 'nd'
			when extract(day from d)::int % 10 = 3 then 'rd'
			else 'th'
		end || ' ' || pg_catalog.to_char(d, 'FMMonth YYYY')
$$;

revoke all on function public._demo_readable_date(date) from public;
revoke all on function public._demo_readable_date(date) from anon;
revoke all on function public._demo_readable_date(date) from authenticated;

-- Internal seeder: only called by reset_demo_workspace() / seed.sql.
create or replace function public._seed_demo_workspace(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	demo_id uuid := target_user_id;
begin
	if not exists (select 1 from auth.users where id = demo_id) then
		raise exception 'Demo user does not exist' using errcode = 'P0002';
	end if;

	perform pg_catalog.pg_advisory_xact_lock(
		pg_catalog.hashtext('orbitdesk_demo_workspace')
	);

	-- Clear previous demo content (including stale push subscriptions).
	delete from public.cities where user_id = demo_id;
	delete from public.tasks where user_id = demo_id;
	delete from public.transactions where user_id = demo_id;
	delete from public.notification_preferences where user_id = demo_id;
	delete from public.push_subscriptions where user_id = demo_id;

	-- Cities for the world clock (home city is detected in the browser).
	-- New York + London are pinned; Tokyo stays unpinned.
	insert into public.cities (user_id, city, timezone, pinned) values
		(demo_id, 'New York', 'America/New_York', true),
		(demo_id, 'London', 'Europe/London', true),
		(demo_id, 'Tokyo', 'Asia/Tokyo', false);

	-- Multi-currency transactions across recent months.
	insert into public.transactions
		(user_id, transaction_type, category, description, amount, currency, date, time)
	values
		(demo_id, 'income',  'salary',              'Monthly salary',           850000, 'NGN', public._demo_readable_date(current_date - 2),  '09:00 AM'),
		(demo_id, 'expense', 'food',                'Team lunch',                45000, 'NGN', public._demo_readable_date(current_date - 1),  '01:15 PM'),
		(demo_id, 'expense', 'transportation',      'Ride to client office',     18500, 'NGN', public._demo_readable_date(current_date - 1),  '08:40 AM'),
		(demo_id, 'expense', 'bills_and_utilities', 'Internet + power',         120000, 'NGN', public._demo_readable_date(current_date - 4),  '10:00 AM'),
		(demo_id, 'income',  'salary',              'Design retainer',            1200, 'USD', public._demo_readable_date(current_date - 3),  '03:30 PM'),
		(demo_id, 'expense', 'subscription',        'Design tools',                 45, 'USD', public._demo_readable_date(current_date - 2),  '11:00 AM'),
		(demo_id, 'expense', 'others',              'Cloud hosting',                80, 'USD', public._demo_readable_date(current_date - 6),  '09:20 AM'),
		(demo_id, 'income',  'salary',              'EU consulting invoice',       950, 'EUR', public._demo_readable_date(current_date - 5),  '02:00 PM'),
		(demo_id, 'expense', 'food',                'London coffee meeting',        32, 'GBP', public._demo_readable_date(current_date - 2),  '10:45 AM'),
		(demo_id, 'expense', 'savings',             'Emergency fund transfer',  200000, 'NGN', public._demo_readable_date(current_date - 8),  '07:00 AM'),
		(demo_id, 'income',  'salary',              'Monthly salary',           850000, 'NGN', public._demo_readable_date(current_date - 32), '09:00 AM'),
		(demo_id, 'expense', 'food',                'Groceries',                  68000, 'NGN', public._demo_readable_date(current_date - 30), '06:10 PM'),
		(demo_id, 'expense', 'healthcare',          'Dental check-up',            25000, 'NGN', public._demo_readable_date(current_date - 34), '12:30 PM'),
		(demo_id, 'income',  'gift',                'Birthday gift',              50000, 'NGN', public._demo_readable_date(current_date - 40), '08:00 PM');

	-- Tasks with canonical UTC deadlines + zones.
	insert into public.tasks
		(id, user_id, title, description, date, time, priority, category, client, project_name,
		 is_completed, has_reminder, due_at, due_timezone, task_timestamp)
	values
		(pg_catalog.gen_random_uuid(), demo_id, 'Design review with client', 'Walk through the new dashboard concepts.',
			(current_date + 2), time '15:00', 'High', 'Work', 'Northwind', 'Orbit redesign',
			false, true, (current_date + 2 + time '15:00') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date + 2 + time '15:00') at time zone 'Africa/Lagos'),
		(pg_catalog.gen_random_uuid(), demo_id, 'Send weekly project update', 'Summary of shipped work and blockers.',
			(current_date + 1), time '11:30', 'Medium', 'Work', 'Acme Corp', 'Mobile app',
			false, false, (current_date + 1 + time '11:30') at time zone 'Europe/London', 'Europe/London',
			(current_date + 1 + time '11:30') at time zone 'Europe/London'),
		(pg_catalog.gen_random_uuid(), demo_id, 'Book flights for Tokyo trip', null,
			(current_date + 6), time '09:00', 'Low', 'Personal', null, null,
			false, false, (current_date + 6 + time '09:00') at time zone 'Asia/Tokyo', 'Asia/Tokyo',
			(current_date + 6 + time '09:00') at time zone 'Asia/Tokyo'),
		(pg_catalog.gen_random_uuid(), demo_id, 'Prepare invoice for October', 'Include the extra landing page work.',
			(current_date - 3), time '17:00', 'High', 'Work', 'Acme Corp', 'Mobile app',
			true, false, (current_date - 3 + time '17:00') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date - 3 + time '17:00') at time zone 'Africa/Lagos'),
		(pg_catalog.gen_random_uuid(), demo_id, 'Review landing page copy', 'Tighten the hero headline and CTA text.',
			current_date, time '18:00', 'Medium', 'Personal', null, null,
			false, false, (current_date + time '18:00') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date + time '18:00') at time zone 'Africa/Lagos'),
		(pg_catalog.gen_random_uuid(), demo_id, 'Client check-in call', 'Quick sync on project milestones.',
			current_date, time '20:30', 'High', 'Work', 'Acme Corp', 'Mobile app',
			false, false, (current_date + time '20:30') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date + time '20:30') at time zone 'Africa/Lagos');

	insert into public.notification_preferences (user_id, push_enabled, lead_minutes)
	values (demo_id, true, 0);
end;
$$;

revoke all on function public._seed_demo_workspace(uuid) from public;
revoke all on function public._seed_demo_workspace(uuid) from anon;
revoke all on function public._seed_demo_workspace(uuid) from authenticated;

create or replace function public.reset_demo_workspace()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	demo_id uuid := '00000000-0000-4000-8000-000000000001';
begin
	if auth.uid() is distinct from demo_id then
		raise exception 'Only the demo workspace can be reset'
			using errcode = '42501';
	end if;

	perform public._seed_demo_workspace(demo_id);
end;
$$;

revoke all on function public.reset_demo_workspace() from public;
revoke all on function public.reset_demo_workspace() from anon;
grant execute on function public.reset_demo_workspace() to authenticated;
