import { describe, expect, it } from "vitest";
import {
	formatLeadMinutes,
	NOTIFICATION_LEAD_OPTIONS,
	normalizeNotificationPreferences,
} from "@/utils/notificationPreferences";

describe("notification preferences helpers", () => {
	it("normalizes DB rows, camelCase input and invalid values", () => {
		expect(
			normalizeNotificationPreferences({
				push_enabled: false,
				lead_minutes: 15,
			})
		).toEqual({ pushEnabled: false, leadMinutes: 15 });
		expect(
			normalizeNotificationPreferences({
				pushEnabled: true,
				leadMinutes: 60,
			})
		).toEqual({ pushEnabled: true, leadMinutes: 60 });
		expect(normalizeNotificationPreferences({ lead_minutes: -10 })).toEqual({
			pushEnabled: true,
			leadMinutes: 0,
		});
		expect(normalizeNotificationPreferences({ lead_minutes: 9999 })).toEqual({
			pushEnabled: true,
			leadMinutes: 1440,
		});
		expect(normalizeNotificationPreferences(null)).toEqual({
			pushEnabled: true,
			leadMinutes: 0,
		});
	});

	it("formats lead-time labels and exposes sensible presets", () => {
		expect(formatLeadMinutes(0)).toBe("At due time");
		expect(formatLeadMinutes(5)).toBe("5 min before");
		expect(formatLeadMinutes(15)).toBe("15 min before");
		expect(formatLeadMinutes(60)).toBe("1 hour before");
		expect(formatLeadMinutes(120)).toBe("2 hours before");
		expect(NOTIFICATION_LEAD_OPTIONS).toEqual([0, 5, 15, 30, 60]);
	});
});
