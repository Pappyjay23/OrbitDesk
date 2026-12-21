import type { Task } from "@/context/TaskManagerContext";
import {
	formatReadableDate,
	formatReadableTime,
	parseReadableDateToInput,
	parseReadableTimeToInput,
} from "./index";
import {
	getViewerTimeZone,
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
