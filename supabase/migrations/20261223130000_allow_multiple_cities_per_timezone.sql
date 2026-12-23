-- Allow multiple saved places that share an IANA timezone (e.g. Lagos and
-- Abeokuta both use Africa/Lagos). A saved place is identified by its primary
-- key `id`; timezone is no longer part of a uniqueness constraint.
alter table public.cities
	drop constraint if exists unique_user_city;

-- Fetches are scoped to a user and ordered by created_at; keep that path
-- indexed for accounts with many saved places.
create index if not exists cities_user_created_at_idx
	on public.cities (user_id, created_at);
