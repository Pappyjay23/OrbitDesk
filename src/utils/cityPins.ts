export const MAX_PINNED_CITIES = 2;

export type PinnableCity = {
	timezone: string;
	pinned: boolean;
};

/** Pinned saved cities in their existing order, capped at the Home limit. */
export const getPinnedCities = <T extends PinnableCity>(cities: T[]): T[] =>
	cities.filter((city) => city.pinned).slice(0, MAX_PINNED_CITIES);

export const canPinMoreCities = (cities: PinnableCity[]): boolean =>
	cities.filter((city) => city.pinned).length < MAX_PINNED_CITIES;

export type TogglePinResult<T> =
	| { ok: true; nextPinned: boolean; cities: T[] }
	| { ok: false; reason: "not-found" | "limit" };

/** Toggle a saved city's pinned flag, enforcing the two-city limit. */
export const toggleCityPin = <T extends PinnableCity>(
	cities: T[],
	timezone: string
): TogglePinResult<T> => {
	const target = cities.find((city) => city.timezone === timezone);
	if (!target) return { ok: false, reason: "not-found" };
	if (!target.pinned && !canPinMoreCities(cities)) {
		return { ok: false, reason: "limit" };
	}
	const nextPinned = !target.pinned;
	return {
		ok: true,
		nextPinned,
		cities: cities.map((city) =>
			city.timezone === timezone ? { ...city, pinned: nextPinned } : city
		),
	};
};
