import {
	getTimeZoneOffsetMinutes,
	getViewerTimeZone,
	sanitizeTimeZone,
} from "./timezone";

export type Interval = {
	/** Minutes from the viewer's local midnight (0–1440) */
	start: number;
	end: number;
};

export type ZoneAvailability = {
	timezone: string;
	/** Working-hour blocks expressed on the viewer's local day */
	segments: Interval[];
	/** Whether the zone is inside working hours right now */
	workingNow: boolean;
};

export type WorkingOverlap = {
	viewerTimeZone: string;
	/** Minutes of the viewer's day where every zone is inside working hours */
	overlap: Interval[];
	zones: ZoneAvailability[];
};

export type WorkingOverlapOptions = {
	startHour?: number;
	endHour?: number;
	stepMinutes?: number;
	viewerTimeZone?: string;
};

export type OverlapGroup = {
	/** Zones that are all inside working hours for every interval */
	zones: string[];
	/** Zones left out of this window */
	excluded: string[];
	intervals: Interval[];
	totalMinutes: number;
};

export type CoverageRun = {
	start: number;
	end: number;
	count: number;
	cities: string[];
};

export type PairwiseOverlap = {
	a: string;
	b: string;
	intervals: Interval[];
	totalMinutes: number;
};

export type ProjectedWindow = {
	/** Local minutes from midnight in the target zone */
	start: number;
	end: number;
	crossesMidnight: boolean;
};

const mod = (value: number, by: number) => ((value % by) + by) % by;

const buildSegments = (
	slots: Array<{ minute: number; active: boolean }>,
	step: number
) => {
	const segments: Interval[] = [];
	let start: number | null = null;

	for (const slot of slots) {
		if (slot.active && start === null) {
			start = slot.minute;
		} else if (!slot.active && start !== null) {
			segments.push({ start, end: slot.minute });
			start = null;
		}
	}
	if (start !== null) {
		segments.push({ start, end: slots[slots.length - 1].minute + step });
	}
	return segments;
};

const intervalsFromFlags = (flags: boolean[], step: number): Interval[] =>
	buildSegments(
		flags.map((active, index) => ({ minute: index * step, active })),
		step
	);

type Prepared = {
	startHour: number;
	endHour: number;
	step: number;
	viewerTimeZone: string;
	zones: string[];
	sampleDate: Date;
	viewerOffset: number;
	zoneOffsets: number[];
	slotCount: number;
	working: boolean[][];
};

/** Shared setup: offsets are sampled at local noon to avoid DST edge cases. */
const prepare = (
	timeZones: string[],
	date: Date,
	options: WorkingOverlapOptions
): Prepared => {
	const startHour = options.startHour ?? 9;
	const endHour = options.endHour ?? 17;
	const step = Math.max(5, options.stepMinutes ?? 15);
	const viewerTimeZone = sanitizeTimeZone(
		options.viewerTimeZone ?? getViewerTimeZone()
	);
	const zones = timeZones.map((tz) => sanitizeTimeZone(tz));
	const sampleDate = new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		12,
		0,
		0,
		0
	);
	const viewerOffset = getTimeZoneOffsetMinutes(viewerTimeZone, sampleDate);
	const zoneOffsets = zones.map((tz) =>
		getTimeZoneOffsetMinutes(tz, sampleDate)
	);
	const slotCount = Math.ceil(1440 / step);

	const working = zones.map((_, zoneIndex) => {
		const flags: boolean[] = [];
		for (let index = 0; index < slotCount; index += 1) {
			const minute = index * step;
			const localMinute = mod(
				minute - viewerOffset + zoneOffsets[zoneIndex],
				1440
			);
			const localHour = Math.floor(localMinute / 60);
			flags.push(localHour >= startHour && localHour < endHour);
		}
		return flags;
	});

	return {
		startHour,
		endHour,
		step,
		viewerTimeZone,
		zones,
		sampleDate,
		viewerOffset,
		zoneOffsets,
		slotCount,
		working,
	};
};

/**
 * Work out, on the viewer's local 24h clock, when each city is inside its
 * working hours (default 09:00–17:00 local) and where ALL cities overlap.
 */
export const getWorkingOverlap = (
	timeZones: string[],
	date: Date,
	options: WorkingOverlapOptions = {}
): WorkingOverlap => {
	const prep = prepare(timeZones, date, options);
	const nowMinutes = date.getHours() * 60 + date.getMinutes();

	const zones: ZoneAvailability[] = prep.zones.map((timezone, index) => {
		const localNow = mod(
			nowMinutes - prep.viewerOffset + prep.zoneOffsets[index],
			1440
		);
		const localHourNow = Math.floor(localNow / 60);
		return {
			timezone,
			segments: intervalsFromFlags(prep.working[index], prep.step),
			workingNow:
				localHourNow >= prep.startHour && localHourNow < prep.endHour,
		};
	});

	const allFlags = Array.from(
		{ length: prep.slotCount },
		(_, slot) =>
			prep.zones.length > 0 &&
			prep.zones.every((_, zoneIndex) => prep.working[zoneIndex][slot])
	);

	return {
		viewerTimeZone: prep.viewerTimeZone,
		overlap: intervalsFromFlags(allFlags, prep.step),
		zones,
	};
};

/** Per-slot working zone sets for the overlap coverage strip (merged runs). */
export const getOverlapCoverage = (
	timeZones: string[],
	date: Date,
	options: WorkingOverlapOptions = {}
): CoverageRun[] => {
	const prep = prepare(timeZones, date, options);
	const runs: CoverageRun[] = [];
	let current: CoverageRun | null = null;

	for (let slot = 0; slot < prep.slotCount; slot += 1) {
		const cities = prep.zones.filter(
			(_, zoneIndex) => prep.working[zoneIndex][slot]
		);
		if (
			current &&
			current.cities.length === cities.length &&
			current.cities.every((city, i) => city === cities[i])
		) {
			current.end += prep.step;
		} else {
			current = {
				start: slot * prep.step,
				end: (slot + 1) * prep.step,
				count: cities.length,
				cities,
			};
			runs.push(current);
		}
	}

	return runs;
};

/**
 * Rank the best compromise windows when not every city can fit: highest
 * number of cities first, then longest overlap. Brute-force for ≤ 8 cities,
 * greedy beyond that. Windows are deduplicated and expanded to include every
 * city that is available for the whole window.
 */
export const getBestOverlapGroups = (
	timeZones: string[],
	date: Date,
	options: WorkingOverlapOptions & { limit?: number } = {}
): OverlapGroup[] => {
	const limit = options.limit ?? 3;
	const prep = prepare(timeZones, date, options);
	const total = prep.zones.length;
	if (total === 0) return [];
	const minSize = total === 1 ? 1 : 2;

	const makeGroup = (indices: number[]): OverlapGroup | null => {
		const flags = Array.from({ length: prep.slotCount }, (_, slot) =>
			indices.every((zoneIndex) => prep.working[zoneIndex][slot])
		);
		const intervals = intervalsFromFlags(flags, prep.step);
		if (intervals.length === 0) return null;
		return {
			zones: indices.map((index) => prep.zones[index]),
			excluded: prep.zones.filter((_, index) => !indices.includes(index)),
			intervals,
			totalMinutes: getTotalMinutes(intervals),
		};
	};

	const candidates: OverlapGroup[] = [];

	if (total <= 8) {
		for (let mask = 1; mask < 1 << total; mask += 1) {
			const indices: number[] = [];
			for (let bit = 0; bit < total; bit += 1) {
				if (mask & (1 << bit)) indices.push(bit);
			}
			if (indices.length < minSize) continue;
			const group = makeGroup(indices);
			if (group) candidates.push(group);
		}
	} else {
		let indices = prep.zones.map((_, index) => index);
		while (indices.length >= minSize) {
			const group = makeGroup(indices);
			if (group) {
				candidates.push(group);
				break;
			}
			let bestDrop = 0;
			let bestMinutes = -1;
			indices.forEach((_, position) => {
				const trial = indices.filter((_, i) => i !== position);
				const trialGroup = makeGroup(trial);
				if (trialGroup && trialGroup.totalMinutes > bestMinutes) {
					bestMinutes = trialGroup.totalMinutes;
					bestDrop = position;
				}
			});
			indices = indices.filter((_, i) => i !== bestDrop);
		}
	}

	candidates.sort(
		(a, b) =>
			b.zones.length - a.zones.length || b.totalMinutes - a.totalMinutes
	);

	const chosen: OverlapGroup[] = [];
	const seenWindows = new Set<string>();
	const windowSignature = (intervals: Interval[]) =>
		intervals.map((interval) => `${interval.start}-${interval.end}`).join(",");

	for (const candidate of candidates) {
		const signature = windowSignature(candidate.intervals);
		if (seenWindows.has(signature)) continue;

		// Expand to the maximal set of cities available for the whole window.
		const slots = candidate.intervals.flatMap((interval) => {
			const list: number[] = [];
			for (let minute = interval.start; minute < interval.end; minute += prep.step) {
				list.push(minute / prep.step);
			}
			return list;
		});
		const maximalIndices = prep.zones
			.map((_, zoneIndex) => zoneIndex)
			.filter((zoneIndex) => slots.every((slot) => prep.working[zoneIndex][slot]));
		const expanded =
			maximalIndices.length >= candidate.zones.length
				? makeGroup(maximalIndices) ?? candidate
				: candidate;

		seenWindows.add(signature);
		seenWindows.add(windowSignature(expanded.intervals));
		chosen.push(expanded);
		if (chosen.length >= limit) break;
	}

	return chosen;
};

/** Every pair of zones with their shared working intervals, longest first. */
export const getPairwiseOverlaps = (
	timeZones: string[],
	date: Date,
	options: WorkingOverlapOptions = {}
): PairwiseOverlap[] => {
	const prep = prepare(timeZones, date, options);
	const pairs: PairwiseOverlap[] = [];

	for (let a = 0; a < prep.zones.length; a += 1) {
		for (let b = a + 1; b < prep.zones.length; b += 1) {
			const flags = prep.working[a].map(
				(working, slot) => working && prep.working[b][slot]
			);
			const intervals = intervalsFromFlags(flags, prep.step);
			pairs.push({
				a: prep.zones[a],
				b: prep.zones[b],
				intervals,
				totalMinutes: getTotalMinutes(intervals),
			});
		}
	}

	return pairs.sort((x, y) => y.totalMinutes - x.totalMinutes);
};

/** Project a viewer-clock window into another zone's local wall-clock time. */
export const projectWindowToZone = (
	window: Interval,
	viewerTimeZone: string,
	zoneTimeZone: string,
	date: Date
): ProjectedWindow => {
	const viewer = sanitizeTimeZone(viewerTimeZone);
	const zone = sanitizeTimeZone(zoneTimeZone);
	const sampleDate = new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		12,
		0,
		0,
		0
	);
	const viewerOffset = getTimeZoneOffsetMinutes(viewer, sampleDate);
	const zoneOffset = getTimeZoneOffsetMinutes(zone, sampleDate);
	const duration = Math.max(0, window.end - window.start);
	const start = mod(window.start - viewerOffset + zoneOffset, 1440);
	const rawEnd = start + duration;
	return {
		start,
		end: rawEnd % 1440,
		crossesMidnight: rawEnd >= 1440,
	};
};

/** "HH:MM" 24-hour label for minutes from midnight (1440 → "24:00"). */
export const formatMinuteLabel = (minute: number): string => {
	const clamped = Math.min(1440, Math.max(0, Math.round(minute)));
	const hours = Math.floor(clamped / 60);
	const minutes = clamped % 60;
	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

export const getTotalMinutes = (intervals: Interval[]): number =>
	intervals.reduce(
		(total, interval) => total + (interval.end - interval.start),
		0
	);
