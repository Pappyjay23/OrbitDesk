-- Push reminder scheduler: pg_cron ticks every 2 minutes and calls the
-- send-push-notifications Edge Function through pg_net. The shared secret is
-- read from Supabase Vault (`cron_secret`); until the owner stores it the
-- dispatcher is a no-op, so the scheduler never spams unauthorized requests.
--
-- Owner setup (one-time, value never goes in the repo):
--   select vault.create_secret('<CRON_SECRET value>', 'cron_secret',
--     'Shared secret for the push notification scheduler');

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create or replace function public.dispatch_push_notifications()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
	project_url constant text := 'https://sfkljyzbkemvqbkgbeyq.supabase.co';
	-- Public anon/publishable key (designed to ship in client bundles).
	anon_key constant text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNma2xqeXpia2VtdnFia2diZXlxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjExMzIzMjcsImV4cCI6MjA3NjcwODMyN30.QDvJ_yu8pL4Xb6RJ5BsEb4cYWKBe7aUiTP94hbe664I';
	cron_secret text;
	request_id bigint;
begin
	select decrypted_secret into cron_secret
	from vault.decrypted_secrets
	where name = 'cron_secret'
	limit 1;

	if cron_secret is null or length(cron_secret) = 0 then
		return null;
	end if;

	select net.http_post(
		url := project_url || '/functions/v1/send-push-notifications',
		headers := jsonb_build_object(
			'Content-Type', 'application/json',
			'Authorization', 'Bearer ' || anon_key,
			'x-cron-secret', cron_secret
		),
		body := '{}'::jsonb,
		timeout_milliseconds := 5000
	) into request_id;

	return request_id;
end;
$$;

revoke all on function public.dispatch_push_notifications() from public, anon, authenticated;
grant execute on function public.dispatch_push_notifications() to service_role;

do $$
begin
	if exists (select 1 from cron.job where jobname = 'orbitdesk-push-notifications') then
		perform cron.unschedule('orbitdesk-push-notifications');
	end if;
	perform cron.schedule(
		'orbitdesk-push-notifications',
		'*/2 * * * *',
		'select public.dispatch_push_notifications();'
	);
end $$;
