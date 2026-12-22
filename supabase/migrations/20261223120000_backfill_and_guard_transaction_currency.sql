-- Old/cached clients could still insert transactions without a currency after
-- the one-off 20261221165049 backfill: the column was nullable and had no
-- default or insert guard. Legacy rows were recorded in Nigerian Naira, so
-- backfill any remaining NULL/blank values to NGN and enforce the fallback at
-- the database boundary so old clients keep syncing without creating NULLs.

update public.transactions
set currency = 'NGN'
where currency is null or btrim(currency) = '';

create or replace function public.fill_transaction_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if new.currency is null or btrim(new.currency) = '' then
		new.currency := 'NGN';
	else
		new.currency := upper(btrim(new.currency));
	end if;
	return new;
end;
$$;

drop trigger if exists fill_transaction_currency on public.transactions;
create trigger fill_transaction_currency
	before insert or update on public.transactions
	for each row execute function public.fill_transaction_currency();

alter table public.transactions
	alter column currency set default 'NGN',
	alter column currency set not null;
