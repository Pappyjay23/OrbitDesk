export type OrderableCity = {
	id?: string;
	city: string;
	timezone: string;
	/** Server created_at timestamp; persisted in IndexedDB for offline ordering */
	createdAt?: string;
};

const toTimestamp = (value?: string): number | null => {
	if (!value) return null;
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? parsed : null;
};

/**
 * One deterministic place order for online and offline reads:
 * created_at ascending, then city, IANA timezone, and place id. Entries without
 * a persisted timestamp (older cache rows) sort after dated entries.
 */
export const sortClockCities = <T extends OrderableCity>(cities: T[]): T[] =>
	[...cities].sort((a, b) => {
		const aTime = toTimestamp(a.createdAt);
		const bTime = toTimestamp(b.createdAt);
		const tieBreak =
			a.city.localeCompare(b.city) ||
			a.timezone.localeCompare(b.timezone) ||
			(a.id ?? "").localeCompare(b.id ?? "");

		if (aTime === null && bTime === null) return tieBreak;
		if (aTime === null) return 1;
		if (bTime === null) return -1;
		if (aTime !== bTime) return aTime - bTime;
		return tieBreak;
	});
