import { describe, expect, it } from "vitest";
import {
	canPinMoreCities,
	getPinnedCities,
	MAX_PINNED_CITIES,
	toggleCityPin,
} from "@/utils/cityPins";

type City = {
	id: string;
	timezone: string;
	pinned: boolean;
};

const saved: City[] = [
	{ id: "ny", timezone: "America/New_York", pinned: true },
	{ id: "london", timezone: "Europe/London", pinned: true },
	{ id: "tokyo", timezone: "Asia/Tokyo", pinned: false },
];

describe("city pin helpers", () => {
	it("returns only pinned cities, capped at two, in their saved order", () => {
		const pinned = getPinnedCities([
			...saved,
			{ id: "lagos", timezone: "Africa/Lagos", pinned: true },
		]);
		expect(MAX_PINNED_CITIES).toBe(2);
		expect(pinned.map((city) => city.id)).toEqual(["ny", "london"]);
		expect(getPinnedCities([])).toEqual([]);
	});

	it("knows whether another city can be pinned", () => {
		expect(canPinMoreCities([])).toBe(true);
		expect(
			canPinMoreCities([
				{ id: "tokyo", timezone: "Asia/Tokyo", pinned: true },
			])
		).toBe(true);
		expect(canPinMoreCities(saved)).toBe(false);
	});

	it("blocks pinning a third city without changing the list", () => {
		const result = toggleCityPin(saved, "tokyo");
		expect(result).toEqual({ ok: false, reason: "limit" });
		expect(saved.filter((city) => city.pinned)).toHaveLength(2);
	});

	it("unpins a pinned city even when two are pinned", () => {
		const result = toggleCityPin(saved, "london");
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.nextPinned).toBe(false);
		expect(result.cities.find((city) => city.id === "london")?.pinned).toBe(
			false
		);
		expect(result.cities.find((city) => city.id === "ny")?.pinned).toBe(true);
	});

	it("pins an unpinned city when there is room, and rejects unknown cities", () => {
		const onePinned: City[] = [
			{ id: "ny", timezone: "America/New_York", pinned: true },
			{ id: "tokyo", timezone: "Asia/Tokyo", pinned: false },
		];
		const result = toggleCityPin(onePinned, "tokyo");
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.nextPinned).toBe(true);
			expect(result.cities.filter((city) => city.pinned)).toHaveLength(2);
		}
		expect(toggleCityPin(saved, "paris")).toEqual({
			ok: false,
			reason: "not-found",
		});
	});

	it("pins same-timezone places independently by id", () => {
		const westAfrica: City[] = [
			{ id: "lagos", timezone: "Africa/Lagos", pinned: false },
			{ id: "abeokuta", timezone: "Africa/Lagos", pinned: false },
		];
		const first = toggleCityPin(westAfrica, "lagos");
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		expect(first.cities).toEqual([
			{ id: "lagos", timezone: "Africa/Lagos", pinned: true },
			{ id: "abeokuta", timezone: "Africa/Lagos", pinned: false },
		]);

		const second = toggleCityPin(first.cities, "abeokuta");
		expect(second.ok).toBe(true);
		if (!second.ok) return;
		expect(second.cities.filter((city) => city.pinned)).toHaveLength(2);
		expect(second.cities.every((city) => city.pinned)).toBe(true);
	});
});
