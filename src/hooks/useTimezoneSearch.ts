import {
	getLoadedCityTimeZoneIndex,
	loadCityTimeZoneIndex,
	type CityIndexRow,
} from "@/utils/cityTimezoneIndex";
import {
	searchTimeZones,
	type TimezoneSearchResult,
} from "@/utils/timezoneSearch";
import { useEffect, useMemo, useState } from "react";

export const useTimezoneSearch = (query: string, enabled: boolean) => {
	const [cityIndex, setCityIndex] = useState<CityIndexRow[] | null>(() =>
		getLoadedCityTimeZoneIndex()
	);
	const [cityIndexLoading, setCityIndexLoading] = useState(false);
	const [cityIndexError, setCityIndexError] = useState(false);

	useEffect(() => {
		if (!enabled || cityIndex) return;
		let cancelled = false;
		setCityIndexLoading(true);
		setCityIndexError(false);
		loadCityTimeZoneIndex()
			.then((rows) => {
				if (!cancelled) setCityIndex(rows);
			})
			.catch((error) => {
				console.error("Failed to load city timezone data:", error);
				if (!cancelled) setCityIndexError(true);
			})
			.finally(() => {
				if (!cancelled) setCityIndexLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [enabled, cityIndex]);

	const results = useMemo<TimezoneSearchResult[]>(
		() => searchTimeZones(query, { cityIndex }),
		[query, cityIndex]
	);

	return { results, cityIndexLoading, cityIndexError };
};
