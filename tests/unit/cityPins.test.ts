import { describe, expect, it } from "vitest";
import {
	canPinMoreCities,
	getPinnedCities,
	MAX_PINNED_CITIES,
	toggleCityPin,
} from "@/utils/cityPins";

type City = { timezone: string; pinned: boolean };

const saved: City[] = [
	{ timezone: "America/New_York", pinned: true },
	{ timezone: "Europe/London", pinned: true },
	{ timezone: "Asia/Tokyo", pinned: false },
];

describe("city pin helpers", () => {
	it("returns only pinned cities, capped at two, in their saved order", () => {
		const pinned = getPinnedCities([
			...saved,
			{ timezone: "Africa/Lagos", pinned: true },
		]);
		expect(MAX_PINNED_CITIES).toBe(2);
		expect(pinned.map((city) => city.timezone)).toEqual([
			"America/New_York",
			"Europe/London",
		]);
		expect(getPinnedCities([])).toEqual([]);
	});

	it("knows whether another city can be pinned", () => {
		expect(canPinMoreCities([])).toBe(true);
		expect(
			canPinMoreCities([{ timezone: "Asia/Tokyo", pinned: true }])
		).toBe(true);
		expect(canPinMoreCities(saved)).toBe(false);
	});

	it("blocks pinning a third city without changing the list", () => {
		const result = toggleCityPin(saved, "Asia/Tokyo");
		expect(result).toEqual({ ok: false, reason: "limit" });
		expect(saved.filter((city) => city.pinned)).toHaveLength(2);
	});

	it("unpins a pinned city even when two are pinned", () => {
		const result = toggleCityPin(saved, "Europe/London");
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.nextPinned).toBe(false);
		expect(result.cities.find((city) => city.timezone === "Europe/London")?.pinned).toBe(false);
		expect(result.cities.find((city) => city.timezone === "America/New_York")?.pinned).toBe(true);
	});

	it("pins an unpinned city when there is room, and rejects unknown cities", () => {
		const onePinned: City[] = [
			{ timezone: "America/New_York", pinned: true },
			{ timezone: "Asia/Tokyo", pinned: false },
		];
		const result = toggleCityPin(onePinned, "Asia/Tokyo");
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.nextPinned).toBe(true);
			expect(result.cities.filter((city) => city.pinned)).toHaveLength(2);
		}
		expect(toggleCityPin(saved, "Europe/Paris")).toEqual({
			ok: false,
			reason: "not-found",
		});
	});
});
