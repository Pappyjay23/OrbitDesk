/**
 * Offline global city timezone index (lazy-loaded when a picker opens).
 * Source: city-timezones@1.3.4 (MIT) condensed by
 * scripts/generate-timezone-index.mjs.
 */
export type CityIndexRow = [
	city: string,
	region: string,
	countryCode: string,
	timeZone: string,
	population: number,
	originalName?: string,
];

let cachedCityIndex: CityIndexRow[] | null = null;
let pendingRequest: Promise<CityIndexRow[]> | null = null;

const getDataUrl = () => {
	const base =
		(typeof import.meta !== "undefined" && import.meta.env?.BASE_URL) || "/";
	return `${base.replace(/\/$/, "")}/data/city-timezones.json`;
};

export const getLoadedCityTimeZoneIndex = (): CityIndexRow[] | null =>
	cachedCityIndex;

export const loadCityTimeZoneIndex = (): Promise<CityIndexRow[]> => {
	if (cachedCityIndex) return Promise.resolve(cachedCityIndex);
	if (pendingRequest) return pendingRequest;

	pendingRequest = fetch(getDataUrl())
		.then(async (response) => {
			if (!response.ok) {
				throw new Error(`City timezone data request failed: ${response.status}`);
			}
			const data: unknown = await response.json();
			if (!Array.isArray(data)) {
				throw new Error("Unexpected city timezone data format");
			}
			cachedCityIndex = data as CityIndexRow[];
			return cachedCityIndex;
		})
		.finally(() => {
			pendingRequest = null;
		});

	return pendingRequest;
};
