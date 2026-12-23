import { describe, expect, it } from "vitest";
import {
	CURRENT_CITY_ID,
	findDuplicateSavedPlace,
	getLegacyCityId,
	getUniquePlacesByTimeZone,
	isSameSavedPlace,
	isServerCityId,
	normalizeCityLabel,
} from "@/utils/cityPlaces";

type Place = {
	id?: string;
	city: string;
	timezone: string;
	active?: boolean;
};

describe("city place identity", () => {
	it("distinguishes server UUIDs from the home and legacy cache keys", () => {
		expect(isServerCityId("6f0d8d3a-6c86-4f3d-9e4a-7f4a4f6a8b9c")).toBe(true);
		expect(isServerCityId(CURRENT_CITY_ID)).toBe(false);
		expect(isServerCityId(getLegacyCityId("Africa/Lagos"))).toBe(false);
		expect(isServerCityId(undefined)).toBe(false);
	});

	it("normalizes labels for case and whitespace duplicate checks", () => {
		expect(normalizeCityLabel("  Lagos   Office ")).toBe("lagos office");
		expect(
			isSameSavedPlace(
				{ city: "Lagos  Office", timezone: "Africa/Lagos" },
				{ city: "lagos office", timezone: "Africa/Lagos" }
			)
		).toBe(true);
		expect(
			isSameSavedPlace(
				{ city: "Springfield", timezone: "America/Chicago" },
				{ city: "Springfield", timezone: "America/New_York" }
			)
		).toBe(false);
	});

	it("allows different places in the same timezone and blocks identical saved places", () => {
		const saved: Place[] = [
			{
				id: CURRENT_CITY_ID,
				city: "Lagos",
				timezone: "Africa/Lagos",
				active: true,
			},
			{ id: "lagos-id", city: "Lagos", timezone: "Africa/Lagos" },
			{ id: "abeokuta-id", city: "Abeokuta", timezone: "Africa/Lagos" },
		];

		expect(
			findDuplicateSavedPlace(saved, {
				city: "Abeokuta",
				timezone: "Africa/Lagos",
			})
		)?.toMatchObject({ id: "abeokuta-id" });
		expect(
			findDuplicateSavedPlace(saved, {
				city: "  abeokuta ",
				timezone: "Africa/Lagos",
			})
		)?.toMatchObject({ id: "abeokuta-id" });
		expect(
			findDuplicateSavedPlace(saved, {
				city: "Ibadan",
				timezone: "Africa/Lagos",
			})
		).toBeUndefined();
		expect(
			findDuplicateSavedPlace(saved, {
				city: "Lagos",
				timezone: "Africa/Lagos",
			})
		)?.toMatchObject({ id: "lagos-id" });
	});

	it("does not treat the active current city as a saved duplicate", () => {
		expect(
			findDuplicateSavedPlace(
				[
					{
						id: CURRENT_CITY_ID,
						city: "Lagos",
						timezone: "Africa/Lagos",
						active: true,
					},
				],
				{ city: "Lagos", timezone: "Africa/Lagos" }
			)
		).toBeUndefined();
	});

	it("dedupes meeting-planner places by timezone and prefers the active label", () => {
		const places: Place[] = [
			{ id: "ny", city: "New York", timezone: "America/New_York" },
			{
				id: CURRENT_CITY_ID,
				city: "Lagos",
				timezone: "Africa/Lagos",
				active: true,
			},
			{ id: "london", city: "London", timezone: "Europe/London" },
			{ id: "abeokuta", city: "Abeokuta", timezone: "Africa/Lagos" },
		];
		const unique = getUniquePlacesByTimeZone(places);
		expect(unique.map((place) => place.id)).toEqual([
			"ny",
			CURRENT_CITY_ID,
			"london",
		]);
		expect(unique).toHaveLength(3);

		// If a saved place appears first, an active place in the same zone wins.
		const reordered = getUniquePlacesByTimeZone([
			{ id: "abeokuta", city: "Abeokuta", timezone: "Africa/Lagos" },
			{
				id: CURRENT_CITY_ID,
				city: "Lagos",
				timezone: "Africa/Lagos",
				active: true,
			},
		]);
		expect(reordered).toHaveLength(1);
		expect(reordered[0]).toMatchObject({
			id: CURRENT_CITY_ID,
			city: "Lagos",
		});
	});
});
