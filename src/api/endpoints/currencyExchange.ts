import currencyExchangeClient from "../axios/currencyExchange";
import { createClient } from "../createClient";

const historicalRatesClient = createClient({
	baseURL: "https://api.frankfurter.dev/v1",
	label: "Historical FX (Frankfurter)",
	config: { timeout: 10000 },
});

export type HistoricalRatePoint = {
	/** Calendar day of the reference rate, YYYY-MM-DD (local business day) */
	isoDate: string;
	/** Units of the target currency per 1 unit of the base currency */
	rate: number;
};

const formatDateParam = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
		date.getDate()
	).padStart(2, "0")}`;

export type UsdRatesResponse = {
	base?: string;
	date?: string;
	rates?: Record<string, number>;
};

/** Single canonical USD-based rate table shared by Converter + Finance. */
export const fetchUsdRates = async (): Promise<UsdRatesResponse> => {
	const res = await currencyExchangeClient.get("/USD");
	return res.data;
};

/**
 * Real historical fiat rates from the ECB (via Frankfurter).
 * Business days only — weekends/holidays are absent from the series.
 * Throws for pairs the ECB does not publish (e.g. NGN).
 */
export const fetchHistoricalRates = async (
	fromCurrency: string,
	toCurrency: string,
	days: number
): Promise<HistoricalRatePoint[]> => {
	const from = fromCurrency.toUpperCase();
	const to = toCurrency.toUpperCase();

	const end = new Date();
	const start = new Date(end.getFullYear(), end.getMonth(), end.getDate());
	start.setDate(start.getDate() - (Math.max(1, days) - 1));

	// Converting a currency to itself is always 1:1.
	if (from === to) {
		const points: HistoricalRatePoint[] = [];
		const cursor = new Date(start);
		while (cursor <= end) {
			points.push({ isoDate: formatDateParam(cursor), rate: 1 });
			cursor.setDate(cursor.getDate() + 1);
		}
		return points;
	}

	const response = await historicalRatesClient.get(
		`/${formatDateParam(start)}..${formatDateParam(end)}`,
		{ params: { base: from, symbols: to } }
	);

	const rates: Record<string, Record<string, number>> =
		response.data?.rates ?? {};

	return Object.entries(rates)
		.map(([isoDate, rateMap]) => ({ isoDate, rate: rateMap?.[to] }))
		.filter(
			(point): point is HistoricalRatePoint =>
				typeof point.rate === "number" && Number.isFinite(point.rate)
		)
		.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
};
