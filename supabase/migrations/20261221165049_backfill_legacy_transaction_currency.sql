-- Legacy transactions predate per-transaction currencies (currency IS NULL).
-- Every existing row was recorded in Nigerian Naira; backfill them to NGN so
-- display-currency conversion applies instead of treating the amount as
-- already being in whatever currency the summary card is showing.

update public.transactions
set currency = 'NGN'
where currency is null;
