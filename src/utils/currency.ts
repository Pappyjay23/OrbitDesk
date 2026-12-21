/**
 * Convert `amount` from `fromCurrency` into `toCurrency`.
 *
 * `ratesForToBase` is the exchange-rate table fetched with `toCurrency` as the
 * base: `1 toCurrency = ratesForToBase[code] code`. So converting an amount
 * that is already in `toCurrency` is a no-op, and converting FROM another
 * currency divides by its rate. Returns null when no usable rate exists.
 */
export const convertCurrencyAmount = (
	amount: number,
	fromCurrency: string | null | undefined,
	toCurrency: string,
	ratesForToBase: Record<string, number> | null | undefined
): number | null => {
	if (!Number.isFinite(amount)) return null;
	const to = toCurrency.toUpperCase();
	const from = (fromCurrency || to).toUpperCase();
	if (from === to) return amount;
	if (!ratesForToBase) return null;

	const rate = ratesForToBase[from];
	if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
		return null;
	}
	return amount / rate;
};

/** Format a rate-table timestamp for UI labels, e.g. "Dec 21, 4:15 PM". */
export const formatRateTimestamp = (
	timestamp: number | null | undefined
): string | null => {
	if (!timestamp || !Number.isFinite(timestamp)) return null;
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(new Date(timestamp));
};
