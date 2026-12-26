-- OrbitDesk demo account seed
-- Credentials: demo@orbitdesk.app / OrbitDeskDemo!2026
-- Safe to re-run: the demo user's rows are replaced with fresh sample data via
-- the same internal seeder used by the live-demo reset RPC.
-- Requires all migrations in supabase/migrations/ to be applied first.
-- Apply via Supabase SQL editor, `psql`, or the MCP execute_sql tool.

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

	-- 2. Reset demo content (cities, transactions, tasks, preferences)
	perform public._seed_demo_workspace(demo_id);
end $$;
