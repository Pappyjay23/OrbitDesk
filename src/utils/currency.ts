import { currencySymbols } from "./constants";

/** Denomination assumed for legacy transaction rows saved before per-row currencies. */
export const LEGACY_TRANSACTION_CURRENCY = "NGN";

/**
 * Normalize a transaction's currency at read/write boundaries. Missing or blank
 * values fall back to the legacy NGN assumption instead of the display currency.
 */
export const normalizeTransactionCurrency = (
	currency?: string | null
): string => {
	const code = (currency ?? "").trim().toUpperCase();
	return code || LEGACY_TRANSACTION_CURRENCY;
};

/**
 * Cross-rate from a single USD-based table (`1 USD = usdRates[code] code`):
 * `rate(from -> to) = usdRates[to] / usdRates[from]`.
 *
 * Both the Currency Converter and Finance use this helper so every pair is
 * derived from the exact same snapshot and remains consistent/reciprocal.
 * Returns null when either currency has no usable rate.
 */
export const getExchangeRate = (
	fromCurrency: string | null | undefined,
	toCurrency: string,
	usdRates: Record<string, number> | null | undefined
): number | null => {
	const to = toCurrency.toUpperCase();
	const from = (fromCurrency || to).toUpperCase();
	if (from === to) return 1;
	if (!usdRates) return null;

	const fromRate = usdRates[from];
	const toRate = usdRates[to];
	if (
		typeof fromRate !== "number" ||
		!Number.isFinite(fromRate) ||
		fromRate <= 0 ||
		typeof toRate !== "number" ||
		!Number.isFinite(toRate) ||
		toRate <= 0
	) {
		return null;
	}
	return toRate / fromRate;
};

/**
 * Convert `amount` from `fromCurrency` into `toCurrency` using the shared
 * USD-based rate table. Returns null when no usable rate exists.
 */
export const convertCurrencyAmount = (
	amount: number,
	fromCurrency: string | null | undefined,
	toCurrency: string,
	usdRates: Record<string, number> | null | undefined
): number | null => {
	if (!Number.isFinite(amount)) return null;
	const to = toCurrency.toUpperCase();
	const from = (fromCurrency || to).toUpperCase();
	if (from === to) return amount;

	const rate = getExchangeRate(from, to, usdRates);
	if (rate === null) return null;
	return amount * rate;
};

/**
 * Format a displayed exchange rate with enough precision for low-value
 * currencies (e.g. "0.000721" instead of rounding to "0.0007").
 */
export const formatExchangeRate = (rate: number | null | undefined): string => {
	if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
		return "";
	}
	return new Intl.NumberFormat("en-US", {
		maximumSignificantDigits: 6,
	}).format(rate);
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
