import { describe, expect, it } from "vitest";
import {
	formatReadableDate,
	formatReadableTime,
	generateSmartYearOptions,
	parseDateOnly,
	parseReadableDateToInput,
	parseReadableTimeToInput,
	sortTransactions,
} from "@/utils";
import type { TransactionType } from "@/context/FinanceContext";

const tx = (overrides: Partial<TransactionType>): TransactionType => ({
	id: "id",
	transactionType: "income",
	category: "salary",
	description: "",
	amount: 100,
	date: "21st December 2026",
	time: "9:00 AM",
	...overrides,
});

describe("parseDateOnly", () => {
	it("parses YYYY-MM-DD as a local calendar date (no UTC shift)", () => {
		const date = parseDateOnly("2026-12-21");
		expect(date).not.toBeNull();
		expect(date!.getFullYear()).toBe(2026);
		expect(date!.getMonth()).toBe(11); // December
		expect(date!.getDate()).toBe(21);
		expect(date!.getHours()).toBe(0);
	});

	it("round-trips leap days and rejects impossible dates", () => {
		expect(parseDateOnly("2024-02-29")?.getDate()).toBe(29);
		expect(parseDateOnly("2026-02-29")).toBeNull();
		expect(parseDateOnly("2026-13-01")).toBeNull();
		expect(parseDateOnly("2026-04-31")).toBeNull();
		expect(parseDateOnly("21/12/2026")).toBeNull();
		expect(parseDateOnly("")).toBeNull();
	});

	it("keeps the same calendar date regardless of the host timezone", () => {
		// Previously formatReadableDate("2026-12-21") returned the 20th in
		// negative UTC offsets because new Date("2026-12-21") is UTC midnight.
		expect(formatReadableDate("2026-12-21")).toBe("21st December 2026");
		expect(formatReadableDate("2026-01-01")).toBe("1st January 2026");
		expect(formatReadableDate("2026-12-22")).toBe("22nd December 2026");
		expect(formatReadableDate("2026-07-13")).toBe("13th July 2026");
		expect(formatReadableDate("2026-11-30")).toBe("30th November 2026");
	});

	it("returns an empty string for invalid input", () => {
		expect(formatReadableDate("not a date")).toBe("");
	});
});

describe("readable date <-> input round-trip", () => {
	it("converts readable dates back to YYYY-MM-DD", () => {
		for (const iso of ["2026-12-21", "2026-01-01", "2026-07-13", "2026-11-30"]) {
			const readable = formatReadableDate(iso);
			expect(parseReadableDateToInput(readable)).toBe(iso);
		}
		expect(parseReadableDateToInput("21st December 2026")).toBe("2026-12-21");
		expect(parseReadableDateToInput("1 December 2026")).toBe("2026-12-01");
		expect(parseReadableDateToInput("garbage")).toBe("");
	});
});

describe("time helpers", () => {
	it("formats 24h times as 12h readable strings", () => {
		expect(formatReadableTime("09:05")).toBe("9:05 AM");
		expect(formatReadableTime("00:00")).toBe("12:00 AM");
		expect(formatReadableTime("12:00")).toBe("12:00 PM");
		expect(formatReadableTime("23:59")).toBe("11:59 PM");
		expect(formatReadableTime("")).toBe("");
	});

	it("parses readable times back to HH:mm", () => {
		expect(parseReadableTimeToInput("9:05 AM")).toBe("09:05");
		expect(parseReadableTimeToInput("12:00 AM")).toBe("00:00");
		expect(parseReadableTimeToInput("12:30 PM")).toBe("12:30");
		expect(parseReadableTimeToInput("11:59 PM")).toBe("23:59");
		expect(parseReadableTimeToInput("nope")).toBe("");
	});
});

describe("sortTransactions", () => {
	it("sorts newest first using component parsing, not locale string parsing", () => {
		const older = tx({ id: "older", date: "1st January 2026", time: "8:00 AM" });
		const newer = tx({ id: "newer", date: "21st December 2026", time: "9:00 AM" });
		const sameDayLater = tx({
			id: "later",
			date: "21st December 2026",
			time: "11:30 PM",
		});

		const sorted = sortTransactions([older, newer, sameDayLater]);
		expect(sorted.map((t) => t.id)).toEqual(["later", "newer", "older"]);
		// original array is not mutated
		expect([older, newer, sameDayLater].map((t) => t.id)).toEqual([
			"older",
			"newer",
			"later",
		]);
	});

	it("tie-breaks identical timestamps by id deterministically", () => {
		const first = tx({
			id: "b-entry",
			date: "21st December 2026",
			time: "9:00 AM",
		});
		const second = tx({
			id: "a-entry",
			date: "21st December 2026",
			time: "9:00 AM",
		});
		expect(
			sortTransactions([first, second]).map((transaction) => transaction.id)
		).toEqual(["a-entry", "b-entry"]);
		expect(
			sortTransactions([second, first]).map((transaction) => transaction.id)
		).toEqual(["a-entry", "b-entry"]);
	});
});

describe("generateSmartYearOptions", () => {
	it("extends the year range back to the earliest transaction year", () => {
		const options = generateSmartYearOptions(
			[
				tx({ date: "15th June 2015", time: "9:00 AM" }),
				tx({ date: "21st December 2026", time: "9:00 AM" }),
			],
			5,
			1
		);
		const years = options.map((o) => o.id);
		expect(years).toContain(2015);
		expect(years).toContain(new Date().getFullYear() + 1);
		expect(years).not.toContain(2014);
		expect(years[0]).toBeGreaterThan(years[years.length - 1]);
	});
});
