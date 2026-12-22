import { describe, expect, it } from "vitest";
import {
	convertCurrencyAmount,
	formatExchangeRate,
	formatMoney,
	formatRateTimestamp,
	getExchangeRate,
	LEGACY_TRANSACTION_CURRENCY,
	normalizeTransactionCurrency,
} from "@/utils/currency";

// USD-based table: 1 USD = rates[code] units of code.
const usdRates: Record<string, number> = {
	USD: 1,
	EUR: 0.935,
	GBP: 0.783,
	JPY: 161.69,
	NGN: 1387.06,
};

describe("getExchangeRate", () => {
	it("derives direct and cross rates from one USD-based table", () => {
		expect(getExchangeRate("USD", "NGN", usdRates)).toBeCloseTo(1387.06, 6);
		expect(getExchangeRate("NGN", "USD", usdRates)).toBeCloseTo(
			1 / 1387.06,
			10
		);
		expect(getExchangeRate("EUR", "GBP", usdRates)).toBeCloseTo(
			0.783 / 0.935,
			10
		);
		expect(getExchangeRate("ngn", "usd", usdRates)).toBeCloseTo(
			1 / 1387.06,
			10
		);
	});

	it("returns 1 for identical currencies even without a rate table", () => {
		expect(getExchangeRate("EUR", "EUR", null)).toBe(1);
		expect(getExchangeRate(undefined, "USD", null)).toBe(1);
	});

	it("returns null when either currency is missing or invalid", () => {
		expect(getExchangeRate("USD", "XYZ", usdRates)).toBeNull();
		expect(getExchangeRate("XYZ", "USD", usdRates)).toBeNull();
		expect(getExchangeRate("USD", "NGN", null)).toBeNull();
		expect(getExchangeRate("USD", "NGN", { USD: 1, NGN: 0 })).toBeNull();
		expect(
			getExchangeRate("USD", "NGN", { USD: Number.NaN, NGN: 1 })
		).toBeNull();
	});
});

describe("convertCurrencyAmount", () => {
	it("returns the amount unchanged for the same currency (case-insensitive)", () => {
		expect(convertCurrencyAmount(100, "eur", "EUR", null)).toBe(100);
		expect(convertCurrencyAmount(100, undefined, "USD", null)).toBe(100);
	});

	it("converts using the shared USD table in both directions", () => {
		expect(convertCurrencyAmount(100, "EUR", "USD", usdRates)).toBeCloseTo(
			100 / 0.935,
			10
		);
		expect(convertCurrencyAmount(100, "GBP", "USD", usdRates)).toBeCloseTo(
			100 / 0.783,
			10
		);
		expect(convertCurrencyAmount(1200, "USD", "NGN", usdRates)).toBeCloseTo(
			1200 * 1387.06,
			6
		);
		expect(convertCurrencyAmount(1387.06, "NGN", "USD", usdRates)).toBeCloseTo(
			1,
			10
		);
		expect(convertCurrencyAmount(100, "EUR", "GBP", usdRates)).toBeCloseTo(
			(100 * 0.783) / 0.935,
			10
		);
	});

	it("round-trips between currencies exactly (up to floating point)", () => {
		const pairs: Array<[string, string]> = [
			["USD", "NGN"],
			["EUR", "GBP"],
			["JPY", "NGN"],
		];
		for (const [from, to] of pairs) {
			const converted = convertCurrencyAmount(123.45, from, to, usdRates);
			expect(converted).not.toBeNull();
			const roundTrip = convertCurrencyAmount(
				converted as number,
				to,
				from,
				usdRates
			);
			expect(roundTrip).toBeCloseTo(123.45, 9);
		}
	});

	it("matches the Converter calculation for the same amount and pair", () => {
		const amount = 850000;
		const converterRate = getExchangeRate("NGN", "USD", usdRates);
		expect(converterRate).not.toBeNull();
		const converterResult = amount * (converterRate as number);
		const financeResult = convertCurrencyAmount(
			amount,
			"NGN",
			"USD",
			usdRates
		);
		expect(financeResult).toBeCloseTo(converterResult, 10);
	});

	it("returns null when the rate table or currency rate is missing", () => {
		expect(convertCurrencyAmount(10, "NGN", "EUR", { EUR: 1 })).toBeNull();
		expect(convertCurrencyAmount(10, "USD", "EUR", null)).toBeNull();
		expect(
			convertCurrencyAmount(10, "USD", "EUR", { USD: 1, EUR: 0 })
		).toBeNull();
		expect(
			convertCurrencyAmount(10, "USD", "EUR", {
				USD: 1,
				EUR: Number.NaN,
			})
		).toBeNull();
	});

	it("returns null for non-finite amounts", () => {
		expect(
			convertCurrencyAmount(Number.NaN, "USD", "EUR", usdRates)
		).toBeNull();
		expect(
			convertCurrencyAmount(
				Number.POSITIVE_INFINITY,
				"USD",
				"EUR",
				usdRates
			)
		).toBeNull();
	});
});

describe("normalizeTransactionCurrency", () => {
	it("defaults missing or blank currencies to the legacy NGN assumption", () => {
		expect(LEGACY_TRANSACTION_CURRENCY).toBe("NGN");
		expect(normalizeTransactionCurrency(null)).toBe("NGN");
		expect(normalizeTransactionCurrency(undefined)).toBe("NGN");
		expect(normalizeTransactionCurrency("")).toBe("NGN");
		expect(normalizeTransactionCurrency("   ")).toBe("NGN");
	});

	it("trims and uppercases valid currency codes", () => {
		expect(normalizeTransactionCurrency("usd")).toBe("USD");
		expect(normalizeTransactionCurrency(" eur ")).toBe("EUR");
		expect(normalizeTransactionCurrency("NGN")).toBe("NGN");
	});

	it("converts a legacy row as NGN instead of treating it as the display currency", () => {
		const legacyRow = { amount: 300000, currency: undefined };
		const converted = convertCurrencyAmount(
			legacyRow.amount,
			normalizeTransactionCurrency(legacyRow.currency),
			"USD",
			usdRates
		);
		expect(converted).toBeCloseTo(300000 / 1387.06, 6);
		expect(converted).not.toBe(legacyRow.amount);
	});
});

describe("formatExchangeRate", () => {
	it("keeps precision for low-value currencies instead of rounding to 4 decimals", () => {
		expect(formatExchangeRate(0.000721)).toBe("0.000721");
		expect(formatExchangeRate(0.000577)).toBe("0.000577");
		expect(formatExchangeRate(0.00618)).toBe("0.00618");
	});

	it("formats typical and inverse rates compactly", () => {
		expect(formatExchangeRate(1387.06)).toBe("1,387.06");
		expect(formatExchangeRate(1.06951871657754)).toBe("1.06952");
		expect(formatExchangeRate(0.935)).toBe("0.935");
		expect(formatExchangeRate(1)).toBe("1");
	});

	it("returns an empty string for invalid rates", () => {
		expect(formatExchangeRate(null)).toBe("");
		expect(formatExchangeRate(undefined)).toBe("");
		expect(formatExchangeRate(0)).toBe("");
		expect(formatExchangeRate(Number.NaN)).toBe("");
	});
});

describe("formatMoney", () => {
	it("adds thousands separators, two decimals, symbol and currency code", () => {
		expect(formatMoney(42000, "NGN")).toBe("₦42,000.00 NGN");
		expect(formatMoney(1234567.5, "USD")).toBe("$1,234,567.50 USD");
		expect(formatMoney(1234.5, "eur")).toBe("€1,234.50 EUR");
	});

	it("never abbreviates large values (unlike formatReadableBalance)", () => {
		expect(formatMoney(1_000_000_000, "USD")).toBe("$1,000,000,000.00 USD");
		expect(formatMoney(2_500_000, "NGN")).toBe("₦2,500,000.00 NGN");
	});

	it("falls back to the ISO code when no symbol is known", () => {
		expect(formatMoney(1234.5, "XYZ")).toBe("1,234.50 XYZ");
	});

	it("handles zero and non-finite amounts safely", () => {
		expect(formatMoney(0, "USD")).toBe("$0.00 USD");
		expect(formatMoney(Number.NaN, "USD")).toBe("$0.00 USD");
	});
});

describe("formatRateTimestamp", () => {
	it("returns null for missing or non-finite timestamps", () => {
		expect(formatRateTimestamp(null)).toBeNull();
		expect(formatRateTimestamp(undefined)).toBeNull();
		expect(formatRateTimestamp(0)).toBeNull();
		expect(formatRateTimestamp(Number.NaN)).toBeNull();
	});

	it("formats a timestamp into a short date + time label", () => {
		const label = formatRateTimestamp(
			new Date(2026, 11, 21, 16, 15).getTime()
		);
		expect(label).toContain("Dec");
		expect(label).toContain("21");
		expect(label).toMatch(/4:15\sPM/);
	});
});
