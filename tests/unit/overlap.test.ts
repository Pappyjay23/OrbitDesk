import { describe, expect, it } from "vitest";
import {
	formatMinuteLabel,
	getTotalMinutes,
	getWorkingOverlap,
} from "@/utils/overlap";

// Local noon so the offset sample is stable regardless of the host timezone.
const winter = new Date(2026, 0, 15, 12, 0, 0); // Jan 15 (standard time)
const summer = new Date(2026, 6, 15, 12, 0, 0); // Jul 15 (DST)

describe("getWorkingOverlap", () => {
	it("finds the shared 09:00–17:00 window in winter (UTC viewer)", () => {
		const plan = getWorkingOverlap(
			["Europe/London", "America/New_York"],
			winter,
			{ viewerTimeZone: "UTC" }
		);
		expect(plan.viewerTimeZone).toBe("UTC");
		// London: 09:00–17:00 UTC; New York: 09:00–17:00 EST = 14:00–22:00 UTC
		expect(plan.zones[0].segments).toEqual([{ start: 540, end: 1020 }]);
		expect(plan.zones[1].segments).toEqual([{ start: 840, end: 1320 }]);
		expect(plan.overlap).toEqual([{ start: 840, end: 1020 }]);
		expect(getTotalMinutes(plan.overlap)).toBe(180);
	});

	it("automatically shifts for DST in summer", () => {
		const plan = getWorkingOverlap(
			["Europe/London", "America/New_York"],
			summer,
			{ viewerTimeZone: "UTC" }
		);
		// London: 08:00–16:00 UTC (BST); New York: 13:00–21:00 UTC (EDT)
		expect(plan.zones[0].segments).toEqual([{ start: 480, end: 960 }]);
		expect(plan.zones[1].segments).toEqual([{ start: 780, end: 1260 }]);
		expect(plan.overlap).toEqual([{ start: 780, end: 960 }]);
		expect(getTotalMinutes(plan.overlap)).toBe(180);
	});

	it("expresses windows on the viewer's local clock", () => {
		// Lagos viewer (UTC+1): London 09:00–17:00 GMT = 10:00–18:00 WAT;
		// New York 09:00–17:00 EST = 15:00–23:00 WAT; overlap 15:00–18:00 WAT.
		const plan = getWorkingOverlap(
			["Europe/London", "America/New_York"],
			winter,
			{ viewerTimeZone: "Africa/Lagos" }
		);
		expect(plan.zones[0].segments).toEqual([{ start: 600, end: 1080 }]);
		expect(plan.zones[1].segments).toEqual([{ start: 900, end: 1380 }]);
		expect(plan.overlap).toEqual([{ start: 900, end: 1080 }]);
	});

	it("returns no overlap when working days do not intersect", () => {
		// Los Angeles 09:00–17:00 PST = 17:00–01:00 UTC; Kolkata 09:00–17:00
		// IST = 03:30–11:30 UTC → no shared window.
		const plan = getWorkingOverlap(
			["America/Los_Angeles", "Asia/Kolkata"],
			winter,
			{ viewerTimeZone: "UTC" }
		);
		expect(plan.overlap).toEqual([]);
		expect(getTotalMinutes(plan.overlap)).toBe(0);
	});

	it("handles half-hour zones and a single zone", () => {
		const india = getWorkingOverlap(["Asia/Kolkata"], winter, {
			viewerTimeZone: "Asia/Kolkata",
		});
		expect(india.zones[0].segments).toEqual([{ start: 540, end: 1020 }]);
		expect(india.overlap).toEqual([{ start: 540, end: 1020 }]);

		const utcIndia = getWorkingOverlap(["Asia/Kolkata"], winter, {
			viewerTimeZone: "UTC",
		});
		// 09:00–17:00 IST = 03:30–11:30 UTC → slots on a 15-minute grid
		expect(utcIndia.overlap).toEqual([{ start: 210, end: 690 }]);
	});

	it("reports whether each zone is inside working hours right now", () => {
		const date = new Date(2026, 0, 15, 15, 0, 0); // 15:00 UTC = 10:00 New York
		const plan = getWorkingOverlap(["UTC", "America/New_York"], date, {
			viewerTimeZone: "UTC",
		});
		expect(plan.zones[0].workingNow).toBe(true);
		expect(plan.zones[1].workingNow).toBe(true);
	});

	it("supports custom working-hour ranges", () => {
		const plan = getWorkingOverlap(["UTC"], winter, {
			viewerTimeZone: "UTC",
			startHour: 8,
			endHour: 12,
		});
		expect(plan.overlap).toEqual([{ start: 480, end: 720 }]);
	});
});

describe("formatMinuteLabel / getTotalMinutes", () => {
	it("formats minutes as 24h labels including 24:00", () => {
		expect(formatMinuteLabel(0)).toBe("00:00");
		expect(formatMinuteLabel(540)).toBe("09:00");
		expect(formatMinuteLabel(1020)).toBe("17:00");
		expect(formatMinuteLabel(1440)).toBe("24:00");
		expect(formatMinuteLabel(-20)).toBe("00:00");
		expect(formatMinuteLabel(9999)).toBe("24:00");
	});

	it("sums interval durations", () => {
		expect(
			getTotalMinutes([
				{ start: 600, end: 720 },
				{ start: 900, end: 960 },
			])
		).toBe(180);
	});
});
