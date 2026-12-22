import { getTimeZoneOffsetMinutes, getViewerTimeZone, sanitizeTimeZone } from "./timezone";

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

const mod = (value: number, by: number) => ((value % by) + by) % by;

const buildSegments = (slots: Array<{ minute: number; active: boolean }>, step: number) => {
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

/**
 * Work out, on the viewer's local 24h clock, when each city is inside its
 * working hours (default 09:00–17:00 local) and where ALL cities overlap.
 * Offsets are sampled at local noon of the reference date so DST is respected
 * without midnight edge cases.
 */
export const getWorkingOverlap = (
	timeZones: string[],
	date: Date,
	options: WorkingOverlapOptions = {}
): WorkingOverlap => {
	const startHour = options.startHour ?? 9;
	const endHour = options.endHour ?? 17;
	const step = Math.max(5, options.stepMinutes ?? 15);
	const viewerTimeZone = sanitizeTimeZone(
		options.viewerTimeZone ?? getViewerTimeZone()
	);

	const zones = timeZones.map((tz) => sanitizeTimeZone(tz));
	const noonSample = new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		12,
		0,
		0,
		0
	);
	const viewerOffset = getTimeZoneOffsetMinutes(viewerTimeZone, noonSample);
	const zoneOffsets = zones.map((tz) =>
		getTimeZoneOffsetMinutes(tz, noonSample)
	);
	const nowMinutes = date.getHours() * 60 + date.getMinutes();

	const slots = 24 * 60;
	const activeByZone: boolean[][] = zones.map(() => []);
	const allActive: Array<{ minute: number; active: boolean }> = [];

	for (let minute = 0; minute < slots; minute += step) {
		let everyoneWorking = zones.length > 0;

		zones.forEach((_, index) => {
			// Viewer local minute → UTC → zone local minute
			const localMinute = mod(
				minute - viewerOffset + zoneOffsets[index],
				1440
			);
			const localHour = Math.floor(localMinute / 60);
			const working = localHour >= startHour && localHour < endHour;
			activeByZone[index].push(working);
			if (!working) everyoneWorking = false;
		});

		allActive.push({ minute, active: everyoneWorking });
	}

	const toSlotList = (flags: boolean[]) =>
		flags.map((active, index) => ({ minute: index * step, active }));

	const zoneAvailability: ZoneAvailability[] = zones.map((timezone, index) => {
		const localNow = mod(
			nowMinutes - viewerOffset + zoneOffsets[index],
			1440
		);
		const localHourNow = Math.floor(localNow / 60);
		return {
			timezone,
			segments: buildSegments(toSlotList(activeByZone[index]), step),
			workingNow: localHourNow >= startHour && localHourNow < endHour,
		};
	});

	return {
		viewerTimeZone,
		overlap: buildSegments(allActive, step),
		zones: zoneAvailability,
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
	intervals.reduce((total, interval) => total + (interval.end - interval.start), 0);
