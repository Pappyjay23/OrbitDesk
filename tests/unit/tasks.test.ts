import { describe, expect, it } from "vitest";
import {
	convertWallTimeToZone,
	formatTaskDeadline,
	formatTaskDeadlineForViewer,
	getTaskDayKey,
	getTaskDeadlineTime,
	getViewerDayKey,
	resolveTaskDeadline,
	sortTasksForDisplay,
} from "@/utils/tasks";

describe("resolveTaskDeadline", () => {
	it("uses the canonical dueAt + dueTimezone when present", () => {
		const resolved = resolveTaskDeadline({
			date: "21st December 2026",
			time: "9:00 AM",
			dueAt: "2026-12-21T08:00:00.000Z",
			dueTimezone: "Africa/Lagos",
		});
		expect(resolved.dueAt).toBe("2026-12-21T08:00:00.000Z");
		expect(resolved.dueTimezone).toBe("Africa/Lagos");
		expect(resolved.wallDate).toBe("2026-12-21");
		expect(resolved.wallTime).toBe("09:00");
	});

	it("derives a UTC instant from readable date/time in the task's zone", () => {
		const lagos = resolveTaskDeadline({
			date: "21st December 2026",
			time: "9:00 AM",
			dueTimezone: "Africa/Lagos",
		});
		expect(lagos.dueAt).toBe("2026-12-21T08:00:00.000Z");

		const newYorkSummer = resolveTaskDeadline({
			date: "15th July 2026",
			time: "9:00 AM",
			dueTimezone: "America/New_York",
		});
		expect(newYorkSummer.dueAt).toBe("2026-07-15T13:00:00.000Z");

		const kolkata = resolveTaskDeadline({
			date: "21st December 2026",
			time: "9:00 AM",
			dueTimezone: "Asia/Kolkata",
		});
		expect(kolkata.dueAt).toBe("2026-12-21T03:30:00.000Z");
	});

	it("recomputes the wall clock in the task's zone when dueAt disagrees", () => {
		// E.g. a task set for 09:00 Lagos viewed while its display fields are stale
		const resolved = resolveTaskDeadline({
			date: "1st January 2026",
			time: "12:00 PM",
			dueAt: "2026-12-21T08:00:00.000Z",
			dueTimezone: "Africa/Lagos",
		});
		expect(resolved.wallDate).toBe("2026-12-21");
		expect(resolved.wallTime).toBe("09:00");
	});

	it("supports DB-shaped legacy rows (YYYY-MM-DD + HH:mm:ss)", () => {
		const resolved = resolveTaskDeadline({
			date: "2026-12-21",
			time: "09:30:00",
			dueTimezone: "UTC",
		});
		expect(resolved.dueAt).toBe("2026-12-21T09:30:00.000Z");
		expect(resolved.wallTime).toBe("09:30");
	});

	it("returns null dueAt for rows without a usable deadline", () => {
		const resolved = resolveTaskDeadline({
			date: "not a date",
			time: "",
			dueTimezone: "UTC",
		});
		expect(resolved.dueAt).toBeNull();
		expect(getTaskDeadlineTime({ date: "", time: "", dueTimezone: "UTC" })).toBeNull();
	});
});

describe("formatTaskDeadline", () => {
	it("renders the wall clock in the task's own zone, not the server's", () => {
		const lagos = formatTaskDeadline(
			"2026-12-21T08:00:00.000Z",
			"Africa/Lagos"
		);
		expect(lagos.date).toBe("21st December 2026");
		expect(lagos.time).toBe("9:00 AM");
		expect(lagos.offsetLabel).toBe("GMT+1");
		expect(lagos.isWorkingHours).toBe(true);

		const newYork = formatTaskDeadline(
			"2026-12-21T08:00:00.000Z",
			"America/New_York"
		);
		expect(newYork.time).toBe("3:00 AM");
		expect(newYork.offsetLabel).toBe("GMT-5");
		expect(newYork.isWorkingHours).toBe(false);
	});

	it("keeps the calendar date when the zone crosses midnight", () => {
		// 23:30 UTC on Dec 21 is 08:30 on Dec 22 in Tokyo (UTC+9)
		const tokyo = formatTaskDeadline(
			"2026-12-21T23:30:00.000Z",
			"Asia/Tokyo"
		);
		expect(tokyo.date).toBe("22nd December 2026");
		expect(tokyo.time).toBe("8:30 AM");
	});
});

describe("getTaskDeadlineTime — reminders compare true UTC instants", () => {
	it("is stable across viewer timezones because it uses the stored instant", () => {
		const task = {
			date: "21st December 2026",
			time: "9:00 AM",
			dueAt: "2026-12-21T08:00:00.000Z",
			dueTimezone: "Africa/Lagos",
		};
		const expected = Date.parse("2026-12-21T08:00:00.000Z");
		expect(getTaskDeadlineTime(task)).toBe(expected);
	});

	it("falls back to the task zone for legacy rows without dueAt", () => {
		const expected = Date.parse("2026-12-21T08:00:00.000Z");
		expect(
			getTaskDeadlineTime({
				date: "21st December 2026",
				time: "9:00 AM",
				dueTimezone: "Africa/Lagos",
			})
		).toBe(expected);
	});
});

describe("sortTasksForDisplay", () => {
	const base = {
		title: "Task",
		date: "22nd December 2026",
		time: "9:00 AM",
		dueTimezone: "UTC",
		priority: "Medium" as const,
		category: "Work" as const,
		isCompleted: false,
		hasReminder: false,
	};

	it("orders by dueAt descending, puts missing deadlines last and tie-breaks by id", () => {
		const sorted = sortTasksForDisplay([
			{ ...base, id: "no-date" },
			{ ...base, id: "b", dueAt: "2026-12-22T10:00:00.000Z" },
			{ ...base, id: "a", dueAt: "2026-12-22T10:00:00.000Z" },
			{ ...base, id: "later", dueAt: "2026-12-25T10:00:00.000Z" },
			{ ...base, id: "earlier", dueAt: "2026-12-21T10:00:00.000Z" },
		]);
		expect(sorted.map((task) => task.id)).toEqual([
			"later",
			"a",
			"b",
			"earlier",
			"no-date",
		]);
	});
});

describe("client-local task times", () => {
	it("formats a deadline in the viewer's zone and keeps the original zone", () => {
		const task = {
			date: "21st December 2026",
			time: "9:00 AM",
			dueAt: "2026-12-21T08:00:00.000Z",
			dueTimezone: "Africa/Lagos",
		};
		const newYork = formatTaskDeadlineForViewer(task, "America/New_York");
		expect(newYork.hasDeadline).toBe(true);
		expect(newYork.date).toBe("21st December 2026");
		expect(newYork.time).toBe("3:00 AM");
		expect(newYork.isoDate).toBe("2026-12-21");
		expect(newYork.shifted).toBe(true);
		expect(newYork.originalTimeZone).toBe("Africa/Lagos");
		expect(newYork.originalZoneAbbreviation).toBe("GMT+1");
		expect(newYork.originalDate).toBe("21st December 2026");
		expect(newYork.originalTime).toBe("9:00 AM");

		const lagos = formatTaskDeadlineForViewer(task, "Africa/Lagos");
		expect(lagos.shifted).toBe(false);
		expect(lagos.time).toBe("9:00 AM");
		expect(lagos.viewerZoneAbbreviation).toBe("GMT+1");

		const estTask = formatTaskDeadlineForViewer(
			{
				...task,
				dueAt: "2026-12-22T19:00:00.000Z",
				dueTimezone: "America/New_York",
			},
			"Africa/Lagos"
		);
		expect(estTask.originalTime).toBe("2:00 PM");
		expect(estTask.originalZoneAbbreviation).toBe("EST");
		expect(estTask.time).toBe("8:00 PM");
	});

	it("shifts the visible date across midnight for far-east viewers", () => {
		const task = {
			date: "21st December 2026",
			time: "11:30 PM",
			dueAt: "2026-12-21T23:30:00.000Z",
			dueTimezone: "Europe/London",
		};
		const tokyo = formatTaskDeadlineForViewer(task, "Asia/Tokyo");
		expect(tokyo.date).toBe("22nd December 2026");
		expect(tokyo.time).toBe("8:30 AM");
		expect(tokyo.isoDate).toBe("2026-12-22");
		expect(tokyo.originalDate).toBe("21st December 2026");
		expect(tokyo.shifted).toBe(true);
	});

	it("resolves day keys in the viewer's zone for Today/Upcoming/Overdue", () => {
		const task = {
			date: "21st December 2026",
			time: "11:30 PM",
			dueAt: "2026-12-21T23:30:00.000Z",
			dueTimezone: "Europe/London",
		};
		expect(getTaskDayKey(task, "Asia/Tokyo")).toBe("2026-12-22");
		expect(getTaskDayKey(task, "Europe/London")).toBe("2026-12-21");

		const instant = new Date("2026-12-21T23:30:00.000Z");
		expect(getViewerDayKey(instant, "Asia/Tokyo")).toBe("2026-12-22");
		expect(getViewerDayKey(instant, "America/New_York")).toBe("2026-12-21");
	});

	it("converts a wall time between zones while preserving the instant", () => {
		// 2:00 PM EST = 19:00 UTC = 8:00 PM Lagos (winter).
		const toUtc = convertWallTimeToZone(
			"2026-12-22",
			"14:00",
			"America/New_York",
			"UTC"
		);
		expect(toUtc).toEqual({
			dueAt: "2026-12-22T19:00:00.000Z",
			date: "2026-12-22",
			time: "19:00",
		});

		// 9:00 PM EST crosses midnight when expressed in UTC.
		const crossing = convertWallTimeToZone(
			"2026-12-22",
			"21:00",
			"America/New_York",
			"UTC"
		);
		expect(crossing.date).toBe("2026-12-23");
		expect(crossing.time).toBe("02:00");
		expect(crossing.dueAt).toBe("2026-12-23T02:00:00.000Z");

		// DST-aware: 2:00 PM EDT = 18:00 UTC in July.
		const summer = convertWallTimeToZone(
			"2026-07-15",
			"14:00",
			"America/New_York",
			"UTC"
		);
		expect(summer.time).toBe("18:00");
	});

	it("falls back safely for a task without a valid deadline", () => {
		const result = formatTaskDeadlineForViewer(
			{ date: "not a date", time: "", dueTimezone: "UTC" },
			"Asia/Tokyo"
		);
		expect(result.hasDeadline).toBe(false);
		expect(result.shifted).toBe(false);
		expect(result.date).toBe("not a date");
	});
});
