-- Squashed baseline schema for OrbitDesk (runs first; later migrations layer
-- feature changes, RLS hardening, RPCs and scheduling on top).
--
-- Written idempotently: applying it to an existing project is a safe no-op for
-- the tables/constraints and simply reconciles the helper trigger + RLS flags.

create table if not exists public.cities (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
	city text,
	timezone text,
	created_at timestamp without time zone default now(),
	constraint unique_user_city unique (user_id, timezone)
);

create table if not exists public.transactions (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null references auth.users (id) on delete cascade,
	transaction_type text not null,
	category text not null,
	description text,
	amount numeric not null,
	date text not null,
	time text not null,
	created_at timestamptz default now(),
	updated_at timestamptz default now(),
	currency text,
	constraint category_snake_case_check check (category !~ '\s'),
	constraint transactions_currency_code_check
		check (currency is null or currency ~ '^[A-Z]{3}$')
);

create table if not exists public.tasks (
	id uuid primary key,
	user_id uuid not null references auth.users (id) on delete cascade,
	title text not null,
	description text,
	date date not null,
	time time without time zone,
	priority text,
	category text,
	client text,
	project_name text,
	is_completed boolean default false,
	has_reminder boolean default false,
	created_at timestamptz default now(),
	updated_at timestamptz default now(),
	notification_sent boolean default false,
	notification_acknowledged boolean default false,
	task_timestamp timestamptz,
	due_at timestamptz,
	due_timezone text
);

create table if not exists public.push_subscriptions (
	id uuid primary key default gen_random_uuid(),
	user_id uuid references auth.users (id) on delete cascade,
	endpoint text not null,
	p256dh text not null,
	auth text not null,
	created_at timestamptz default now(),
	updated_at timestamptz default now(),
	constraint unique_endpoint unique (endpoint)
);

alter table public.cities enable row level security;
alter table public.transactions enable row level security;
alter table public.tasks enable row level security;
alter table public.push_subscriptions enable row level security;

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

drop trigger if exists set_timestamp on public.transactions;
create trigger set_timestamp
	before update on public.transactions
	for each row execute function public.handle_updated_at();
