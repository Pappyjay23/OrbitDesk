-- Supabase default privileges grant EXECUTE on new public functions to
-- anon/authenticated explicitly, so revoking from PUBLIC alone is not enough.
revoke all on function public.register_push_subscription(text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text) to authenticated;

-- Trigger function: not callable via RPC by API roles.
revoke all on function public.handle_updated_at() from public, anon, authenticated;
