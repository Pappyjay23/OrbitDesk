import { describe, expect, it } from "vitest";
import { getRangeStats, invertRate } from "@/utils/rates";

describe("invertRate", () => {
	it("returns the reciprocal of a positive rate", () => {
		expect(invertRate(4)).toBe(0.25);
		expect(invertRate(0.936)).toBeCloseTo(1 / 0.936);
	});

	it("returns null for missing or invalid rates", () => {
		expect(invertRate(null)).toBeNull();
		expect(invertRate(undefined)).toBeNull();
		expect(invertRate(0)).toBeNull();
		expect(invertRate(-2)).toBeNull();
		expect(invertRate(Number.NaN)).toBeNull();
	});
});

describe("getRangeStats", () => {
	it("computes change %, high and low from the series", () => {
		expect(getRangeStats([100, 105, 110, 120])).toEqual({
			changePct: 20,
			high: 120,
			low: 100,
		});
		expect(getRangeStats([200, 180, 150])).toEqual({
			changePct: -25,
			high: 200,
			low: 150,
		});
	});

	it("rounds the percentage to two decimals", () => {
		expect(getRangeStats([3, 3.1])?.changePct).toBe(3.33);
	});

	it("returns null for empty input and ignores non-finite values", () => {
		expect(getRangeStats([])).toBeNull();
		expect(getRangeStats([Number.NaN])).toBeNull();
		expect(getRangeStats([10, Number.NaN, 12])).toEqual({
			changePct: 20,
			high: 12,
			low: 10,
		});
	});
});
