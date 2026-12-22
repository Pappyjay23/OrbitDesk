import { describe, expect, it } from "vitest";
import {
	formatMinuteLabel,
	getBestOverlapGroups,
	getOverlapCoverage,
	getPairwiseOverlaps,
	getTotalMinutes,
	getWorkingOverlap,
	projectWindowToZone,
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

describe("getBestOverlapGroups", () => {
	it("returns the single all-cities window when everyone fits", () => {
		// Lagos (UTC+1) + London (UTC+0) in winter, viewed from Lagos:
		// Lagos 09:00–17:00, London 10:00–18:00 → shared 10:00–17:00 (7h).
		const groups = getBestOverlapGroups(
			["Africa/Lagos", "Europe/London"],
			winter,
			{ viewerTimeZone: "Africa/Lagos" }
		);
		expect(groups).toHaveLength(1);
		expect(groups[0].zones).toEqual(["Africa/Lagos", "Europe/London"]);
		expect(groups[0].excluded).toEqual([]);
		expect(groups[0].intervals).toEqual([{ start: 600, end: 1020 }]);
		expect(groups[0].totalMinutes).toBe(420);
	});

	it("finds the best compromise when one city cannot fit", () => {
		// Demo set viewed from Lagos: Tokyo (01:00–09:00 WAT) misses everyone,
		// while Lagos + London + New York share 15:00–17:00 WAT.
		const zones = [
			"Africa/Lagos",
			"America/New_York",
			"Europe/London",
			"Asia/Tokyo",
		];
		const groups = getBestOverlapGroups(zones, winter, {
			viewerTimeZone: "Africa/Lagos",
		});
		expect(groups.length).toBeGreaterThan(0);
		expect(groups[0].zones).toHaveLength(3);
		expect(groups[0].zones).toEqual([
			"Africa/Lagos",
			"America/New_York",
			"Europe/London",
		]);
		expect(groups[0].excluded).toEqual(["Asia/Tokyo"]);
		expect(groups[0].intervals).toEqual([{ start: 900, end: 1020 }]);
		expect(groups[0].totalMinutes).toBe(120);
	});

	it("returns an empty list when no pair shares working hours", () => {
		expect(
			getBestOverlapGroups(
				["America/Los_Angeles", "Asia/Kolkata"],
				winter,
				{ viewerTimeZone: "UTC" }
			)
		).toEqual([]);
	});
});

describe("getOverlapCoverage", () => {
	it("counts working cities per merged slot run", () => {
		const coverage = getOverlapCoverage(
			["Africa/Lagos", "Europe/London"],
			winter,
			{ viewerTimeZone: "Africa/Lagos" }
		);
		// Viewer Lagos (UTC+1): Lagos works 09:00–17:00, London works 10:00–18:00.
		// So 09:00–10:00 only Lagos works, 10:00–17:00 both, 17:00–18:00 only London.
		const withBoth = coverage.find(
			(run) => run.count === 2 && run.start === 600
		);
		expect(withBoth?.end).toBe(1020);
		expect(withBoth?.cities).toEqual(["Africa/Lagos", "Europe/London"]);
		expect(coverage.find((run) => run.count === 1)?.cities).toEqual([
			"Africa/Lagos",
		]);
		expect(coverage.find((run) => run.start === 1020)?.cities).toEqual([
			"Europe/London",
		]);
		expect(coverage.reduce((max, run) => Math.max(max, run.count), 0)).toBe(2);
	});
});

describe("getPairwiseOverlaps", () => {
	it("lists every pair sorted by shared minutes", () => {
		const pairs = getPairwiseOverlaps(
			["Africa/Lagos", "Europe/London", "Asia/Tokyo"],
			winter,
			{ viewerTimeZone: "Africa/Lagos" }
		);
		expect(pairs).toHaveLength(3);
		expect(pairs[0]).toMatchObject({
			a: "Africa/Lagos",
			b: "Europe/London",
			totalMinutes: 420,
		});
		const lagosTokyo = pairs.find(
			(pair) => pair.a === "Africa/Lagos" && pair.b === "Asia/Tokyo"
		);
		expect(lagosTokyo?.totalMinutes).toBe(0);
		expect(lagosTokyo?.intervals).toEqual([]);
		// Sorted longest-first, zero-overlap pairs at the end.
		expect(pairs[pairs.length - 1].totalMinutes).toBe(0);
	});
});

describe("projectWindowToZone", () => {
	it("projects a viewer window into another zone's local time", () => {
		// 15:00–17:00 in Lagos = 23:00–01:00 (+1 day) in Tokyo in December.
		const tokyo = projectWindowToZone(
			{ start: 900, end: 1020 },
			"Africa/Lagos",
			"Asia/Tokyo",
			winter
		);
		expect(tokyo).toEqual({ start: 1380, end: 60, crossesMidnight: true });

		const london = projectWindowToZone(
			{ start: 900, end: 1020 },
			"Africa/Lagos",
			"Europe/London",
			winter
		);
		expect(london).toEqual({ start: 840, end: 960, crossesMidnight: false });
	});
});
