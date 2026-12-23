import { describe, expect, it } from "vitest";
import { sortClockCities } from "@/utils/cityOrder";

describe("sortClockCities", () => {
	it("orders by createdAt ascending with city/timezone tie-breaks", () => {
		const sorted = sortClockCities([
			{
				city: "Tokyo",
				timezone: "Asia/Tokyo",
				createdAt: "2026-12-22T10:00:00.000Z",
			},
			{
				city: "New York",
				timezone: "America/New_York",
				createdAt: "2026-12-21T10:00:00.000Z",
			},
			{
				city: "London",
				timezone: "Europe/London",
				createdAt: "2026-12-21T10:00:00.000Z",
			},
		]);
		expect(sorted.map((city) => city.city)).toEqual([
			"London",
			"New York",
			"Tokyo",
		]);
	});

	it("keeps old cache rows without timestamps deterministic and places them last", () => {
		const sorted = sortClockCities([
			{ city: "Zurich", timezone: "Europe/Zurich" },
			{
				city: "London",
				timezone: "Europe/London",
				createdAt: "2026-12-21T10:00:00.000Z",
			},
			{ city: "Accra", timezone: "Africa/Accra" },
		]);
		expect(sorted.map((city) => city.city)).toEqual([
			"London",
			"Accra",
			"Zurich",
		]);
	});

	it("does not mutate the input array and falls back on invalid timestamps", () => {
		const input = [
			{ city: "B", timezone: "Etc/B", createdAt: "not-a-date" },
			{ city: "A", timezone: "Etc/A", createdAt: "not-a-date" },
		];
		const sorted = sortClockCities(input);
		expect(sorted.map((city) => city.city)).toEqual(["A", "B"]);
		expect(input.map((city) => city.city)).toEqual(["B", "A"]);
	});

	it("breaks ties between same-city same-zone places by id", () => {
		const sorted = sortClockCities([
			{
				id: "b",
				city: "Lagos",
				timezone: "Africa/Lagos",
				createdAt: "2026-12-21T10:00:00.000Z",
			},
			{
				id: "a",
				city: "Lagos",
				timezone: "Africa/Lagos",
				createdAt: "2026-12-21T10:00:00.000Z",
			},
		]);
		expect(sorted.map((city) => city.id)).toEqual(["a", "b"]);
	});
});
