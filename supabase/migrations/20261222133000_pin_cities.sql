-- Pin up to two saved cities to feature them on the Home world-clock widget.
-- The detected home city is always the current city and is never stored here.

alter table public.cities
	add column if not exists pinned boolean not null default false;

-- Preserve the previous Home behavior (the first two saved cities) for every
-- existing account by pinning each user's two earliest cities.
with ranked as (
	select
		id,
		row_number() over (
			partition by user_id
			order by created_at asc, id asc
		) as rn
	from public.cities
)
update public.cities c
set pinned = true
from ranked r
where c.id = r.id
	and r.rn <= 2;

-- Server-side guard: at most two saved cities may be pinned per user.
create or replace function public.enforce_pinned_city_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if new.pinned and (
		select count(*)
		from public.cities
		where user_id = new.user_id
			and pinned
			and id <> new.id
	) >= 2 then
		raise exception 'You can pin at most 2 cities'
			using errcode = 'check_violation';
	end if;
	return new;
end;
$$;

drop trigger if exists enforce_pinned_city_limit on public.cities;
create trigger enforce_pinned_city_limit
	before insert or update of pinned on public.cities
	for each row execute function public.enforce_pinned_city_limit();
