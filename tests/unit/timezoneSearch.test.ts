import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CityIndexRow } from "@/utils/cityTimezoneIndex";
import {
	searchTimeZones,
	type TimezoneSearchResult,
} from "@/utils/timezoneSearch";

const NOW = new Date("2026-12-23T12:00:00Z");
const VIEWER = "Africa/Lagos";

const cityIndex: CityIndexRow[] = [
	["Cincinnati", "Ohio", "US", "America/New_York", 971191],
	["Cleveland", "Ohio", "US", "America/New_York", 1200000],
	["Columbus", "Ohio", "US", "America/New_York", 900000],
	["New York", "New York", "US", "America/New_York", 8804190],
	["Chicago", "Illinois", "US", "America/Chicago", 2746388],
	["Indianapolis", "Indiana", "US", "America/Indiana/Indianapolis", 887642],
	["Gary", "Indiana", "US", "America/Chicago", 69093],
	["Los Angeles", "California", "US", "America/Los_Angeles", 3898747],
	["Lagos", "Lagos", "NG", "Africa/Lagos", 14800000],
	["Sao Paulo", "Sao Paulo", "BR", "America/Sao_Paulo", 12325232],
	["London", "England", "GB", "Europe/London", 8961989],
];

const find = (
	results: TimezoneSearchResult[],
	predicate: (result: TimezoneSearchResult) => boolean
) => results.find(predicate);

describe("searchTimeZones", () => {
	it("finds Cincinnati and Ohio through the city index and maps to Eastern Time", () => {
		const results = searchTimeZones("Cincinnati", {
			cityIndex,
			now: NOW,
			viewerTimeZone: VIEWER,
		});
		const cincinnati = results[0];
		expect(cincinnati).toMatchObject({
			kind: "city",
			label: "Cincinnati",
			detail: "Ohio, United States",
			cityLabel: "Cincinnati",
			timeZone: "America/New_York",
			offsetLabel: "GMT-5",
			abbreviation: "EST",
		});
		expect(cincinnati.longName).toContain("Eastern");
		expect(cincinnati.localTime).toBe("7:00 AM");

		const multiTerm = searchTimeZones("cincinnati, oh", {
			cityIndex,
			now: NOW,
		});
		expect(multiTerm[0]).toMatchObject({
			kind: "city",
			label: "Cincinnati",
			timeZone: "America/New_York",
		});

		const ohio = searchTimeZones("Ohio", { cityIndex, now: NOW });
		const ohioCities = ohio.filter((result) => result.kind === "city");
		expect(ohioCities.map((result) => result.label)).toContain("Cincinnati");
		expect(
			ohioCities.every((result) => result.timeZone === "America/New_York")
		).toBe(true);
	});

	it("normalizes accents when searching cities", () => {
		const results = searchTimeZones("são paulo", {
			cityIndex,
			now: NOW,
		});
		expect(results[0]).toMatchObject({
			kind: "city",
			label: "Sao Paulo",
			timeZone: "America/Sao_Paulo",
		});
	});

	it("maps single-zone countries directly and dedupes multi-zone countries", () => {
		const nigeria = searchTimeZones("Nigeria", {
			cityIndex: [],
			now: NOW,
		});
		expect(nigeria).toHaveLength(1);
		expect(nigeria[0]).toMatchObject({
			kind: "country",
			label: "Nigeria",
			cityLabel: "Nigeria",
			timeZone: "Africa/Lagos",
			detail: "Lagos",
			offsetLabel: "GMT+1",
		});

		const us = searchTimeZones("United States", {
			cityIndex: [],
			now: NOW,
		});
		const zones = us.filter((result) => result.kind === "country");
		expect(zones.length).toBeGreaterThanOrEqual(5);
		const zoneIds = zones.map((result) => result.timeZone);
		expect(zoneIds).toContain("America/New_York");
		expect(zoneIds).toContain("America/Chicago");
		expect(zoneIds).toContain("America/Los_Angeles");
		expect(zoneIds).toContain("Pacific/Honolulu");
		// Equivalent Eastern/Central sub-zones collapse into one representative.
		expect(zoneIds).not.toContain("America/Indiana/Indianapolis");
		expect(zoneIds).not.toContain("America/Detroit");

		const usEastern = searchTimeZones("United States Eastern", {
			cityIndex: [],
			now: NOW,
		});
		expect(usEastern.filter((result) => result.kind === "country")).toEqual([
			expect.objectContaining({
				timeZone: "America/New_York",
				label: "United States",
			}),
		]);
	});

	it("matches time zone names, abbreviations and GMT/UTC offsets", () => {
		const eastern = searchTimeZones("Eastern", {
			cityIndex: [],
			now: NOW,
		});
		expect(
			find(eastern, (result) => result.timeZone === "America/New_York")
		).toMatchObject({ kind: "zone", label: "New York" });

		const est = searchTimeZones("EST", { cityIndex: [], now: NOW });
		expect(
			find(est, (result) => result.timeZone === "America/New_York")
		).toBeDefined();

		const gmtMinus5 = searchTimeZones("GMT-5", {
			cityIndex: [],
			now: NOW,
		});
		expect(
			find(gmtMinus5, (result) => result.timeZone === "America/New_York")
		).toBeDefined();

		const utcPlus1 = searchTimeZones("UTC+1", {
			cityIndex: [],
			now: NOW,
		});
		expect(utcPlus1.length).toBeGreaterThan(0);
		expect(
			utcPlus1.every((result) => result.offsetLabel === "GMT+1")
		).toBe(true);

		const utc = searchTimeZones("UTC", { cityIndex: [], now: NOW });
		expect(find(utc, (result) => result.timeZone === "UTC")).toBeDefined();

		// Points to the canonical city representation, not duplicates from
		// every zone that shares the same offset.
		expect(
			eastern.filter((result) => result.longName === "Eastern Time")
		).toHaveLength(1);
	});

	it("returns current + popular zones for an empty query", () => {
		const results = searchTimeZones("", {
			cityIndex: [],
			now: NOW,
			viewerTimeZone: VIEWER,
		});
		expect(results[0]).toMatchObject({
			kind: "zone",
			timeZone: "Africa/Lagos",
			detail: "Your current time zone",
		});
		expect(results.map((result) => result.timeZone)).toContain(
			"America/New_York"
		);
		expect(results.map((result) => result.timeZone)).toContain("Asia/Tokyo");
		expect(new Set(results.map((result) => result.timeZone)).size).toBe(
			results.length
		);
	});

	it("returns an empty list for an unknown query", () => {
		expect(
			searchTimeZones("zzzznotacity", { cityIndex, now: NOW })
		).toEqual([]);
	});

	it("ships the generated city dataset with Cincinnati mapped to America/New_York", () => {
		const filePath = path.join(
			process.cwd(),
			"public",
			"data",
			"city-timezones.json"
		);
		const rows = JSON.parse(readFileSync(filePath, "utf8")) as CityIndexRow[];
		expect(rows.length).toBeGreaterThan(7000);
		const cincinnatiRow = rows.find(
			(row) => row[0] === "Cincinnati" && row[1] === "Ohio" && row[2] === "US"
		);
		expect(cincinnatiRow?.[3]).toBe("America/New_York");

		const results = searchTimeZones("Cincinnati", {
			cityIndex: rows,
			now: NOW,
		});
		expect(results[0]).toMatchObject({
			kind: "city",
			label: "Cincinnati",
			timeZone: "America/New_York",
		});
	});
});
