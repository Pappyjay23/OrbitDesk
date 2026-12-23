export const CURRENT_CITY_ID = "current-city";
export const LEGACY_CITY_ID_PREFIX = "legacy:";

/** Synthetic cache key for rows saved before cities were keyed by UUID. */
export const getLegacyCityId = (timezone: string): string =>
	`${LEGACY_CITY_ID_PREFIX}${timezone}`;

/** True for real server UUIDs, false for the local home or legacy cache rows. */
export const isServerCityId = (id?: string): id is string =>
	Boolean(
		id &&
			id !== CURRENT_CITY_ID &&
			!id.startsWith(LEGACY_CITY_ID_PREFIX)
	);

export type PlaceLabel = {
	city: string;
	timezone: string;
};

/** Compare display labels the same way the duplicate guard does. */
export const normalizeCityLabel = (label: string): string =>
	label.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

/** A saved place is the same place only when label and IANA zone match. */
export const isSameSavedPlace = (a: PlaceLabel, b: PlaceLabel): boolean =>
	a.timezone === b.timezone &&
	normalizeCityLabel(a.city) === normalizeCityLabel(b.city);

/**
 * Find an existing saved place matching the candidate. The detected home city
 * is marked `active` and is never treated as a saved duplicate.
 */
export const findDuplicateSavedPlace = <
	T extends PlaceLabel & { active?: boolean },
>(
	cities: T[],
	candidate: PlaceLabel
): T | undefined =>
	cities.find(
		(city) => !city.active && isSameSavedPlace(city, candidate)
	);

/**
 * Collapse places by IANA zone for calculations such as the meeting planner
 * (Lagos and Abeokuta share identical working hours). Preserves first-seen
 * order and prefers an active/current city as the representative label.
 */
export const getUniquePlacesByTimeZone = <
	T extends PlaceLabel & { active?: boolean },
>(
	places: T[]
): T[] => {
	const byZone = new Map<string, T>();
	for (const place of places) {
		const existing = byZone.get(place.timezone);
		if (!existing) {
			byZone.set(place.timezone, place);
		} else if (!existing.active && place.active) {
			byZone.set(place.timezone, place);
		}
	}
	return Array.from(byZone.values());
};
