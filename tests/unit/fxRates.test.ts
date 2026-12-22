import { describe, expect, it, vi } from "vitest";
import {
	FX_CACHE_KEY,
	FX_TTL_MS,
	LEGACY_FX_CACHE_KEY,
	isFxCacheFresh,
	normalizeUsdRates,
	readFxCache,
	writeFxCache,
	type FxStorage,
	type UsdRatesTable,
} from "@/utils/fxRates";

const createStorage = () => {
	const data = new Map<string, string>();
	const storage: FxStorage = {
		getItem: (key) => data.get(key) ?? null,
		setItem: (key, value) => {
			data.set(key, value);
		},
		removeItem: (key) => {
			data.delete(key);
		},
	};
	return { storage, data };
};

describe("normalizeUsdRates", () => {
	it("uppercases codes, forces USD=1 and drops invalid values", () => {
		expect(
			normalizeUsdRates({
				usd: 1.2,
				eur: 0.935,
				bad: "x",
				neg: -1,
				zero: 0,
				nan: Number.NaN,
			})
		).toEqual({ USD: 1, EUR: 0.935 });
	});

	it("rejects empty, non-object, or USD-only tables", () => {
		expect(normalizeUsdRates(null)).toBeNull();
		expect(normalizeUsdRates([])).toBeNull();
		expect(normalizeUsdRates({ USD: 1 })).toBeNull();
	});
});

describe("FX cache helpers", () => {
	it("round-trips a valid USD table and removes the legacy cache", () => {
		const { storage } = createStorage();
		storage.setItem(LEGACY_FX_CACHE_KEY, '{"USD":{"rates":{"EUR":0.9}}}');
		const table: UsdRatesTable = {
			base: "USD",
			rates: { USD: 1, EUR: 0.935 },
			fetchedAt: 1_000,
			date: "2026-12-23",
		};

		writeFxCache(table, storage);
		expect(readFxCache(storage)).toEqual(table);
		expect(storage.getItem(LEGACY_FX_CACHE_KEY)).toBeNull();
	});

	it("returns null for malformed or wrong-base entries", () => {
		const { storage } = createStorage();
		storage.setItem(FX_CACHE_KEY, "not json");
		expect(readFxCache(storage)).toBeNull();

		storage.setItem(
			FX_CACHE_KEY,
			JSON.stringify({ base: "EUR", rates: { USD: 1 }, fetchedAt: 1000 })
		);
		expect(readFxCache(storage)).toBeNull();

		storage.setItem(
			FX_CACHE_KEY,
			JSON.stringify({ base: "USD", rates: { USD: 1 }, fetchedAt: 1000 })
		);
		expect(readFxCache(storage)).toBeNull();
	});

	it("treats tables as fresh only within the TTL", () => {
		const table: UsdRatesTable = {
			base: "USD",
			rates: { USD: 1, EUR: 0.9 },
			fetchedAt: 10_000,
		};
		expect(isFxCacheFresh(table, 10_000)).toBe(true);
		expect(isFxCacheFresh(table, 10_000 + FX_TTL_MS - 1)).toBe(true);
		expect(isFxCacheFresh(table, 10_000 + FX_TTL_MS)).toBe(false);
		expect(isFxCacheFresh(table, 9_000)).toBe(false);
		expect(isFxCacheFresh(null, 10_000)).toBe(false);
	});

	it("handles missing storage and storage failures without throwing", () => {
		expect(readFxCache(null)).toBeNull();
		const table: UsdRatesTable = {
			base: "USD",
			rates: { USD: 1, EUR: 0.9 },
			fetchedAt: 1,
		};
		expect(() => writeFxCache(table, null)).not.toThrow();

		const failing: FxStorage = {
			getItem: () => {
				throw new Error("unavailable");
			},
			setItem: () => {
				throw new Error("unavailable");
			},
			removeItem: () => {
				throw new Error("unavailable");
			},
		};
		expect(readFxCache(failing)).toBeNull();

		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			expect(() => writeFxCache(table, failing)).not.toThrow();
		} finally {
			errorSpy.mockRestore();
		}
	});
});
