export const FX_BASE_CURRENCY = "USD" as const;
export const FX_CACHE_KEY = "orbitdesk_fx_rates_usd_v2";
export const LEGACY_FX_CACHE_KEY = "orbitdesk_fx_rates_v1";
export const FX_TTL_MS = 10 * 60 * 1000;

/**
 * Canonical app-wide rate table. All conversions derive their pair rate from
 * this single USD-based snapshot: `1 USD = rates[code] code`.
 */
export type UsdRatesTable = {
	base: typeof FX_BASE_CURRENCY;
	rates: Record<string, number>;
	fetchedAt: number;
	/** Provider reference date (YYYY-MM-DD) when supplied. */
	date?: string;
};

export type FxStorage = {
	getItem: (key: string) => string | null;
	setItem: (key: string, value: string) => void;
	removeItem: (key: string) => void;
};

const getDefaultStorage = (): FxStorage | null => {
	try {
		return typeof localStorage === "undefined" ? null : localStorage;
	} catch {
		return null;
	}
};

/** Clean an API rate map into a USD-based table with uppercase ISO codes. */
export const normalizeUsdRates = (
	rates: unknown
): Record<string, number> | null => {
	if (!rates || typeof rates !== "object" || Array.isArray(rates)) return null;

	const clean: Record<string, number> = {};
	for (const [rawCode, value] of Object.entries(rates)) {
		if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
			continue;
		}
		const code = rawCode.trim().toUpperCase();
		if (!code) continue;
		clean[code] = value;
	}

	// A USD-based table always has USD = 1; some providers round/omit it.
	clean[FX_BASE_CURRENCY] = 1;
	return Object.keys(clean).length > 1 ? clean : null;
};

export const readFxCache = (
	storage: FxStorage | null = getDefaultStorage()
): UsdRatesTable | null => {
	if (!storage) return null;
	try {
		// Drop the legacy per-display-currency cache shape.
		storage.removeItem(LEGACY_FX_CACHE_KEY);
		const raw = storage.getItem(FX_CACHE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<UsdRatesTable> | null;
		if (!parsed || parsed.base !== FX_BASE_CURRENCY) return null;
		if (
			typeof parsed.fetchedAt !== "number" ||
			!Number.isFinite(parsed.fetchedAt)
		) {
			return null;
		}
		const rates = normalizeUsdRates(parsed.rates);
		if (!rates) return null;
		return {
			base: FX_BASE_CURRENCY,
			rates,
			fetchedAt: parsed.fetchedAt,
			date: typeof parsed.date === "string" ? parsed.date : undefined,
		};
	} catch {
		return null;
	}
};

export const writeFxCache = (
	table: UsdRatesTable,
	storage: FxStorage | null = getDefaultStorage()
): void => {
	if (!storage) return;
	try {
		storage.setItem(FX_CACHE_KEY, JSON.stringify(table));
	} catch (cacheError) {
		console.error("Failed to persist FX cache:", cacheError);
	}
};

export const isFxCacheFresh = (
	table: UsdRatesTable | null,
	now = Date.now(),
	ttlMs = FX_TTL_MS
): boolean => {
	if (!table) return false;
	const age = now - table.fetchedAt;
	return age >= 0 && age < ttlMs;
};
