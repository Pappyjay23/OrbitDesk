import { describe, expect, it } from "vitest";
import {
	convertCurrencyAmount,
	formatRateTimestamp,
} from "@/utils/currency";

// exchangerate-api /latest/EUR shape: 1 EUR = 1.07 USD, 1 EUR = 0.86 GBP
const eurBaseRates = { EUR: 1, USD: 1.07, GBP: 0.86, JPY: 170 };

describe("convertCurrencyAmount", () => {
	it("returns the amount unchanged for the same currency (case-insensitive)", () => {
		expect(convertCurrencyAmount(100, "eur", "EUR", null)).toBe(100);
		expect(convertCurrencyAmount(100, undefined, "USD", null)).toBe(100);
	});

	it("converts a foreign amount into the display currency", () => {
		// 107 USD = 100 EUR
		expect(convertCurrencyAmount(107, "USD", "EUR", eurBaseRates)).toBeCloseTo(100);
		// 86 GBP = 100 EUR
		expect(convertCurrencyAmount(86, "GBP", "EUR", eurBaseRates)).toBeCloseTo(100);
		// 170 JPY = 1 EUR
		expect(convertCurrencyAmount(170, "JPY", "EUR", eurBaseRates)).toBeCloseTo(1);
	});

	it("is not fooled by the base currency appearing in the table", () => {
		// 1 USD should NOT be multiplied by 1.07 to get EUR; it is 1 / 1.07 EUR
		expect(convertCurrencyAmount(1, "USD", "EUR", eurBaseRates)).toBeCloseTo(
			1 / 1.07
		);
	});

	it("returns null when the rate table or currency rate is missing", () => {
		expect(convertCurrencyAmount(10, "NGN", "EUR", eurBaseRates)).toBeNull();
		expect(convertCurrencyAmount(10, "USD", "EUR", null)).toBeNull();
		expect(convertCurrencyAmount(10, "USD", "EUR", { USD: 0 })).toBeNull();
		expect(
			convertCurrencyAmount(10, "USD", "EUR", { USD: Number.NaN })
		).toBeNull();
	});

	it("returns null for non-finite amounts", () => {
		expect(convertCurrencyAmount(Number.NaN, "USD", "EUR", eurBaseRates)).toBeNull();
		expect(
			convertCurrencyAmount(Number.POSITIVE_INFINITY, "USD", "EUR", eurBaseRates)
		).toBeNull();
	});
});

describe("formatRateTimestamp", () => {
	it("returns null when there is no timestamp", () => {
		expect(formatRateTimestamp(null)).toBeNull();
		expect(formatRateTimestamp(undefined)).toBeNull();
		expect(formatRateTimestamp(0)).toBeNull();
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
