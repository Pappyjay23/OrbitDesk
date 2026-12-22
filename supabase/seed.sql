-- OrbitDesk demo account seed
-- Credentials: demo@orbitdesk.app / OrbitDeskDemo!2026
-- Safe to re-run: the demo user's rows are replaced with fresh sample data.
-- Apply via Supabase SQL editor, `psql`, or the MCP execute_sql tool.

create or replace function pg_temp.readable_date(d date) returns text
language sql immutable as $$
	select extract(day from d)::int::text ||
		case
			when extract(day from d)::int in (11, 12, 13) then 'th'
			when extract(day from d)::int % 10 = 1 then 'st'
			when extract(day from d)::int % 10 = 2 then 'nd'
			when extract(day from d)::int % 10 = 3 then 'rd'
			else 'th'
		end || ' ' || to_char(d, 'FMMonth YYYY')
$$;

do $$
declare
	demo_id uuid := '00000000-0000-4000-8000-000000000001';
	demo_email text := 'demo@orbitdesk.app';
begin
	-- 1. Auth user (email confirmed, bcrypt password)
	insert into auth.users (
		instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
		raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
		confirmation_token, email_change, email_change_token_new, recovery_token
	)
	values (
		'00000000-0000-0000-0000-000000000000', demo_id, 'authenticated', 'authenticated',
		demo_email, crypt('OrbitDeskDemo!2026', gen_salt('bf')), now(),
		'{"provider":"email","providers":["email"]}'::jsonb,
		'{"first_name":"Demo","last_name":"User","full_name":"Demo User","email_verified":true}'::jsonb,
		now(), now(), '', '', '', ''
	)
	on conflict (id) do update
		set encrypted_password = excluded.encrypted_password,
			email_confirmed_at = coalesce(auth.users.email_confirmed_at, excluded.email_confirmed_at),
			updated_at = now();

	insert into auth.identities (
		provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
	)
	values (
		demo_id::text, demo_id,
		jsonb_build_object(
			'sub', demo_id::text, 'email', demo_email, 'email_verified', true,
			'first_name', 'Demo', 'last_name', 'User', 'full_name', 'Demo User', 'name', 'Demo User'
		),
		'email', now(), now(), now()
	)
	on conflict do nothing;

	-- 2. Reset demo content
	delete from public.cities where user_id = demo_id;
	delete from public.tasks where user_id = demo_id;
	delete from public.transactions where user_id = demo_id;

	-- 3. Cities for the world clock (home city is detected in the browser)
	-- New York + London are pinned to the Home widget; Tokyo stays unpinned.
	insert into public.cities (user_id, city, timezone, pinned) values
		(demo_id, 'New York', 'America/New_York', true),
		(demo_id, 'London', 'Europe/London', true),
		(demo_id, 'Tokyo', 'Asia/Tokyo', false);

	-- 4. Multi-currency transactions across the last few months
	insert into public.transactions
		(user_id, transaction_type, category, description, amount, currency, date, time)
	values
		(demo_id, 'income',  'salary',              'Monthly salary',           850000, 'NGN', pg_temp.readable_date(current_date - 2),  '09:00 AM'),
		(demo_id, 'expense', 'food',                'Team lunch',                45000, 'NGN', pg_temp.readable_date(current_date - 1),  '01:15 PM'),
		(demo_id, 'expense', 'transportation',      'Ride to client office',     18500, 'NGN', pg_temp.readable_date(current_date - 1),  '08:40 AM'),
		(demo_id, 'expense', 'bills_and_utilities', 'Internet + power',         120000, 'NGN', pg_temp.readable_date(current_date - 4),  '10:00 AM'),
		(demo_id, 'income',  'salary',              'Design retainer',            1200, 'USD', pg_temp.readable_date(current_date - 3),  '03:30 PM'),
		(demo_id, 'expense', 'subscription',        'Design tools',                 45, 'USD', pg_temp.readable_date(current_date - 2),  '11:00 AM'),
		(demo_id, 'expense', 'others',              'Cloud hosting',                80, 'USD', pg_temp.readable_date(current_date - 6),  '09:20 AM'),
		(demo_id, 'income',  'salary',              'EU consulting invoice',       950, 'EUR', pg_temp.readable_date(current_date - 5),  '02:00 PM'),
		(demo_id, 'expense', 'food',                'London coffee meeting',        32, 'GBP', pg_temp.readable_date(current_date - 2),  '10:45 AM'),
		(demo_id, 'expense', 'savings',             'Emergency fund transfer',  200000, 'NGN', pg_temp.readable_date(current_date - 8),  '07:00 AM'),
		(demo_id, 'income',  'salary',              'Monthly salary',           850000, 'NGN', pg_temp.readable_date(current_date - 32), '09:00 AM'),
		(demo_id, 'expense', 'food',                'Groceries',                  68000, 'NGN', pg_temp.readable_date(current_date - 30), '06:10 PM'),
		(demo_id, 'expense', 'healthcare',          'Dental check-up',            25000, 'NGN', pg_temp.readable_date(current_date - 34), '12:30 PM'),
		(demo_id, 'income',  'gift',                'Birthday gift',              50000, 'NGN', pg_temp.readable_date(current_date - 40), '08:00 PM');

	-- 5. Tasks with canonical UTC deadlines + zones
	insert into public.tasks
		(id, user_id, title, description, date, time, priority, category, client, project_name,
		 is_completed, has_reminder, due_at, due_timezone, task_timestamp)
	values
		(gen_random_uuid(), demo_id, 'Design review with client', 'Walk through the new dashboard concepts.',
			(current_date + 2), time '15:00', 'High', 'Work', 'Northwind', 'Orbit redesign',
			false, true, (current_date + 2 + time '15:00') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date + 2 + time '15:00') at time zone 'Africa/Lagos'),
		(gen_random_uuid(), demo_id, 'Send weekly project update', 'Summary of shipped work and blockers.',
			(current_date + 1), time '11:30', 'Medium', 'Work', 'Acme Corp', 'Mobile app',
			false, false, (current_date + 1 + time '11:30') at time zone 'Europe/London', 'Europe/London',
			(current_date + 1 + time '11:30') at time zone 'Europe/London'),
		(gen_random_uuid(), demo_id, 'Book flights for Tokyo trip', null,
			(current_date + 6), time '09:00', 'Low', 'Personal', null, null,
			false, false, (current_date + 6 + time '09:00') at time zone 'Asia/Tokyo', 'Asia/Tokyo',
			(current_date + 6 + time '09:00') at time zone 'Asia/Tokyo'),
		(gen_random_uuid(), demo_id, 'Prepare invoice for October', 'Include the extra landing page work.',
			(current_date - 3), time '17:00', 'High', 'Work', 'Acme Corp', 'Mobile app',
			true, false, (current_date - 3 + time '17:00') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date - 3 + time '17:00') at time zone 'Africa/Lagos'),
		(gen_random_uuid(), demo_id, 'Review landing page copy', 'Tighten the hero headline and CTA text.',
			current_date, time '18:00', 'Medium', 'Personal', null, null,
			false, false, (current_date + time '18:00') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date + time '18:00') at time zone 'Africa/Lagos'),
		(gen_random_uuid(), demo_id, 'Client check-in call', 'Quick sync on project milestones.',
			current_date, time '20:30', 'High', 'Work', 'Acme Corp', 'Mobile app',
			false, false, (current_date + time '20:30') at time zone 'Africa/Lagos', 'Africa/Lagos',
			(current_date + time '20:30') at time zone 'Africa/Lagos');
end $$;
