import { describe, expect, it } from "vitest";
import type { TransactionType } from "@/context/FinanceContext";
import {
	getCurrentReadableTime,
	resolveEditedTransactionTime,
	sortTransactions,
} from "@/utils";

const tx = (
	id: string,
	date: string,
	time: string
): TransactionType => ({
	id,
	transactionType: "expense",
	category: "food",
	description: id,
	amount: 10,
	currency: "NGN",
	date,
	time,
});

describe("sortTransactions", () => {
	it("orders newest calendar date first, then by the transaction's own time", () => {
		const sorted = sortTransactions([
			tx("c", "22nd December 2026", "08:00 AM"),
			tx("a", "20th December 2026", "09:00 AM"),
			tx("b", "22nd December 2026", "10:00 AM"),
		]);
		expect(sorted.map((t) => t.id)).toEqual(["b", "c", "a"]);
	});

	it("keeps the original time when a date is edited, so ordering is not based on edit time", () => {
		const existing = tx("a", "20th December 2026", "09:00 AM");
		const edited = {
			...existing,
			date: "22nd December 2026",
			time: resolveEditedTransactionTime(
				existing.time,
				new Date(2026, 11, 23, 15, 45)
			),
		};
		expect(edited.time).toBe("09:00 AM");

		const sorted = sortTransactions([
			edited,
			tx("later", "22nd December 2026", "10:00 AM"),
			tx("earlier", "22nd December 2026", "08:00 AM"),
		]);
		expect(sorted.map((t) => t.id)).toEqual(["later", "a", "earlier"]);
	});

	it("parses 24-hour and 12-hour times when comparing the same day", () => {
		const sorted = sortTransactions([
			tx("morning", "1st January 2027", "09:15"),
			tx("evening", "1st January 2027", "7:30 PM"),
		]);
		expect(sorted.map((t) => t.id)).toEqual(["evening", "morning"]);
	});
});

describe("resolveEditedTransactionTime", () => {
	it("preserves an existing time and falls back to the current time only when missing", () => {
		const fixed = new Date(2026, 11, 23, 15, 45);
		expect(resolveEditedTransactionTime("09:00 AM", fixed)).toBe("09:00 AM");
		expect(resolveEditedTransactionTime("  08:15 PM ", fixed)).toBe(
			"08:15 PM"
		);
		expect(resolveEditedTransactionTime("", fixed)).toBe(
			getCurrentReadableTime(fixed)
		);
		expect(resolveEditedTransactionTime(undefined, fixed)).toBe(
			getCurrentReadableTime(fixed)
		);
		expect(getCurrentReadableTime(fixed)).toMatch(/^(0[1-9]|1[0-2]):[0-5]\d\s?(AM|PM)$/);
	});
});
