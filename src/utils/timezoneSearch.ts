import { COUNTRY_TIME_ZONES } from "@/data/countryTimeZones";
import type { CityIndexRow } from "./cityTimezoneIndex";
import {
	formatOffsetLabel,
	getCityLabel,
	getTimeZoneList,
	getTimeZoneLongName,
	getTimeZoneOffsetMinutes,
	getViewerTimeZone,
	getZoneAbbreviation,
	sanitizeTimeZone,
} from "./timezone";

export type TimezoneResultKind = "city" | "country" | "zone";

export type TimezoneSearchResult = {
	kind: TimezoneResultKind;
	timeZone: string;
	/** Friendly name suitable for a World Clock card (e.g. "Cincinnati"). */
	cityLabel: string;
	/** Primary row text. */
	label: string;
	/** Secondary location/context text (e.g. "Ohio, United States"). */
	detail: string;
	longName: string;
	abbreviation: string;
	offsetLabel: string;
	localTime: string;
};

export type TimezoneSearchOptions = {
	cityIndex?: CityIndexRow[] | null;
	now?: Date;
	viewerTimeZone?: string;
	limit?: number;
};

type ZoneCatalogEntry = {
	timeZone: string;
	cityLabel: string;
	longName: string;
	abbreviation: string;
	offsetLabel: string;
	offsetMinutes: number;
	/** Normalized word tokens for zone/name/abbreviation searches. */
	searchTokens: string[];
	/** Exact normalized offset tokens (gmt+1, utc+1, +1) for offset searches. */
	offsetTokens: string[];
};

type ZoneCatalog = {
	bucket: number;
	entries: ZoneCatalogEntry[];
	byTimeZone: Map<string, ZoneCatalogEntry>;
};

type PreparedCityRow = {
	row: CityIndexRow;
	cityNorm: string;
	altNorm: string;
	regionNorm: string;
	countryCodeLower: string;
	countryName: string;
	countryNorm: string;
	fullText: string;
	cityRegionText: string;
	population: number;
};

const HOUR_MS = 60 * 60 * 1000;

const DEFAULT_POPULAR_ZONES = [
	"America/New_York",
	"Europe/London",
	"Africa/Lagos",
	"Asia/Tokyo",
	"Asia/Dubai",
	"Europe/Paris",
	"America/Toronto",
	"America/Los_Angeles",
	"Asia/Singapore",
	"Australia/Sydney",
];

const COUNTRY_ALIASES: Record<string, string[]> = {
	AE: ["uae", "emirates"],
	GB: ["uk", "britain", "great britain"],
	KR: ["south korea"],
	KP: ["north korea"],
	US: ["usa", "united states of america"],
};

const normalizeText = (value: string): string =>
	value
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();

const normalizeQuery = (value: string): string =>
	normalizeText(value)
		.replace(/[,/|_]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();

const OFFSET_TERM_RE = /^(?:gmt|utc)?[+-]\d{1,2}(?::\d{2})?$/;
const isOffsetTerm = (term: string): boolean => OFFSET_TERM_RE.test(term);

const tokenize = (value: string): string[] =>
	Array.from(
		new Set(
			normalizeText(value)
				.replace(/[,/|_]+/g, " ")
				.split(/\s+/)
				.filter(Boolean)
		)
	);

/** Match every term; offset-like terms must match the full offset token so
 * "UTC+1" never matches "UTC+11", while name terms match word prefixes. */
const matchesTokens = (
	tokens: string[],
	offsetTokens: string[],
	terms: string[]
): boolean =>
	terms.every((term) =>
		isOffsetTerm(term)
			? offsetTokens.includes(term)
			: tokens.some((token) => token.startsWith(term))
	);

type DisplayNamesLike = new (
	locales?: string | string[],
	options?: { type: "region" }
) => { of: (code: string) => string | undefined };

let regionDisplayNames:
	| { of: (code: string) => string | undefined }
	| null
	| undefined;
const countryNameCache = new Map<string, string>();

export const getCountryDisplayName = (countryCode: string): string => {
	const code = countryCode.trim().toUpperCase();
	if (!/^[A-Z]{2}$/.test(code)) return countryCode;
	const cached = countryNameCache.get(code);
	if (cached) return cached;

	if (regionDisplayNames === undefined) {
		try {
			const Ctor = (Intl as unknown as { DisplayNames?: DisplayNamesLike })
				.DisplayNames;
			regionDisplayNames = Ctor ? new Ctor("en", { type: "region" }) : null;
		} catch {
			regionDisplayNames = null;
		}
	}
	let name = code;
	try {
		name = regionDisplayNames?.of(code) || code;
	} catch {
		name = code;
	}
	countryNameCache.set(code, name);
	return name;
};

const localTimeFormatterCache = new Map<string, Intl.DateTimeFormat>();
const formatLocalTime = (timeZone: string, now: Date): string => {
	let formatter = localTimeFormatterCache.get(timeZone);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat("en-US", {
			timeZone,
			hour: "numeric",
			minute: "2-digit",
		});
		localTimeFormatterCache.set(timeZone, formatter);
	}
	try {
		return formatter.format(now);
	} catch {
		return "";
	}
};

let catalogCache: ZoneCatalog | null = null;

const getZoneCatalog = (now: Date): ZoneCatalog => {
	const bucket = Math.floor(now.getTime() / HOUR_MS);
	if (catalogCache?.bucket === bucket) return catalogCache;

	const entries: ZoneCatalogEntry[] = getTimeZoneList().map((timeZone) => {
		const cityLabel = timeZone === "UTC" ? "UTC" : getCityLabel(timeZone);
		const offsetMinutes = getTimeZoneOffsetMinutes(timeZone, now);
		const offsetLabel = formatOffsetLabel(offsetMinutes);
		const longName = getTimeZoneLongName(timeZone, now);
		const abbreviation = getZoneAbbreviation(timeZone, now);
		const utcOffsetLabel = offsetLabel.replace("GMT", "UTC");
		return {
			timeZone,
			cityLabel,
			longName,
			abbreviation,
			offsetLabel,
			offsetMinutes,
			searchTokens: tokenize(
				`${cityLabel} ${timeZone} ${longName} ${abbreviation}`
			),
			offsetTokens: Array.from(
				new Set([
					normalizeText(offsetLabel),
					normalizeText(utcOffsetLabel),
					normalizeText(offsetLabel.replace(/^(GMT|UTC)/, "")),
				])
			),
		};
	});
	const byTimeZone = new Map(entries.map((entry) => [entry.timeZone, entry]));
	catalogCache = { bucket, entries, byTimeZone };
	return catalogCache;
};

const zonePopulation = new Map<string, number>();
for (const zones of Object.values(COUNTRY_TIME_ZONES)) {
	for (const [timeZone, population] of zones) {
		zonePopulation.set(
			timeZone,
			Math.max(zonePopulation.get(timeZone) ?? 0, population)
		);
	}
}

const countryNameByCode = new Map<string, string>();
const getCountryName = (code: string): string => {
	let name = countryNameByCode.get(code);
	if (!name) {
		name = getCountryDisplayName(code);
		countryNameByCode.set(code, name);
	}
	return name;
};

const preparedCityCache = new WeakMap<CityIndexRow[], PreparedCityRow[]>();

const prepareCityIndex = (rows: CityIndexRow[]): PreparedCityRow[] => {
	const cached = preparedCityCache.get(rows);
	if (cached) return cached;

	const prepared = rows.map((row) => {
		const [city, region, countryCode, , rawPopulation, originalName] = row;
		const cityNorm = normalizeText(city);
		const altNorm = originalName ? normalizeText(originalName) : cityNorm;
		const regionNorm = normalizeText(region);
		const countryCodeLower = countryCode.toLowerCase();
		const countryName = getCountryName(countryCode);
		const countryNorm = normalizeText(countryName);
		const cityRegionText = `${cityNorm} ${altNorm} ${regionNorm}`;
		return {
			row,
			cityNorm,
			altNorm,
			regionNorm,
			countryCodeLower,
			countryName,
			countryNorm,
			fullText: `${cityRegionText} ${countryCodeLower} ${countryNorm}`,
			cityRegionText,
			population: Number.isFinite(Number(rawPopulation))
				? Number(rawPopulation)
				: 0,
		};
	});
	preparedCityCache.set(rows, prepared);
	return prepared;
};

type CountryZoneEntry = {
	entry: ZoneCatalogEntry;
	population: number;
};

const getCountryZoneEntries = (
	countryCode: string,
	byTimeZone: Map<string, ZoneCatalogEntry>
): CountryZoneEntry[] => {
	const zones = COUNTRY_TIME_ZONES[countryCode] ?? [];
	const seenGroups = new Set<string>();
	const entries: CountryZoneEntry[] = [];
	for (const [timeZone, population] of zones) {
		const entry = byTimeZone.get(timeZone);
		if (!entry) continue;
		const groupKey = `${entry.longName}|${entry.offsetLabel}`;
		if (seenGroups.has(groupKey)) continue;
		seenGroups.add(groupKey);
		entries.push({ entry, population });
	}
	return entries.sort(
		(a, b) =>
			b.entry.offsetMinutes - a.entry.offsetMinutes ||
			b.population - a.population ||
			a.entry.timeZone.localeCompare(b.entry.timeZone)
	);
};

const toResult = (
	kind: TimezoneResultKind,
	entry: ZoneCatalogEntry,
	now: Date,
	overrides: { label?: string; detail?: string; cityLabel?: string } = {}
): TimezoneSearchResult => ({
	kind,
	timeZone: entry.timeZone,
	cityLabel: overrides.cityLabel ?? entry.cityLabel,
	label: overrides.label ?? entry.cityLabel,
	detail: overrides.detail ?? "",
	longName: entry.longName,
	abbreviation: entry.abbreviation,
	offsetLabel: entry.offsetLabel,
	localTime: formatLocalTime(entry.timeZone, now),
});

const matchesAll = (text: string, terms: string[]): boolean =>
	terms.every((term) => text.includes(term));

/**
 * Search time zones by city/region, country, time zone name, abbreviation or
 * GMT/UTC offset. Returns an ordered, deduplicated list of results that all
 * resolve to a canonical IANA zone.
 */
export const searchTimeZones = (
	rawQuery: string,
	options: TimezoneSearchOptions = {}
): TimezoneSearchResult[] => {
	const now = options.now ?? new Date();
	const limit = Math.max(1, options.limit ?? 40);
	const cityIndex = options.cityIndex ?? [];
	const catalog = getZoneCatalog(now);
	const normalizedQuery = normalizeQuery(rawQuery);
	const terms = normalizedQuery ? normalizedQuery.split(" ") : [];

	if (terms.length === 0) {
		const viewerZone = sanitizeTimeZone(
			options.viewerTimeZone ?? getViewerTimeZone()
		);
		const results: TimezoneSearchResult[] = [];
		const seen = new Set<string>();
		const addDefault = (timeZone: string, detail: string) => {
			const entry = catalog.byTimeZone.get(timeZone);
			if (!entry || seen.has(timeZone) || results.length >= limit) return;
			seen.add(timeZone);
			results.push(toResult("zone", entry, now, { detail }));
		};
		addDefault(viewerZone, "Your current time zone");
		for (const timeZone of DEFAULT_POPULAR_ZONES) {
			addDefault(timeZone, "");
		}
		return results;
	}

	const results: TimezoneSearchResult[] = [];
	const seenResultKeys = new Set<string>();
	const pushResult = (result: TimezoneSearchResult) => {
		if (results.length >= limit) return;
		const key = `${result.kind}|${result.timeZone}|${result.cityLabel.toLowerCase()}|${result.detail.toLowerCase()}`;
		if (seenResultKeys.has(key)) return;
		seenResultKeys.add(key);
		results.push(result);
	};

	// 1. Cities and regions (needs the lazy city index).
	if (cityIndex.length > 0) {
		const prepared = prepareCityIndex(cityIndex);
		const cityMatches: Array<{ item: PreparedCityRow; score: number }> = [];

		for (const item of prepared) {
			if (!matchesAll(item.fullText, terms)) continue;
			if (!terms.some((term) => item.cityRegionText.includes(term))) continue;

			let score = 0;
			for (const term of terms) {
				if (item.cityNorm === term || item.altNorm === term) {
					score += 120;
				} else if (
					item.cityNorm.startsWith(term) ||
					item.altNorm.startsWith(term)
				) {
					score += 85;
				} else if (
					item.cityNorm.includes(term) ||
					item.altNorm.includes(term)
				) {
					score += 55;
				}
				if (item.regionNorm.includes(term)) score += 20;
				if (
					item.countryNorm.includes(term) ||
					item.countryCodeLower === term
				) {
					score += 10;
				}
			}
			cityMatches.push({ item, score });
		}

		cityMatches.sort(
			(a, b) =>
				b.score - a.score ||
				b.item.population - a.item.population ||
				a.item.row[0].localeCompare(b.item.row[0]) ||
				a.item.row[1].localeCompare(b.item.row[1])
		);

		for (const { item } of cityMatches.slice(0, 8)) {
			const [city, region, , timeZone] = item.row;
			const entry = catalog.byTimeZone.get(timeZone);
			if (!entry) continue;
			const detail = [region, item.countryName].filter(Boolean).join(", ");
			pushResult(
				toResult("city", entry, now, {
					label: city,
					detail,
					cityLabel: city,
				})
			);
		}
	}

	// 2. Countries and their canonical zones (single-zone country shortcuts +
	// deduped multi-zone choices for large countries).
	const countryMatches: Array<{
		result: TimezoneSearchResult;
		offsetMinutes: number;
		population: number;
		score: number;
	}> = [];
	for (const [code, zones] of Object.entries(COUNTRY_TIME_ZONES)) {
		if (zones.length === 0) continue;
		const countryName = getCountryName(code);
		const countryNorm = normalizeText(countryName);
		const codeNorm = normalizeText(code);
		const aliasTokens = (COUNTRY_ALIASES[code] ?? []).flatMap(tokenize);
		const identityTokens = [
			...tokenize(countryName),
			codeNorm,
			...aliasTokens,
		];
		const identityMatched = terms.some((term) =>
			term.length <= 2
				? identityTokens.includes(term)
				: identityTokens.some((token) => token.startsWith(term))
		);
		if (!identityMatched) continue;

		const identityScore =
			countryNorm === normalizedQuery || codeNorm === normalizedQuery
				? 100
				: countryNorm.startsWith(normalizedQuery)
				? 80
				: 50;
		const entries = getCountryZoneEntries(code, catalog.byTimeZone);
		const singleZoneCountry = entries.length === 1;

		for (const { entry, population } of entries) {
			const combinedTokens = [...identityTokens, ...entry.searchTokens];
			if (!matchesTokens(combinedTokens, entry.offsetTokens, terms)) continue;
			countryMatches.push({
				result: toResult("country", entry, now, {
					label: countryName,
					detail: entry.cityLabel,
					cityLabel: singleZoneCountry ? countryName : entry.cityLabel,
				}),
				offsetMinutes: entry.offsetMinutes,
				population,
				score: identityScore,
			});
		}
	}
	countryMatches.sort(
		(a, b) =>
			b.score - a.score ||
			b.offsetMinutes - a.offsetMinutes ||
			b.population - a.population ||
			a.result.timeZone.localeCompare(b.result.timeZone)
	);
	for (const match of countryMatches) {
		if (results.length >= limit) break;
		pushResult(match.result);
	}

	// 3. Time zone names, abbreviations, offsets and canonical zone cities.
	// Group equivalent zones (e.g. New York/Detroit/Indianapolis are all
	// "Eastern Time · EST · GMT-5") and keep the most populous representative.
	const zoneMatches = catalog.entries
		.filter((entry) =>
			matchesTokens(entry.searchTokens, entry.offsetTokens, terms)
		)
		.map((entry) => ({
			entry,
			population: zonePopulation.get(entry.timeZone) ?? 0,
		}))
		.sort(
			(a, b) =>
				b.population - a.population ||
				a.entry.timeZone.localeCompare(b.entry.timeZone)
		);
	const seenZoneGroups = new Set<string>();
	for (const { entry } of zoneMatches) {
		if (results.length >= limit) break;
		const groupKey = `${entry.longName}|${entry.abbreviation}|${entry.offsetLabel}`;
		if (seenZoneGroups.has(groupKey)) continue;
		seenZoneGroups.add(groupKey);
		const alreadyShown = results.some(
			(result) =>
				result.timeZone === entry.timeZone &&
				result.cityLabel.toLowerCase() === entry.cityLabel.toLowerCase()
		);
		if (alreadyShown) continue;
		pushResult(toResult("zone", entry, now));
	}

	return results;
};
