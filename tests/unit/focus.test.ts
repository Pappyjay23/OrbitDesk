import { describe, expect, it } from "vitest";
import {
	clampFocusMinutes,
	DEFAULT_FOCUS_MINUTES,
	FOCUS_DURATION_SECONDS,
	FOCUS_PRESETS,
	formatFocusTime,
} from "@/utils/focus";

describe("formatFocusTime", () => {
	it("formats the default session as 25:00", () => {
		expect(DEFAULT_FOCUS_MINUTES).toBe(25);
		expect(FOCUS_DURATION_SECONDS).toBe(1500);
		expect(formatFocusTime(FOCUS_DURATION_SECONDS)).toBe("25:00");
	});

	it("pads minutes and seconds to two digits", () => {
		expect(formatFocusTime(0)).toBe("00:00");
		expect(formatFocusTime(59)).toBe("00:59");
		expect(formatFocusTime(60)).toBe("01:00");
		expect(formatFocusTime(305)).toBe("05:05");
		expect(formatFocusTime(1500)).toBe("25:00");
		expect(formatFocusTime(180 * 60)).toBe("180:00");
	});

	it("clamps negative or non-finite values to 00:00", () => {
		expect(formatFocusTime(-10)).toBe("00:00");
		expect(formatFocusTime(Number.NaN)).toBe("00:00");
	});
});

describe("clampFocusMinutes", () => {
	it("keeps values within 1–180 whole minutes", () => {
		expect(clampFocusMinutes(25)).toBe(25);
		expect(clampFocusMinutes(0)).toBe(1);
		expect(clampFocusMinutes(-40)).toBe(1);
		expect(clampFocusMinutes(999)).toBe(180);
		expect(clampFocusMinutes(12.6)).toBe(13);
	});

	it("falls back to the default for non-numeric input", () => {
		expect(clampFocusMinutes(Number.NaN)).toBe(DEFAULT_FOCUS_MINUTES);
		expect(clampFocusMinutes(Number.POSITIVE_INFINITY)).toBe(DEFAULT_FOCUS_MINUTES);
	});

	it("exposes 15 / 25 / 50 minute presets", () => {
		expect([...FOCUS_PRESETS]).toEqual([15, 25, 50]);
	});
});
