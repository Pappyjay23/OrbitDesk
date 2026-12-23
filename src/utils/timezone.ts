/**
 * Timezone helpers built directly on `Intl.DateTimeFormat`.
 *
 * Golden rule: never create a Date from a locale-formatted string
 * (e.g. `new Date(date.toLocaleString("en-US", { timeZone }))`) — that string
 * carries no zone, gets parsed in the browser's zone, and is then converted
 * again, shifting the result by the viewer's UTC offset. Always format a real
 * `Date` instant with `timeZone` instead.
 */

export type ZoneInfo = {
	timeZone: string;
	city: string;
	/** 12-hour clock without AM/PM, e.g. "03:45:10" */
	time: string;
	ampm: "AM" | "PM";
	/** 24-hour clock without seconds, e.g. "15:45" */
	time24h: string;
	/** e.g. "Monday, December 21, 2026" */
	date: string;
	/** e.g. "Dec 21" */
	dateShort: string;
	/** Calendar date in the zone as YYYY-MM-DD */
	isoDate: string;
	/** e.g. "Mon" */
	weekdayShort: string;
	/** 0–23 local hour in the zone */
	hour24: number;
	minute: number;
	/** Minutes east of UTC (e.g. Lagos = +60, New York = -300) */
	offsetMinutes: number;
	/** e.g. "GMT+0", "GMT+1", "GMT-5", "GMT+5:30" */
	offsetLabel: string;
	/** e.g. "3h ahead of you", "Same time as you" */
	relativeToUser: string;
	/** True between 09:00 and 17:00 local time (Mon–Fri omitted on purpose) */
	isWorkingHours: boolean;
};

export const WORKING_HOURS_START = 9;
export const WORKING_HOURS_END = 17;

const FALLBACK_TIME_ZONES = [
	"UTC",
	"Africa/Accra",
	"Africa/Cairo",
	"Africa/Johannesburg",
	"Africa/Lagos",
	"Africa/Nairobi",
	"America/Argentina/Buenos_Aires",
	"America/Bogota",
	"America/Chicago",
	"America/Denver",
	"America/Los_Angeles",
	"America/Mexico_City",
	"America/New_York",
	"America/Phoenix",
	"America/Sao_Paulo",
	"America/Toronto",
	"America/Vancouver",
	"Asia/Bangkok",
	"Asia/Dhaka",
	"Asia/Dubai",
	"Asia/Hong_Kong",
	"Asia/Jakarta",
	"Asia/Karachi",
	"Asia/Kathmandu",
	"Asia/Kolkata",
	"Asia/Manila",
	"Asia/Riyadh",
	"Asia/Seoul",
	"Asia/Shanghai",
	"Asia/Singapore",
	"Asia/Taipei",
	"Asia/Tehran",
	"Asia/Tokyo",
	"Australia/Auckland",
	"Australia/Perth",
	"Australia/Sydney",
	"Europe/Amsterdam",
	"Europe/Athens",
	"Europe/Berlin",
	"Europe/Brussels",
	"Europe/Dublin",
	"Europe/Istanbul",
	"Europe/Lisbon",
	"Europe/London",
	"Europe/Madrid",
	"Europe/Moscow",
	"Europe/Paris",
	"Europe/Prague",
	"Europe/Rome",
	"Europe/Stockholm",
	"Europe/Warsaw",
	"Europe/Zurich",
	"Pacific/Auckland",
	"Pacific/Fiji",
	"Pacific/Honolulu",
	"Pacific/Kiritimati",
];

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();
const dateFormatterCache = new Map<string, Intl.DateTimeFormat>();
const shortDateFormatterCache = new Map<string, Intl.DateTimeFormat>();
const weekdayFormatterCache = new Map<string, Intl.DateTimeFormat>();

const sanitizeCache = new Map<string, string>();

/** Returns the zone if it is a valid IANA zone, otherwise "UTC". */
export const sanitizeTimeZone = (timeZone?: string | null): string => {
	if (!timeZone) return "UTC";
	const cached = sanitizeCache.get(timeZone);
	if (cached) return cached;

	let resolved = "UTC";
	try {
		new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
		resolved = timeZone;
	} catch {
		resolved = "UTC";
	}
	sanitizeCache.set(timeZone, resolved);
	return resolved;
};

export const isValidTimeZone = (timeZone: string): boolean => {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
		return true;
	} catch {
		return false;
	}
};

export const getViewerTimeZone = (): string => {
	try {
		return sanitizeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
	} catch {
		return "UTC";
	}
};

const getPartsFormatter = (timeZone: string) => {
	let formatter = partsFormatterCache.get(timeZone);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat("en-GB", {
			timeZone,
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
			hourCycle: "h23",
		});
		partsFormatterCache.set(timeZone, formatter);
	}
	return formatter;
};

type ZonedParts = {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
};

const getZonedParts = (timeZone: string, date: Date): ZonedParts => {
	const parts = getPartsFormatter(timeZone).formatToParts(date);
	const values: Record<string, number> = {};
	for (const part of parts) {
		if (part.type !== "literal") values[part.type] = Number(part.value);
	}
	return {
		year: values.year,
		month: values.month,
		day: values.day,
		// Some older engines can still emit "24" for midnight with h23-like
		// formatters; normalise it to 0 so hour math stays correct.
		hour: values.hour === 24 ? 0 : values.hour,
		minute: values.minute,
		second: values.second,
	};
};

/**
 * Offset of `timeZone` from UTC at the given instant, in minutes east of UTC.
 * Positive for zones ahead of UTC (Lagos = +60), negative for zones behind
 * (New York = -300). DST-aware because it is evaluated at `date`.
 */
export const getTimeZoneOffsetMinutes = (
	timeZone: string,
	date: Date
): number => {
	const tz = sanitizeTimeZone(timeZone);
	const { year, month, day, hour, minute, second } = getZonedParts(tz, date);
	const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
	const actual = Math.floor(date.getTime() / 1000) * 1000;
	return Math.round((asUtc - actual) / 60000);
};

const abbreviationFormatterCache = new Map<string, Intl.DateTimeFormat>();

/**
 * Short zone label for display (e.g. "EST", "EDT", "GMT+1", "UTC").
 * Uses Intl's short timeZoneName so DST variants stay correct.
 */
export const getZoneAbbreviation = (
	timeZone: string,
	date: Date = new Date()
): string => {
	const tz = sanitizeTimeZone(timeZone);
	if (tz === "UTC" || tz === "Etc/UTC" || tz === "Etc/GMT") return "UTC";

	try {
		let formatter = abbreviationFormatterCache.get(tz);
		if (!formatter) {
			formatter = new Intl.DateTimeFormat("en-US", {
				timeZone: tz,
				timeZoneName: "short",
			});
			abbreviationFormatterCache.set(tz, formatter);
		}
		const part = formatter
			.formatToParts(date)
			.find((item) => item.type === "timeZoneName")?.value;
		if (part) return part;
	} catch {
		// Fall through to the GMT offset label below.
	}

	return formatOffsetLabel(getTimeZoneOffsetMinutes(tz, date));
};

const longNameFormatterCache = new Map<string, Intl.DateTimeFormat>();
const fallbackLongNameFormatterCache = new Map<string, Intl.DateTimeFormat>();

/**
 * Generic long zone name for search/UI, e.g. "Eastern Time" (not
 * "Eastern Standard Time"/"Eastern Daylight Time"). Falls back to stripping
 * the seasonal word from the long name or to the abbreviation.
 */
export const getTimeZoneLongName = (
	timeZone: string,
	date: Date = new Date()
): string => {
	const tz = sanitizeTimeZone(timeZone);
	if (tz === "UTC" || tz === "Etc/UTC" || tz === "Etc/GMT") return "UTC";

	try {
		let formatter = longNameFormatterCache.get(tz);
		if (!formatter) {
			formatter = new Intl.DateTimeFormat("en-US", {
				timeZone: tz,
				timeZoneName: "longGeneric",
			});
			longNameFormatterCache.set(tz, formatter);
		}
		const part = formatter
			.formatToParts(date)
			.find((item) => item.type === "timeZoneName")?.value;
		if (part) return part;
	} catch {
		// Fall through to the long-name formatter below.
	}

	try {
		let formatter = fallbackLongNameFormatterCache.get(tz);
		if (!formatter) {
			formatter = new Intl.DateTimeFormat("en-US", {
				timeZone: tz,
				timeZoneName: "long",
			});
			fallbackLongNameFormatterCache.set(tz, formatter);
		}
		const part = formatter
			.formatToParts(date)
			.find((item) => item.type === "timeZoneName")?.value;
		if (part) return part.replace(/\s+(Standard|Daylight)(?=\s+Time)/i, "");
	} catch {
		// Fall through to the abbreviation below.
	}

	return getZoneAbbreviation(tz, date);
};

export const formatOffsetLabel = (offsetMinutes: number): string => {
	if (offsetMinutes === 0) return "GMT+0";
	const sign = offsetMinutes > 0 ? "+" : "-";
	const abs = Math.abs(offsetMinutes);
	const hours = Math.floor(abs / 60);
	const minutes = abs % 60;
	return minutes === 0
		? `GMT${sign}${hours}`
		: `GMT${sign}${hours}:${String(minutes).padStart(2, "0")}`;
};

const formatDuration = (totalMinutes: number): string => {
	const abs = Math.abs(totalMinutes);
	const hours = Math.floor(abs / 60);
	const minutes = abs % 60;
	if (hours === 0) return `${minutes}m`;
	if (minutes === 0) return `${hours}h`;
	return `${hours}h ${minutes}m`;
};

export const getRelativeLabel = (
	timeZone: string,
	date: Date,
	viewerTimeZone: string = getViewerTimeZone()
): string => {
	const diff =
		getTimeZoneOffsetMinutes(timeZone, date) -
		getTimeZoneOffsetMinutes(viewerTimeZone, date);
	if (diff === 0) return "Same time as you";
	return `${formatDuration(diff)} ${diff > 0 ? "ahead of you" : "behind you"}`;
};

export const getCityLabel = (timeZone: string): string => {
	const tz = sanitizeTimeZone(timeZone);
	if (tz === "UTC" || tz === "Etc/UTC" || tz === "Etc/GMT") return "UTC";
	const last = tz.split("/").pop() ?? tz;
	return last.replaceAll("_", " ");
};

const pad2 = (value: number) => String(value).padStart(2, "0");

/** Full display snapshot for one IANA zone at one instant. Pure & DST-safe. */
export const getZoneInfo = (
	timeZone: string,
	date: Date,
	viewerTimeZone: string = getViewerTimeZone()
): ZoneInfo => {
	const tz = sanitizeTimeZone(timeZone);
	const viewer = sanitizeTimeZone(viewerTimeZone);
	const { year, month, day, hour, minute, second } = getZonedParts(tz, date);
	const hour12 = hour % 12 || 12;
	const ampm: "AM" | "PM" = hour < 12 ? "AM" : "PM";
	const offsetMinutes = getTimeZoneOffsetMinutes(tz, date);

	let dateFormatter = dateFormatterCache.get(tz);
	if (!dateFormatter) {
		dateFormatter = new Intl.DateTimeFormat("en-US", {
			timeZone: tz,
			weekday: "long",
			month: "long",
			day: "numeric",
			year: "numeric",
		});
		dateFormatterCache.set(tz, dateFormatter);
	}

	let shortDateFormatter = shortDateFormatterCache.get(tz);
	if (!shortDateFormatter) {
		shortDateFormatter = new Intl.DateTimeFormat("en-US", {
			timeZone: tz,
			month: "short",
			day: "numeric",
		});
		shortDateFormatterCache.set(tz, shortDateFormatter);
	}

	let weekdayFormatter = weekdayFormatterCache.get(tz);
	if (!weekdayFormatter) {
		weekdayFormatter = new Intl.DateTimeFormat("en-US", {
			timeZone: tz,
			weekday: "short",
		});
		weekdayFormatterCache.set(tz, weekdayFormatter);
	}

	return {
		timeZone: tz,
		city: getCityLabel(tz),
		time: `${pad2(hour12)}:${pad2(minute)}:${pad2(second)}`,
		ampm,
		time24h: `${pad2(hour)}:${pad2(minute)}`,
		date: dateFormatter.format(date),
		dateShort: shortDateFormatter.format(date),
		isoDate: `${year}-${pad2(month)}-${pad2(day)}`,
		weekdayShort: weekdayFormatter.format(date),
		hour24: hour,
		minute,
		offsetMinutes,
		offsetLabel: formatOffsetLabel(offsetMinutes),
		relativeToUser: getRelativeLabel(tz, date, viewer),
		isWorkingHours:
			hour >= WORKING_HOURS_START && hour < WORKING_HOURS_END,
	};
};

/**
 * List of IANA zones without any network call. Uses `Intl.supportedValuesOf`
 * when available (all modern browsers) and falls back to a curated list.
 */
export const getTimeZoneList = (): string[] => {
	const intl = Intl as typeof Intl & {
		supportedValuesOf?: (key: string) => string[];
	};
	let zones: string[] = FALLBACK_TIME_ZONES;
	if (typeof intl.supportedValuesOf === "function") {
		try {
			const supported = intl.supportedValuesOf("timeZone");
			if (Array.isArray(supported) && supported.length > 0) {
				zones = supported;
			}
		} catch {
			zones = FALLBACK_TIME_ZONES;
		}
	}
	const unique = new Set(zones);
	unique.add("UTC");
	return Array.from(unique).sort((a, b) => a.localeCompare(b));
};

/**
 * Convert a wall-clock date + time in a specific IANA zone into the exact UTC
 * instant. Handles DST offsets at the target date (including half-hour and
 * 45-minute zones) and re-checks the offset around DST transitions.
 *
 * On a nonexistent wall time (spring-forward gap) the result resolves forward
 * using the post-transition offset.
 */
export const zonedWallTimeToUtc = (
	dateStr: string,
	timeStr: string,
	timeZone: string
): Date => {
	const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
	const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
	if (!dateMatch || !timeMatch) {
		throw new Error(`Invalid date/time: "${dateStr}" "${timeStr}"`);
	}
	const year = Number(dateMatch[1]);
	const month = Number(dateMatch[2]);
	const day = Number(dateMatch[3]);
	const hour = Number(timeMatch[1]);
	const minute = Number(timeMatch[2]);
	const second = Number(timeMatch[3] ?? 0);

	const tz = sanitizeTimeZone(timeZone);
	const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
	const firstOffset = getTimeZoneOffsetMinutes(tz, new Date(wallAsUtc));
	let candidate = wallAsUtc - firstOffset * 60000;
	const secondOffset = getTimeZoneOffsetMinutes(tz, new Date(candidate));
	if (secondOffset !== firstOffset) {
		candidate = wallAsUtc - secondOffset * 60000;
	}
	return new Date(candidate);
};
