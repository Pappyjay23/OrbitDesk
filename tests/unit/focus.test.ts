import { describe, expect, it } from "vitest";
import { FOCUS_DURATION_SECONDS, formatFocusTime } from "@/utils/focus";

describe("formatFocusTime", () => {
	it("formats the default session as 25:00", () => {
		expect(FOCUS_DURATION_SECONDS).toBe(1500);
		expect(formatFocusTime(FOCUS_DURATION_SECONDS)).toBe("25:00");
	});

	it("pads minutes and seconds to two digits", () => {
		expect(formatFocusTime(0)).toBe("00:00");
		expect(formatFocusTime(59)).toBe("00:59");
		expect(formatFocusTime(60)).toBe("01:00");
		expect(formatFocusTime(305)).toBe("05:05");
		expect(formatFocusTime(1500)).toBe("25:00");
	});

	it("clamps negative or non-finite values to 00:00", () => {
		expect(formatFocusTime(-10)).toBe("00:00");
		expect(formatFocusTime(Number.NaN)).toBe("00:00");
	});
});
