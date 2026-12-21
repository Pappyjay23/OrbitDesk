import { currencySymbols } from "./constants";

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

/**
 * Full, never-abbreviated money string: "₦42,000.00 NGN", "$1,234.50 USD".
 * Falls back to the ISO code when no symbol is known.
 */
export const formatMoney = (amount: number, currency: string): string => {
	const code = (currency || "").toUpperCase();
	const safeAmount = Number.isFinite(amount) ? amount : 0;
	const formatted = new Intl.NumberFormat("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	}).format(safeAmount);
	const symbol = code ? currencySymbols[code] : undefined;
	return symbol ? `${symbol}${formatted} ${code}` : `${formatted} ${code}`.trim();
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
