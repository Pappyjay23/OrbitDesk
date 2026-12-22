import { describe, expect, it } from "vitest";
import type { TransactionType } from "@/context/FinanceContext";
import {
	formatCategoryLabel,
	getFinanceInsights,
} from "@/utils/financeInsights";

const tx = (
	id: string,
	transactionType: "income" | "expense",
	category: string,
	amount: number,
	currency: string | undefined,
	date: string,
	description = ""
): TransactionType => ({
	id,
	transactionType,
	category,
	description,
	amount,
	currency,
	date,
	time: "09:00 AM",
});

const rates: Record<string, number> = {
	USD: 1,
	EUR: 1.1,
	NGN: 0.00065,
};

const convert = (amount: number, currency?: string | null) => {
	const code = (currency || "USD").toUpperCase();
	return code in rates ? amount * rates[code] : null;
};

const ledger: TransactionType[] = [
	tx("1", "income", "salary", 1000, "USD", "22nd December 2026", "Salary"),
	tx("2", "income", "salary", 100, "EUR", "20th December 2026", "Retainer"),
	tx("3", "expense", "food", 200, "USD", "21st December 2026", "Groceries"),
	tx("4", "expense", "bills_and_utilities", 100000, "NGN", "19th December 2026", "Power"),
	tx("5", "expense", "food", 50, "USD", "18th December 2026", "Lunch"),
	tx("6", "income", "salary", 500, "USD", "22nd November 2026", "Old salary"),
	tx("7", "expense", "others", 100, "XYZ", "22nd December 2026", "No rate"),
];

describe("getFinanceInsights", () => {
	it("summarises converted month activity and ranks spending categories", () => {
		const insights = getFinanceInsights(
			ledger,
			"December",
			"2026",
			convert
		);
		expect(insights.transactionCount).toBe(5);
		expect(insights.income).toBeCloseTo(1110, 5);
		expect(insights.expenses).toBeCloseTo(315, 5);
		expect(insights.net).toBeCloseTo(795, 5);
		expect(insights.savingsRate).toBeCloseTo((795 / 1110) * 100, 5);
		expect(insights.topCategory).toMatchObject({
			category: "food",
			label: "Food",
		});
		expect(insights.topCategory?.amount).toBeCloseTo(250, 5);
		expect(insights.topCategory?.share).toBeCloseTo((250 / 315) * 100, 5);
		expect(insights.largestExpense).toMatchObject({
			id: "3",
			description: "Groceries",
			label: "Food",
		});
		expect(insights.largestExpense?.amount).toBeCloseTo(200, 5);
		expect(insights.missingCurrencies).toEqual(["XYZ"]);
	});

	it("reports a null savings rate when there is no income, and negative net", () => {
		const insights = getFinanceInsights(
			[tx("e1", "expense", "food", 80, "USD", "2nd July 2026", "Dinner")],
			"July",
			"2026",
			convert
		);
		expect(insights.income).toBe(0);
		expect(insights.expenses).toBe(80);
		expect(insights.net).toBe(-80);
		expect(insights.savingsRate).toBeNull();
		expect(insights.largestExpense?.description).toBe("Dinner");
	});

	it("returns an empty summary for months with no activity", () => {
		const insights = getFinanceInsights(ledger, "March", "2026", convert);
		expect(insights).toMatchObject({
			income: 0,
			expenses: 0,
			net: 0,
			savingsRate: null,
			topCategory: null,
			largestExpense: null,
			transactionCount: 0,
			missingCurrencies: [],
		});
	});

	it("falls back to NGN for a legacy row with no currency when its rate is missing", () => {
		const legacyRow = tx(
			"e3",
			"expense",
			"food",
			1000,
			undefined,
			"2nd May 2026",
			"Legacy lunch"
		);
		const insights = getFinanceInsights(
			[legacyRow],
			"May",
			"2026",
			() => null
		);
		expect(insights.missingCurrencies).toEqual(["NGN"]);
		expect(insights.transactionCount).toBe(0);
	});

	it("falls back to the category label when description is blank", () => {
		const insights = getFinanceInsights(
			[tx("e2", "expense", "bills_and_utilities", 40, "USD", "3rd May 2026")],
			"May",
			"2026",
			convert
		);
		expect(insights.largestExpense?.description).toBe("Bills And Utilities");
		expect(formatCategoryLabel("bills_and_utilities")).toBe(
			"Bills And Utilities"
		);
		expect(formatCategoryLabel("")).toBe("Other");
	});
});
