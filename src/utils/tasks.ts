import type { Task } from "@/context/TaskManagerContext";
import {
	formatReadableDate,
	formatReadableTime,
	parseReadableDateToInput,
	parseReadableTimeToInput,
} from "./index";
import {
	getViewerTimeZone,
	getZoneAbbreviation,
	getZoneInfo,
	sanitizeTimeZone,
	zonedWallTimeToUtc,
} from "./timezone";

export type TaskDeadlineFields = Pick<Task, "date" | "time"> &
	Partial<Pick<Task, "dueAt" | "dueTimezone">>;

export type ResolvedTaskDeadline = {
	/** ISO-8601 UTC instant, or null when the task has no valid deadline */
	dueAt: string | null;
	/** IANA zone the wall-clock date/time belongs to */
	dueTimezone: string;
	/** Wall-clock date (YYYY-MM-DD) in `dueTimezone` */
	wallDate: string;
	/** Wall-clock time (HH:mm) in `dueTimezone` */
	wallTime: string;
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME_RE = /^\d{2}:\d{2}/;

const toIsoDate = (dateStr: string): string => {
	const converted = parseReadableDateToInput(dateStr);
	if (converted) return converted;
	const trimmed = dateStr.trim();
	return ISO_DATE_RE.test(trimmed) ? trimmed : "";
};

const toIsoTime = (timeStr: string): string => {
	const converted = parseReadableTimeToInput(timeStr);
	if (converted) return converted;
	const trimmed = timeStr.trim();
	return ISO_TIME_RE.test(trimmed) ? trimmed.slice(0, 5) : "";
};

/**
 * Resolve the canonical UTC deadline instant and IANA zone for a task.
 *
 * - New tasks carry `dueAt` (UTC ISO) + `dueTimezone`.
 * - Legacy tasks (no `dueAt`) are resolved from their readable date/time
 *   strings interpreted in `dueTimezone`, falling back to the viewer's zone.
 */
export const resolveTaskDeadline = (
	task: TaskDeadlineFields
): ResolvedTaskDeadline => {
	const dueTimezone = task.dueTimezone
		? sanitizeTimeZone(task.dueTimezone)
		: getViewerTimeZone();

	let dueAt = task.dueAt ?? null;
	const wallDateInput = toIsoDate(task.date);
	const wallTimeInput = toIsoTime(task.time);

	if (!dueAt && wallDateInput && wallTimeInput) {
		try {
			dueAt = zonedWallTimeToUtc(
				wallDateInput,
				wallTimeInput,
				dueTimezone
			).toISOString();
		} catch {
			dueAt = null;
		}
	}

	if (dueAt && !Number.isNaN(new Date(dueAt).getTime())) {
		const info = getZoneInfo(dueTimezone, new Date(dueAt));
		return {
			dueAt: new Date(dueAt).toISOString(),
			dueTimezone,
			wallDate: info.isoDate,
			wallTime: info.time24h,
		};
	}

	return { dueAt: null, dueTimezone, wallDate: wallDateInput, wallTime: wallTimeInput };
};

/** Readable display strings for a deadline instant, shown in the task's zone. */
export const formatTaskDeadline = (
	dueAt: string,
	dueTimezone?: string | null
) => {
	const timezone = dueTimezone ? sanitizeTimeZone(dueTimezone) : getViewerTimeZone();
	const info = getZoneInfo(timezone, new Date(dueAt));
	return {
		timezone,
		date: formatReadableDate(info.isoDate),
		time: formatReadableTime(info.time24h),
		localDate: info.isoDate,
		localTime24h: info.time24h,
		offsetLabel: info.offsetLabel,
		isWorkingHours: info.isWorkingHours,
	};
};

/** Best-effort UTC epoch milliseconds for any task row (incl. legacy rows). */
export const getTaskDeadlineTime = (task: TaskDeadlineFields): number | null => {
	const { dueAt } = resolveTaskDeadline(task);
	if (!dueAt) return null;
	const ms = new Date(dueAt).getTime();
	return Number.isNaN(ms) ? null : ms;
};

export const sortTasksForDisplay = (tasks: Task[]): Task[] =>
	[...tasks].sort((a, b) => {
		const aTime = a.dueAt ? Date.parse(a.dueAt) : NaN;
		const bTime = b.dueAt ? Date.parse(b.dueAt) : NaN;
		const aValid = Number.isFinite(aTime);
		const bValid = Number.isFinite(bTime);

		if (!aValid && !bValid) return a.id.localeCompare(b.id);
		if (!aValid) return 1; // deadlines missing/invalid last, like SQL NULLS LAST
		if (!bValid) return -1;
		if (bTime !== aTime) return bTime - aTime; // match server: due_at DESC
		return a.id.localeCompare(b.id);
	});

export type ViewerTaskDeadline = {
	hasDeadline: boolean;
	dueAt: string | null;
	viewerTimeZone: string;
	viewerZoneAbbreviation: string;
	/** Readable date/time in the viewer's current zone */
	date: string;
	time: string;
	/** Viewer-local calendar day (YYYY-MM-DD), used for Today/Upcoming/Overdue */
	isoDate: string;
	time24h: string;
	offsetLabel: string;
	/** Zone the task's deadline was originally set in */
	originalTimeZone: string;
	originalZoneAbbreviation: string;
	originalDate: string;
	originalTime: string;
	/** True when the original zone differs from the viewer's zone */
	shifted: boolean;
};

/**
 * Present a task deadline in the client's local timezone while retaining the
 * original zone's wall clock so the UI can show both when they differ.
 */
export const formatTaskDeadlineForViewer = (
	task: TaskDeadlineFields,
	viewerTimeZone: string = getViewerTimeZone()
): ViewerTaskDeadline => {
	const resolved = resolveTaskDeadline(task);
	const viewerTz = sanitizeTimeZone(viewerTimeZone);

	if (!resolved.dueAt) {
		return {
			hasDeadline: false,
			dueAt: null,
			viewerTimeZone: viewerTz,
			viewerZoneAbbreviation: getZoneAbbreviation(viewerTz),
			date: task.date,
			time: task.time,
			isoDate: resolved.wallDate,
			time24h: resolved.wallTime,
			offsetLabel: "",
			originalTimeZone: resolved.dueTimezone,
			originalZoneAbbreviation: getZoneAbbreviation(resolved.dueTimezone),
			originalDate: task.date,
			originalTime: task.time,
			shifted: false,
		};
	}

	const instant = new Date(resolved.dueAt);
	const viewerInfo = getZoneInfo(viewerTz, instant);
	return {
		hasDeadline: true,
		dueAt: resolved.dueAt,
		viewerTimeZone: viewerTz,
		viewerZoneAbbreviation: getZoneAbbreviation(viewerTz, instant),
		date: formatReadableDate(viewerInfo.isoDate),
		time: formatReadableTime(viewerInfo.time24h),
		isoDate: viewerInfo.isoDate,
		time24h: viewerInfo.time24h,
		offsetLabel: viewerInfo.offsetLabel,
		originalTimeZone: resolved.dueTimezone,
		originalZoneAbbreviation: getZoneAbbreviation(
			resolved.dueTimezone,
			instant
		),
		originalDate: formatReadableDate(resolved.wallDate),
		originalTime: formatReadableTime(resolved.wallTime),
		shifted: viewerTz !== resolved.dueTimezone,
	};
};

export type WallTimeConversion = {
	/** The preserved UTC instant */
	dueAt: string;
	/** Wall-clock date in the target zone (YYYY-MM-DD) */
	date: string;
	/** Wall-clock time in the target zone (HH:mm) */
	time: string;
};

/**
 * Re-express a wall-clock date/time in another zone while preserving the
 * exact instant. Used when editing a task's timezone.
 */
export const convertWallTimeToZone = (
	dateStr: string,
	timeStr: string,
	fromTimeZone: string,
	toTimeZone: string
): WallTimeConversion => {
	const instant = zonedWallTimeToUtc(dateStr, timeStr, fromTimeZone);
	const targetZone = sanitizeTimeZone(toTimeZone);
	const info = getZoneInfo(targetZone, instant, targetZone);
	return {
		dueAt: instant.toISOString(),
		date: info.isoDate,
		time: info.time24h,
	};
};

/** Today's calendar day (YYYY-MM-DD) in the viewer's zone. */
export const getViewerDayKey = (
	date: Date = new Date(),
	viewerTimeZone: string = getViewerTimeZone()
): string => getZoneInfo(sanitizeTimeZone(viewerTimeZone), date).isoDate;

/** A task's calendar day (YYYY-MM-DD) as seen by the viewer's zone. */
export const getTaskDayKey = (
	task: TaskDeadlineFields,
	viewerTimeZone: string = getViewerTimeZone()
): string => {
	const resolved = resolveTaskDeadline(task);
	if (resolved.dueAt) {
		return getZoneInfo(
			sanitizeTimeZone(viewerTimeZone),
			new Date(resolved.dueAt)
		).isoDate;
	}
	return resolved.wallDate;
};
