import { describe, expect, it } from "vitest";
import {
	formatTaskDeadline,
	getTaskDeadlineTime,
	resolveTaskDeadline,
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
