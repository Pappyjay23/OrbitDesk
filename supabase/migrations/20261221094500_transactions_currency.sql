-- Denomination of each transaction amount (ISO 4217 code).
-- NULL = legacy row: treated as the user's display currency at read time
-- (no conversion applied), matching the pre-multi-currency behaviour.

alter table public.transactions
	add column if not exists currency text;

do $$
begin
	if not exists (
		select 1 from pg_constraint where conname = 'transactions_currency_code_check'
	) then
		alter table public.transactions
			add constraint transactions_currency_code_check
			check (currency is null or currency ~ '^[A-Z]{3}$');
	end if;
end $$;
