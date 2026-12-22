import { describe, expect, it } from "vitest";
import {
	formatOffsetLabel,
	getCityLabel,
	getRelativeLabel,
	getTimeZoneList,
	getTimeZoneOffsetMinutes,
	getZoneAbbreviation,
	getZoneInfo,
	sanitizeTimeZone,
	zonedWallTimeToUtc,
} from "@/utils/timezone";

describe("getZoneInfo — regression: no double conversion", () => {
	// 11:00 UTC = 12:00 Lagos, 11:00 London, 06:00 New York (winter)
	const instant = new Date("2026-12-21T11:00:00.000Z");

	it("shows the correct wall time in every zone at the same instant", () => {
		const lagos = getZoneInfo("Africa/Lagos", instant, "Africa/Lagos");
		const london = getZoneInfo("Europe/London", instant, "Africa/Lagos");
		const newYork = getZoneInfo("America/New_York", instant, "Africa/Lagos");

		expect(`${lagos.time} ${lagos.ampm}`).toBe("12:00:00 PM");
		expect(`${london.time} ${london.ampm}`).toBe("11:00:00 AM");
		expect(`${newYork.time} ${newYork.ampm}`).toBe("06:00:00 AM");
	});

	it("does not shift by the viewer's UTC offset (the old bug)", () => {
		// Old code: new Date(toLocaleString({ timeZone: tz })) parsed in the
		// viewer's zone, then formatted in tz again. With a Lagos browser and a
		// 15:45 London wall time, it displayed 14:45 for London (1h early).
		const viewer = "Africa/Lagos";
		expect(getZoneInfo("Europe/London", instant, viewer).time24h).toBe("11:00");
		expect(getZoneInfo("America/New_York", instant, viewer).time24h).toBe("06:00");
		expect(getZoneInfo("Africa/Lagos", instant, viewer).time24h).toBe("12:00");
	});

	it("returns the correct calendar date and weekday", () => {
		const info = getZoneInfo("Africa/Lagos", instant);
		expect(info.date).toBe("Monday, December 21, 2026");
		expect(info.weekdayShort).toBe("Mon");
		expect(info.dateShort).toBe("Dec 21");
		expect(info.isoDate).toBe("2026-12-21");
	});

	it("returns local hour 0–23 and handles midnight as 12:00 AM (never hour 24)", () => {
		// 11:00 UTC → Pago Pago (UTC-11) is midnight at the start of Dec 21
		const info = getZoneInfo("Pacific/Pago_Pago", instant, "UTC");
		expect(info.hour24).toBe(0);
		expect(info.time).toBe("12:00:00");
		expect(info.ampm).toBe("AM");
		expect(info.date).toBe("Monday, December 21, 2026");
		// 11:00 UTC → Kiritimati (UTC+14) is 01:00 on Dec 22
		const kiritimati = getZoneInfo("Pacific/Kiritimati", instant, "UTC");
		expect(kiritimati.hour24).toBe(1);
		expect(kiritimati.date).toBe("Tuesday, December 22, 2026");
		expect(kiritimati.dateShort).toBe("Dec 22");
	});
});

describe("offsets", () => {
	const winter = new Date("2026-01-15T12:00:00.000Z");
	const summer = new Date("2026-07-15T12:00:00.000Z");

	it("computes standard and DST offsets in minutes", () => {
		expect(getTimeZoneOffsetMinutes("UTC", winter)).toBe(0);
		expect(getTimeZoneOffsetMinutes("Africa/Lagos", winter)).toBe(60);
		expect(getTimeZoneOffsetMinutes("America/New_York", winter)).toBe(-300);
		expect(getTimeZoneOffsetMinutes("America/New_York", summer)).toBe(-240);
		expect(getTimeZoneOffsetMinutes("Europe/London", winter)).toBe(0);
		expect(getTimeZoneOffsetMinutes("Europe/London", summer)).toBe(60);
	});

	it("formats offset labels", () => {
		expect(formatOffsetLabel(0)).toBe("GMT+0");
		expect(formatOffsetLabel(60)).toBe("GMT+1");
		expect(formatOffsetLabel(-300)).toBe("GMT-5");
		expect(formatOffsetLabel(330)).toBe("GMT+5:30");
		expect(formatOffsetLabel(345)).toBe("GMT+5:45");
		expect(formatOffsetLabel(-210)).toBe("GMT-3:30");
	});

	it("surfaces offsets and DST-correct local times", () => {
		const nyWinter = getZoneInfo("America/New_York", winter, "UTC");
		const nySummer = getZoneInfo("America/New_York", summer, "UTC");
		expect(nyWinter.time24h).toBe("07:00");
		expect(nyWinter.offsetLabel).toBe("GMT-5");
		expect(nySummer.time24h).toBe("08:00");
		expect(nySummer.offsetLabel).toBe("GMT-4");

		const londonWinter = getZoneInfo("Europe/London", winter, "UTC");
		const londonSummer = getZoneInfo("Europe/London", summer, "UTC");
		expect(londonWinter.time24h).toBe("12:00");
		expect(londonWinter.offsetLabel).toBe("GMT+0");
		expect(londonSummer.time24h).toBe("13:00");
		expect(londonSummer.offsetLabel).toBe("GMT+1");
	});

	it("handles half-hour and 45-minute zones", () => {
		const instant = new Date("2026-12-21T11:00:00.000Z");
		const india = getZoneInfo("Asia/Kolkata", instant, "UTC");
		expect(india.time24h).toBe("16:30");
		expect(india.offsetLabel).toBe("GMT+5:30");
		expect(india.hour24).toBe(16);
		expect(india.minute).toBe(30);

		const nepal = getZoneInfo("Asia/Kathmandu", instant, "UTC");
		expect(nepal.time24h).toBe("16:45");
		expect(nepal.offsetLabel).toBe("GMT+5:45");
	});

	it("handles date-line extremes", () => {
		const instant = new Date("2026-12-21T11:00:00.000Z");
		expect(getZoneInfo("Pacific/Kiritimati", instant, "UTC").offsetLabel).toBe(
			"GMT+14"
		);
		expect(getZoneInfo("Pacific/Pago_Pago", instant, "UTC").offsetLabel).toBe(
			"GMT-11"
		);
	});
});

describe("relative labels", () => {
	const instant = new Date("2026-12-21T11:00:00.000Z");

	it("describes the delta relative to the viewer's zone", () => {
		expect(getRelativeLabel("Africa/Lagos", instant, "Africa/Lagos")).toBe(
			"Same time as you"
		);
		expect(getRelativeLabel("Europe/London", instant, "Africa/Lagos")).toBe(
			"1h behind you"
		);
		expect(getRelativeLabel("America/New_York", instant, "Africa/Lagos")).toBe(
			"6h behind you"
		);
		expect(getRelativeLabel("Asia/Tokyo", instant, "Africa/Lagos")).toBe(
			"8h ahead of you"
		);
		expect(getRelativeLabel("Asia/Kolkata", instant, "UTC")).toBe(
			"5h 30m ahead of you"
		);
	});

	it("accounts for different DST rules between zones", () => {
		// July: New York is UTC-4, Lagos UTC+1 → 5h behind (not 6h)
		const summer = new Date("2026-07-15T12:00:00.000Z");
		expect(getRelativeLabel("America/New_York", summer, "Africa/Lagos")).toBe(
			"5h behind you"
		);
	});
});

describe("working hours", () => {
	const at = (iso: string) => getZoneInfo("UTC", new Date(iso), "UTC");

	it("is true from 09:00 up to (not including) 17:00 local time", () => {
		expect(at("2026-12-21T08:59:00.000Z").isWorkingHours).toBe(false);
		expect(at("2026-12-21T09:00:00.000Z").isWorkingHours).toBe(true);
		expect(at("2026-12-21T16:59:00.000Z").isWorkingHours).toBe(true);
		expect(at("2026-12-21T17:00:00.000Z").isWorkingHours).toBe(false);
		expect(at("2026-12-21T23:30:00.000Z").isWorkingHours).toBe(false);
	});
});

describe("labels, validation and zone list", () => {
	it("replaces every underscore in city labels", () => {
		expect(getCityLabel("America/Port_of_Spain")).toBe("Port of Spain");
		expect(getCityLabel("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
		expect(getCityLabel("Europe/London")).toBe("London");
		expect(getCityLabel("UTC")).toBe("UTC");
		expect(getCityLabel("Etc/UTC")).toBe("UTC");
		expect(getCityLabel("Etc/GMT+5")).toBe("GMT+5");
	});

	it("falls back to UTC for invalid zones instead of throwing", () => {
		expect(sanitizeTimeZone("Not/AZone")).toBe("UTC");
		expect(sanitizeTimeZone(undefined)).toBe("UTC");
		expect(sanitizeTimeZone("Europe/London")).toBe("Europe/London");
		const info = getZoneInfo("Not/AZone", new Date("2026-12-21T11:00:00.000Z"));
		expect(info.timeZone).toBe("UTC");
		expect(info.time24h).toBe("11:00");
	});

	it("builds a sorted, de-duplicated zone list that includes UTC", () => {
		const zones = getTimeZoneList();
		expect(zones).toContain("UTC");
		expect(zones).toContain("Africa/Lagos");
		expect(zones).toContain("Europe/London");
		expect(new Set(zones).size).toBe(zones.length);
		expect([...zones].sort((a, b) => a.localeCompare(b))).toEqual(zones);
		expect(zones.length).toBeGreaterThan(200);
	});
});

describe("zonedWallTimeToUtc", () => {
	it("converts wall time in a zone to the exact UTC instant", () => {
		expect(
			zonedWallTimeToUtc("2026-12-21", "09:00", "Africa/Lagos").toISOString()
		).toBe("2026-12-21T08:00:00.000Z");
		expect(
			zonedWallTimeToUtc("2026-01-15", "09:00", "America/New_York").toISOString()
		).toBe("2026-01-15T14:00:00.000Z");
		expect(
			zonedWallTimeToUtc("2026-07-15", "09:00", "America/New_York").toISOString()
		).toBe("2026-07-15T13:00:00.000Z");
		expect(
			zonedWallTimeToUtc("2026-12-21", "09:00", "Asia/Kolkata").toISOString()
		).toBe("2026-12-21T03:30:00.000Z");
		expect(
			zonedWallTimeToUtc("2026-12-21", "09:00", "Asia/Kathmandu").toISOString()
		).toBe("2026-12-21T03:15:00.000Z");
	});

	it("handles DST boundaries (US spring forward / fall back)", () => {
		// 2026-03-08 02:00 EST → 03:00 EDT
		expect(
			zonedWallTimeToUtc("2026-03-08", "01:30", "America/New_York").toISOString()
		).toBe("2026-03-08T06:30:00.000Z");
		expect(
			zonedWallTimeToUtc("2026-03-08", "03:30", "America/New_York").toISOString()
		).toBe("2026-03-08T07:30:00.000Z");
		// 2026-11-01 02:00 EDT → 01:00 EST (01:30 is ambiguous; first occurrence wins)
		expect(
			zonedWallTimeToUtc("2026-11-01", "01:30", "America/New_York").toISOString()
		).toBe("2026-11-01T05:30:00.000Z");
		expect(
			zonedWallTimeToUtc("2026-11-01", "03:00", "America/New_York").toISOString()
		).toBe("2026-11-01T08:00:00.000Z");
	});

	it("round-trips back to the same wall time outside DST gaps", () => {
		const cases: Array<[string, string, string]> = [
			["2026-12-21", "09:00", "Africa/Lagos"],
			["2026-12-21", "09:00", "America/Los_Angeles"],
			["2026-07-15", "18:45", "Europe/London"],
			["2026-12-21", "23:59", "Asia/Tokyo"],
			["2026-12-21", "00:05", "Asia/Kolkata"],
			["2026-12-21", "12:00", "Pacific/Auckland"],
		];
		for (const [date, time, zone] of cases) {
			const instant = zonedWallTimeToUtc(date, time, zone);
			const info = getZoneInfo(zone, instant, "UTC");
			expect(info.time24h).toBe(time);
			expect(info.dateShort).toBeTruthy();
			const offset = getTimeZoneOffsetMinutes(zone, instant);
			const wall = new Date(instant.getTime() + offset * 60000).toISOString();
			expect(wall.startsWith(`${date}T${time}`)).toBe(true);
		}
	});

	it("rejects malformed input", () => {
		expect(() => zonedWallTimeToUtc("21/12/2026", "09:00", "UTC")).toThrow();
		expect(() => zonedWallTimeToUtc("2026-12-21", "9am", "UTC")).toThrow();
	});
});

describe("getZoneAbbreviation", () => {
	it("returns DST-aware short labels", () => {
		expect(
			getZoneAbbreviation("America/New_York", new Date("2026-12-22T19:00:00Z"))
		).toBe("EST");
		expect(
			getZoneAbbreviation("America/New_York", new Date("2026-07-15T19:00:00Z"))
		).toBe("EDT");
		expect(getZoneAbbreviation("UTC")).toBe("UTC");
		expect(getZoneAbbreviation("Africa/Lagos")).toMatch(/GMT\+1/);
	});
});
